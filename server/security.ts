import crypto from "node:crypto";
import type { Request } from "express";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORDER_NUMBER_REGEX = /^MFN-\d{8}-[A-F0-9]{6}$/;
const SLUG_REGEX = /^[a-z0-9-]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CHARS_REGEX = /^[0-9+\-\s()]{7,24}$/;

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

export function isValidOrderNumber(value: unknown): value is string {
  return typeof value === "string" && ORDER_NUMBER_REGEX.test(value.trim().toUpperCase());
}

export function isValidSlug(value: unknown): value is string {
  return typeof value === "string" && value.length >= 1 && value.length <= 120 && SLUG_REGEX.test(value);
}

export function isValidEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 && EMAIL_REGEX.test(value.trim());
}

export function isValidPhone(value: unknown): value is string {
  return typeof value === "string" && PHONE_CHARS_REGEX.test(value.trim());
}

export function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

/**
 * Allows only relative local paths under /assets/ or /src/assets/ or
 * explicit https:/http: URLs. Blocks javascript:, data:, and protocol-relative URLs.
 */
export function isSafeImageUrl(value: unknown): boolean {
  if (value === null || value === undefined || value === "") return true;
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (trimmed.length > 1000) return false;

  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//")) return false;
    return !trimmed.includes("..") && !trimmed.includes("\\");
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Rounds currency values to 2 decimal places without floating-point drift.
 */
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Generates a 192-bit unpredictable guest tracking token (returned ONCE at checkout)
 * and its SHA-256 hex hash (stored in public.orders.tracking_token_hash).
 */
export function generateTrackingToken(): { token: string; hash: string } {
  const token = crypto.randomBytes(24).toString("base64url");
  return { token, hash: hashTrackingToken(token) };
}

export function hashTrackingToken(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

export function constantTimeHashEqual(hashA: string, hashB: string): boolean {
  if (typeof hashA !== "string" || typeof hashB !== "string") return false;
  if (hashA.length !== 64 || hashB.length !== 64) return false;
  const bufA = Buffer.from(hashA, "hex");
  const bufB = Buffer.from(hashB, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getClientIp(req: Request): string {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  return String(ip).slice(0, 64);
}

interface RateBucket {
  count: number;
  resetAt: number;
}

/**
 * In-memory sliding-window rate limiter suitable for single-instance Node servers.
 * Note: For multi-instance horizontal scaling, replace with a shared store (e.g., Redis).
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  maxKeys?: number;
}) {
  const buckets = new Map<string, RateBucket>();
  const maxKeys = options.maxKeys ?? 5000;

  function pruneExpired(now: number) {
    if (buckets.size < maxKeys) return;
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }

  return function checkLimit(key: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    pruneExpired(now);

    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      return { allowed: true, retryAfterSec: 0 };
    }

    if (existing.count >= options.maxRequests) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }

    existing.count += 1;
    return { allowed: true, retryAfterSec: 0 };
  };
}
