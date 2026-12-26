import crypto from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let adminClient: SupabaseClient | null = null;
let cachedKeySignature = "";

function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Resolves the Supabase project URL on the server.
 * Falls back to VITE_SUPABASE_URL only inside Node.js server code;
 * never exposes any private credential to the browser.
 * Returns "" if missing or not a valid http/https URL.
 */
export function getServerSupabaseUrl(): string {
  const raw = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
  return isValidHttpUrl(raw) ? raw : "";
}

/**
 * Resolves the public JWKS endpoint used to cryptographically verify
 * Supabase user JWTs on the server without sharing signing secrets.
 * Returns "" if missing or not a valid http/https URL.
 */
export function getServerJwksUrl(): string {
  const explicit = (process.env.SUPABASE_JWKS_URL ?? "").trim();
  if (explicit) {
    return isValidHttpUrl(explicit) ? explicit : "";
  }
  const baseUrl = getServerSupabaseUrl();
  return baseUrl ? `${baseUrl}/auth/v1/.well-known/jwks.json` : "";
}

/**
 * Returns boolean-only configuration status without exposing any values, URLs, or key fragments.
 */
export function getServerSupabaseConfigStatus(): {
  supabaseUrlPresent: boolean;
  supabaseUrlValid: boolean;
  usingFallbackViteUrl: boolean;
  serviceRoleKeyPresent: boolean;
  jwksUrlExplicit: boolean;
  jwksUrlValid: boolean;
} {
  const rawServerUrl = (process.env.SUPABASE_URL ?? "").trim();
  const rawViteUrl = (process.env.VITE_SUPABASE_URL ?? "").trim();
  const effectiveUrl = rawServerUrl || rawViteUrl;
  const rawServiceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  const rawExplicitJwks = (process.env.SUPABASE_JWKS_URL ?? "").trim();
  const resolvedJwks = getServerJwksUrl();

  return {
    supabaseUrlPresent: Boolean(effectiveUrl),
    supabaseUrlValid: isValidHttpUrl(effectiveUrl),
    usingFallbackViteUrl: !rawServerUrl && Boolean(rawViteUrl),
    serviceRoleKeyPresent: Boolean(rawServiceKey),
    jwksUrlExplicit: Boolean(rawExplicitJwks),
    jwksUrlValid: isValidHttpUrl(resolvedJwks),
  };
}

/**
 * Returns true when server-only Supabase database write credentials are configured.
 * Note: SUPABASE_SERVICE_ROLE_KEY must ONLY exist in server process.env
 * (Settings > Secrets / private server env), never in VITE_* variables.
 */
export function isServerSupabaseConfigured(): boolean {
  const url = getServerSupabaseUrl();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  return Boolean(url && serviceKey);
}

/**
 * Returns a cached server-side Supabase client authenticated with the private
 * service-role key. Returns null when unconfigured or invalid so the existing
 * site and Gemini chatbot continue running cleanly.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  const url = getServerSupabaseUrl();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (!url || !serviceKey) {
    return null;
  }

  const keyHash = crypto.createHash("sha256").update(serviceKey, "utf8").digest("hex");
  const signature = `${url}|${keyHash}`;
  if (!adminClient || cachedKeySignature !== signature) {
    try {
      adminClient = createClient(url, serviceKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });
      cachedKeySignature = signature;
    } catch {
      return null;
    }
  }

  return adminClient;
}
