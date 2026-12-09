import crypto from "node:crypto";

const SESSION_COOKIE_NAME = "admin_session";
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days

// Default fallback secret for development if ADMIN_SECRET is not configured
const FALLBACK_SECRET = "dr-sheetal-clinic-admin-session-secret-key-32chars";

function getSecretKey(): string {
  return process.env.ADMIN_SECRET || process.env.ADMIN_PASSWORD || FALLBACK_SECRET;
}

// Generate HMAC SHA-256 signature
function signMessage(message: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(message).digest("hex");
}

export interface AdminSessionPayload {
  role: "admin";
  email?: string;
  authMethod: "password" | "firebase";
  issuedAt: number;
  expiresAt: number;
}

// Create a signed session token: Base64(Payload) + "." + Hex(HMAC)
export async function createSessionToken(
  authMethod: "password" | "firebase" = "password",
  email?: string
): Promise<string> {
  const now = Date.now();
  const payload: AdminSessionPayload = {
    role: "admin",
    email,
    authMethod,
    issuedAt: now,
    expiresAt: now + SESSION_MAX_AGE_SECONDS * 1000,
  };

  const payloadStr = JSON.stringify(payload);
  const payloadB64 = Buffer.from(payloadStr).toString("base64url");
  const signature = signMessage(payloadB64, getSecretKey());

  return `${payloadB64}.${signature}`;
}

// Verify session token
export async function verifySessionToken(
  token: string | undefined | null
): Promise<AdminSessionPayload | null> {
  if (!token || typeof token !== "string") return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, providedSig] = parts;

  try {
    const expectedSig = signMessage(payloadB64, getSecretKey());
    // Constant-time comparison
    if (!crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(providedSig))) {
      return null;
    }

    const payloadJson = Buffer.from(payloadB64, "base64url").toString("utf-8");
    const payload = JSON.parse(payloadJson) as AdminSessionPayload;

    if (payload.role !== "admin") return null;
    if (Date.now() > payload.expiresAt) return null;

    return payload;
  } catch {
    return null;
  }
}

// Verify password against environment variable ADMIN_PASSWORD
export function verifyAdminPassword(password: string): boolean {
  if (!password || typeof password !== "string") return false;
  const configured = process.env.ADMIN_PASSWORD;
  if (!configured) {
    console.error("ADMIN_PASSWORD is not configured in .env.local");
    return false;
  }
  const inputBuf = Buffer.from(password.trim());
  const configBuf = Buffer.from(configured.trim());
  if (inputBuf.length !== configBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(inputBuf, configBuf);
}

export { SESSION_COOKIE_NAME, SESSION_MAX_AGE_SECONDS };
