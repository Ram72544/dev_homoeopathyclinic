import crypto from "node:crypto";
import { logger } from "@/lib/logger";

type RateBucket = {
  count: number;
  resetAt: number;
};

const RATE_LIMIT_MAX_BUCKETS = 5000;
const rateBuckets = new Map<string, RateBucket>();

export const ADMIN_NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
  Expires: "0",
};

/** Extract a trusted client IP, preferring edge-set headers over spoofable XFF. */
export function getClientIp(request: Request): string {
  const vercelFwd = request.headers.get("x-vercel-forwarded-for");
  if (vercelFwd) {
    const first = vercelFwd.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp.slice(0, 64);
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return "unknown";
}

function getUpstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}

export function isUpstashConfigured(): boolean {
  return getUpstashConfig() !== null;
}

export async function upstashCommand(args: Array<string | number>): Promise<unknown> {
  const cfg = getUpstashConfig();
  if (!cfg) return null;
  const resp = await fetch(`${cfg.url}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(3000),
  });
  if (!resp.ok) throw new Error(`Upstash error ${resp.status}`);
  const data = (await resp.json()) as { result?: unknown };
  return data.result;
}

/** In-memory bounded sliding-window fallback. */
function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSeconds: number; remaining: number } {
  const now = Date.now();
  if (rateBuckets.size >= RATE_LIMIT_MAX_BUCKETS) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
    if (rateBuckets.size >= RATE_LIMIT_MAX_BUCKETS) {
      rateBuckets.clear();
    }
  }

  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      retryAfterSeconds: Math.ceil(windowMs / 1000),
      remaining: Math.max(0, maxRequests - 1),
    };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      remaining: 0,
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    remaining: Math.max(0, maxRequests - existing.count),
  };
}

/** Distributed rate limiter: uses Upstash Redis when configured, else per-instance memory. */
export async function checkRateLimitAsync(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSeconds: number; remaining: number }> {
  const cfg = getUpstashConfig();
  if (cfg) {
    try {
      const redisKey = `rl:${key}`;
      const count = Number(await upstashCommand(["INCR", redisKey]));
      const ttlSec = Math.max(1, Math.ceil(windowMs / 1000));
      if (count === 1) {
        await upstashCommand(["EXPIRE", redisKey, ttlSec]);
      }
      if (count > maxRequests) {
        const remTtl = Number(await upstashCommand(["TTL", redisKey]));
        return {
          allowed: false,
          retryAfterSeconds: remTtl > 0 ? remTtl : ttlSec,
          remaining: 0,
        };
      }
      return {
        allowed: true,
        retryAfterSeconds: ttlSec,
        remaining: Math.max(0, maxRequests - count),
      };
    } catch {
      // Fall through cleanly to local memory limiter if Redis transiently fails
    }
  }
  return checkRateLimit(key, maxRequests, windowMs);
}

/** Verify same-origin on mutating cookie-authenticated requests (CSRF protection). */
export function verifySameOrigin(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite === "cross-site" || secFetchSite === "same-site") {
    return false;
  }

  const allowedHosts = new Set<string>();
  const hostHeader = process.env.VERCEL
    ? request.headers.get("x-forwarded-host") || request.headers.get("host")
    : request.headers.get("host");
  if (hostHeader) {
    allowedHosts.add(hostHeader.split(",")[0].trim().toLowerCase());
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (siteUrl) {
    try {
      allowedHosts.add(new URL(siteUrl).host.toLowerCase());
    } catch {
      // Ignore invalid NEXT_PUBLIC_SITE_URL
    }
  }

  const isHttpsRequest =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() === "https" ||
    request.url.startsWith("https://");

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const originUrl = new URL(origin);
      if (
        process.env.NODE_ENV === "production" &&
        isHttpsRequest &&
        originUrl.protocol !== "https:"
      ) {
        return false;
      }
      return allowedHosts.has(originUrl.host.toLowerCase());
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const refererHost = new URL(referer).host.toLowerCase();
      return allowedHosts.has(refererHost);
    } catch {
      return false;
    }
  }

  if (process.env.NODE_ENV === "production") {
    return secFetchSite === "same-origin";
  }
  return true;
}

/** Constant-time string comparison via fixed-length SHA-256 digests. */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash("sha256").update(a, "utf8").digest();
  const digestB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

/** Emit structured, PII-free security audit telemetry. */
export function auditSecurityEvent(
  event:
    | "AUTH_SUCCESS"
    | "AUTH_FAILURE"
    | "AUTH_LOGOUT"
    | "RATE_LIMIT_TRIGGERED"
    | "CSRF_BLOCKED"
    | "UNAUTHORIZED_ACCESS"
    | "PATIENT_LIST"
    | "PATIENT_DETAIL_READ"
    | "PATIENT_CREATE"
    | "PATIENT_UPDATE"
    | "PATIENT_DELETE"
    | "PATIENT_CSV_EXPORT"
    | "CLEAN_WRITING_RUN"
    | "BOOKING_CREATED"
    | "BOOKING_STATUS_UPDATED"
    | "BOOKING_DELETED",
  meta: Record<string, string | number | boolean | undefined>
): void {
  const isAlert =
    event === "AUTH_FAILURE" ||
    event === "RATE_LIMIT_TRIGGERED" ||
    event === "CSRF_BLOCKED" ||
    event === "UNAUTHORIZED_ACCESS";
  if (isAlert) {
    logger.warn(`SECURITY_AUDIT:${event}`, "security", meta);
  } else {
    logger.info(`SECURITY_AUDIT:${event}`, "security", meta);
  }
}

/** Mask phone numbers before writing to operational logs. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "****";
  return `${"*".repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}
