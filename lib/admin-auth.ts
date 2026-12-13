import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  isUpstashConfigured,
  timingSafeEqualStrings,
  upstashCommand,
} from "@/lib/security";
import { logger } from "@/lib/logger";

const SESSION_COOKIE_NAME = "admin_session";
const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60; // 12 hours max session before forced re-auth + OTP
const MIN_SECRET_LENGTH = 32;
const MIN_TOTP_KEY_BYTES = 10;
const TOTP_STEP_SECONDS = 30;
const TOTP_REPLAY_TTL_SECONDS = 120;
const MAX_REVOKED_JTIS = 5000;
const MAX_USED_TOTP_CODES = 500;

const revokedJtis = new Map<string, number>();
const usedTotpCodes = new Map<string, number>();

function getRevocationFilePath(): string {
  return process.env.VERCEL
    ? "/tmp/clinic-revoked-sessions.json"
    : path.join(process.cwd(), "data", ".revoked-sessions.json");
}

function loadLocalRevocations(): void {
  try {
    const file = getRevocationFilePath();
    if (!fs.existsSync(file)) return;
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, number>;
    const now = Date.now();
    for (const [jti, exp] of Object.entries(parsed)) {
      if (typeof exp === "number" && exp > now) {
        revokedJtis.set(jti, exp);
      }
    }
  } catch {
    // Ignore local revocation cache read failures
  }
}

function persistLocalRevocations(): void {
  try {
    const file = getRevocationFilePath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const now = Date.now();
    const out: Record<string, number> = {};
    for (const [jti, exp] of revokedJtis.entries()) {
      if (exp > now) out[jti] = exp;
    }
    fs.writeFileSync(file, JSON.stringify(out));
  } catch {
    // Ignore local revocation persistence failures
  }
}

function getSecretKeyOrNull(): string | null {
  const secret = process.env.ADMIN_SECRET?.trim();
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    return null;
  }
  return secret;
}

function signMessage(message: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(message).digest("hex");
}

interface AdminSessionPayload {
  role: "admin";
  jti: string;
  email?: string;
  authMethod: "password";
  mfaVerified: boolean;
  issuedAt: number;
  expiresAt: number;
}

function decodeBase32(input: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const cleaned = input.toUpperCase().replace(/=+$/g, "").replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of cleaned) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function getTotpKeyOrNull(): Buffer | null {
  const secretB32 = process.env.ADMIN_TOTP_SECRET?.trim();
  if (!secretB32) return null;
  const key = decodeBase32(secretB32);
  return key.length >= MIN_TOTP_KEY_BYTES ? key : null;
}

export function isTotpEnabled(): boolean {
  // Password-only login active by default; TOTP can be re-enabled with ADMIN_TOTP_ENABLED="true"
  if (process.env.ADMIN_TOTP_ENABLED !== "true") return false;
  return getTotpKeyOrNull() !== null;
}

async function consumeTotpStep(step: number, otp: string): Promise<boolean> {
  const now = Date.now();
  for (const [key, exp] of usedTotpCodes.entries()) {
    if (exp <= now) usedTotpCodes.delete(key);
  }
  if (usedTotpCodes.size >= MAX_USED_TOTP_CODES) {
    usedTotpCodes.clear();
  }

  const digest = crypto
    .createHash("sha256")
    .update(`${step}:${otp}`)
    .digest("hex");

  if (usedTotpCodes.has(digest)) {
    return false;
  }

  if (isUpstashConfigured()) {
    try {
      const res = await upstashCommand([
        "SET",
        `totp:used:${digest}`,
        "1",
        "EX",
        TOTP_REPLAY_TTL_SECONDS,
        "NX",
      ]);
      // Upstash returns null when key already exists under NX
      if (res === null) {
        return false;
      }
    } catch {
      // Upstash unreachable; local map still guards single-instance replays
    }
  }

  usedTotpCodes.set(digest, now + TOTP_REPLAY_TTL_SECONDS * 1000);
  return true;
}

/** Verify RFC 6238 6-digit TOTP token (±1 step = ±30s skew) with replay protection. */
export async function verifyTotpCode(code: string): Promise<boolean> {
  const key = getTotpKeyOrNull();
  if (!key) return true;

  const cleanedCode = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(cleanedCode)) return false;

  const nowStep = Math.floor(Date.now() / 1000 / TOTP_STEP_SECONDS);
  for (const offset of [-1, 0, 1]) {
    const step = nowStep + offset;
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(step));
    const hmac = crypto.createHmac("sha1", key).update(counter).digest();
    const dynOffset = hmac[hmac.length - 1] & 0x0f;
    const bin =
      ((hmac[dynOffset] & 0x7f) << 24) |
      ((hmac[dynOffset + 1] & 0xff) << 16) |
      ((hmac[dynOffset + 2] & 0xff) << 8) |
      (hmac[dynOffset + 3] & 0xff);
    const otp = String(bin % 1_000_000).padStart(6, "0");
    if (timingSafeEqualStrings(otp, cleanedCode)) {
      return consumeTotpStep(step, otp);
    }
  }
  return false;
}

export async function createSessionToken(
  mfaVerified = false,
  email?: string
): Promise<string> {
  const secret = getSecretKeyOrNull();
  if (!secret) {
    throw new Error(
      "ADMIN_SECRET must be configured with at least 32 characters"
    );
  }

  const now = Date.now();
  const payload: AdminSessionPayload = {
    role: "admin",
    jti: crypto.randomUUID(),
    email,
    authMethod: "password",
    mfaVerified,
    issuedAt: now,
    expiresAt: now + SESSION_MAX_AGE_SECONDS * 1000,
  };

  const payloadStr = JSON.stringify(payload);
  const payloadB64 = Buffer.from(payloadStr).toString("base64url");
  const signature = signMessage(payloadB64, secret);

  return `${payloadB64}.${signature}`;
}

async function isJtiRevoked(jti: string): Promise<boolean> {
  if (revokedJtis.size === 0) {
    loadLocalRevocations();
  }
  const localExp = revokedJtis.get(jti);
  if (localExp && localExp > Date.now()) {
    return true;
  }
  try {
    const res = await upstashCommand(["GET", `revoked:jti:${jti}`]);
    if (res !== null && res !== undefined) {
      return true;
    }
  } catch {
    // Upstash optional; ignore if unconfigured or unreachable
  }
  return false;
}

export async function verifySessionToken(
  token: string | undefined | null
): Promise<AdminSessionPayload | null> {
  if (!token || typeof token !== "string") return null;

  const secret = getSecretKeyOrNull();
  if (!secret) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, providedSig] = parts;

  try {
    const expectedSig = signMessage(payloadB64, secret);
    if (!timingSafeEqualStrings(expectedSig, providedSig)) {
      return null;
    }

    const payloadJson = Buffer.from(payloadB64, "base64url").toString("utf-8");
    const payload = JSON.parse(payloadJson) as AdminSessionPayload;

    if (payload.role !== "admin") return null;
    if (payload.authMethod !== "password") return null;
    if (isTotpEnabled() && payload.mfaVerified !== true) return null;
    if (typeof payload.jti !== "string" || !payload.jti) return null;
    if (
      typeof payload.issuedAt !== "number" ||
      typeof payload.expiresAt !== "number"
    ) {
      return null;
    }
    if (payload.expiresAt - payload.issuedAt > SESSION_MAX_AGE_SECONDS * 1000) {
      return null;
    }
    if (Date.now() > payload.expiresAt) {
      return null;
    }
    if (await isJtiRevoked(payload.jti)) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

/** Revoke a valid session token across both Redis (if configured) and local revocation cache. */
export async function revokeSessionToken(
  token: string | undefined | null
): Promise<string | undefined> {
  const payload = await verifySessionToken(token);
  if (!payload?.jti) return undefined;

  if (revokedJtis.size >= MAX_REVOKED_JTIS) {
    revokedJtis.clear();
  }
  revokedJtis.set(payload.jti, payload.expiresAt);
  persistLocalRevocations();

  const remainingSec = Math.max(
    1,
    Math.ceil((payload.expiresAt - Date.now()) / 1000)
  );
  try {
    await upstashCommand(["SET", `revoked:jti:${payload.jti}`, "1", "EX", remainingSec]);
  } catch {
    // Upstash optional
  }
  return payload.jti;
}

// Verify exact password against ADMIN_PASSWORD (no silent whitespace trimming)
export function verifyAdminPassword(password: string): boolean {
  if (!password || typeof password !== "string") return false;
  const configured = process.env.ADMIN_PASSWORD;
  if (!configured) {
    logger.error("ADMIN_PASSWORD is not configured", "admin-auth");
    return false;
  }
  return timingSafeEqualStrings(password, configured);
}

export { SESSION_COOKIE_NAME, SESSION_MAX_AGE_SECONDS };
