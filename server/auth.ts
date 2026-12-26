import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { isValidUuid } from "./security.ts";
import { getServerJwksUrl, getServerSupabaseUrl, getSupabaseAdmin } from "./supabaseAdmin.ts";

interface JsonWebKeyWithMeta extends crypto.JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

interface JwksCache {
  keys: JsonWebKeyWithMeta[];
  fetchedAt: number;
  url: string;
}

export interface VerifiedUser {
  id: string;
  email: string | null;
  role: string;
  aud: string;
}

export interface AuthenticatedRequest extends Request {
  authUser?: VerifiedUser;
}

const JWKS_CACHE_TTL_MS = 10 * 60 * 1000;
const JWKS_MIN_REFRESH_INTERVAL_MS = 30 * 1000;
const CLOCK_SKEW_TOLERANCE_SEC = 5;

let jwksCache: JwksCache | null = null;

function base64UrlToBuffer(segment: string): Buffer {
  return Buffer.from(segment, "base64url");
}

function parseJsonSegment<T>(segment: string): T | null {
  try {
    return JSON.parse(base64UrlToBuffer(segment).toString("utf8")) as T;
  } catch {
    return null;
  }
}

async function fetchJwks(jwksUrl: string, forceRefresh = false): Promise<JsonWebKeyWithMeta[]> {
  const now = Date.now();
  if (jwksCache && jwksCache.url === jwksUrl) {
    const age = now - jwksCache.fetchedAt;
    if (!forceRefresh && age < JWKS_CACHE_TTL_MS) {
      return jwksCache.keys;
    }
    // Avoid hammering the JWKS endpoint on repeated invalid tokens
    if (forceRefresh && age < JWKS_MIN_REFRESH_INTERVAL_MS) {
      return jwksCache.keys;
    }
  }

  const response = await fetch(jwksUrl, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    throw new Error(`JWKS fetch failed with status ${response.status}`);
  }

  const data = (await response.json()) as { keys?: JsonWebKeyWithMeta[] };
  if (!Array.isArray(data?.keys)) {
    throw new Error("JWKS payload did not include a keys array.");
  }

  jwksCache = { keys: data.keys, fetchedAt: now, url: jwksUrl };
  return data.keys;
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== "string") return null;
  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") return null;
  const token = parts[1].trim();
  return token.length > 0 && token.length <= 4096 ? token : null;
}

function verifySignatureWithJwk(
  alg: "ES256" | "RS256",
  jwk: JsonWebKeyWithMeta,
  signingInput: Buffer,
  signature: Buffer
): boolean {
  if (jwk.use && jwk.use !== "sig") return false;
  if (jwk.alg && jwk.alg !== alg) return false;

  let publicKey: crypto.KeyObject;
  try {
    publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
  } catch {
    return false;
  }

  try {
    return alg === "ES256"
      ? crypto.verify("sha256", signingInput, { key: publicKey, dsaEncoding: "ieee-p1363" }, signature)
      : crypto.verify("sha256", signingInput, publicKey, signature);
  } catch {
    return false;
  }
}

/**
 * Cryptographically verifies a Supabase user JWT against the project's public JWKS.
 * Enforces:
 *   - Asymmetric alg strictly ES256 or RS256 (rejects alg=none, HS256, etc.)
 *   - Exact issuer match: <SUPABASE_URL>/auth/v1 (required)
 *   - Exact audience match: aud === "authenticated" (required)
 *   - Exact token role: role === "authenticated" (required)
 *   - Valid UUID subject (sub)
 *   - Expiry (exp) and not-before (nbf) with minimal 5-second clock skew
 *   - Signing-key rotation support via throttled JWKS refresh
 */
export async function verifySupabaseJwt(token: string): Promise<VerifiedUser | null> {
  const jwksUrl = getServerJwksUrl();
  const expectedBaseUrl = getServerSupabaseUrl();
  if (!jwksUrl || !expectedBaseUrl) return null;

  const segments = token.split(".");
  if (segments.length !== 3) return null;
  const [headerB64, payloadB64, signatureB64] = segments;

  const header = parseJsonSegment<{ alg?: unknown; kid?: unknown; typ?: unknown }>(headerB64);
  const payload = parseJsonSegment<{
    sub?: unknown;
    email?: unknown;
    role?: unknown;
    iss?: unknown;
    aud?: unknown;
    exp?: unknown;
    nbf?: unknown;
    iat?: unknown;
  }>(payloadB64);

  if (!header || !payload) return null;
  if (header.alg !== "ES256" && header.alg !== "RS256") return null;
  if (header.typ !== undefined && header.typ !== "JWT") return null;
  if (header.kid !== undefined && (typeof header.kid !== "string" || header.kid.length === 0)) {
    return null;
  }

  // Subject must be a valid user UUID
  if (!isValidUuid(payload.sub)) return null;

  // Require exact Supabase authenticated audience and role
  if (payload.aud !== "authenticated") return null;
  if (payload.role !== "authenticated") return null;

  // Require exact issuer match
  const expectedIssuer = `${expectedBaseUrl}/auth/v1`;
  if (typeof payload.iss !== "string" || payload.iss !== expectedIssuer) return null;

  // Validate expiry, not-before, and issued-at timestamps
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) return null;
  if (payload.exp <= nowSec - CLOCK_SKEW_TOLERANCE_SEC) return null;
  if (payload.nbf !== undefined) {
    if (typeof payload.nbf !== "number" || !Number.isFinite(payload.nbf)) return null;
    if (payload.nbf > nowSec + CLOCK_SKEW_TOLERANCE_SEC) return null;
  }
  if (payload.iat !== undefined) {
    if (typeof payload.iat !== "number" || !Number.isFinite(payload.iat)) return null;
    if (payload.iat > nowSec + CLOCK_SKEW_TOLERANCE_SEC) return null;
  }

  const alg = header.alg;
  const kid = typeof header.kid === "string" ? header.kid : undefined;
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, "utf8");
  const signature = base64UrlToBuffer(signatureB64);

  let keys = await fetchJwks(jwksUrl, false);
  let matchingJwk = kid
    ? keys.find((k) => k.kid === kid)
    : keys.find((k) => k.use === "sig" || !k.use);

  let verified = matchingJwk
    ? verifySignatureWithJwk(alg, matchingJwk, signingInput, signature)
    : false;

  // Signing-key rotation fallback: refresh JWKS once (throttled) and re-check
  if (!verified) {
    keys = await fetchJwks(jwksUrl, true);
    matchingJwk = kid
      ? keys.find((k) => k.kid === kid)
      : keys.find((k) => k.use === "sig" || !k.use);
    verified = matchingJwk
      ? verifySignatureWithJwk(alg, matchingJwk, signingInput, signature)
      : false;
  }

  if (!verified) return null;

  return {
    id: payload.sub.trim(),
    email: typeof payload.email === "string" ? payload.email : null,
    role: "authenticated",
    aud: "authenticated",
  };
}

/**
 * Resolves the authenticated user if a valid Bearer token is present.
 * Leaves undefined for guest checkouts (does not reject).
 */
export async function getOptionalVerifiedUser(req: Request): Promise<VerifiedUser | null> {
  const token = extractBearerToken(req);
  if (!token) return null;
  try {
    return await verifySupabaseJwt(token);
  } catch {
    return null;
  }
}

/**
 * Enforces both:
 *   1. Cryptographically valid Supabase JWT via public JWKS (aud=authenticated)
 *   2. Active profile with role === 'admin' fetched from the database
 */
export async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    res.status(503).json({
      error: "Order management is not configured on the server yet.",
    });
    return;
  }

  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }

  let user: VerifiedUser | null = null;
  try {
    user = await verifySupabaseJwt(token);
  } catch {
    res.status(503).json({ error: "Unable to verify authentication right now." });
    return;
  }

  if (!user) {
    res.status(401).json({ error: "Invalid or expired session token." });
    return;
  }

  const { data: profile, error } = await supabaseAdmin
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    res.status(500).json({ error: "Unable to verify account permissions." });
    return;
  }

  if (!profile || profile.role !== "admin") {
    res.status(403).json({ error: "Administrator access required." });
    return;
  }

  req.authUser = user;
  next();
}
