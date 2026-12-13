import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  isTotpEnabled,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  verifySessionToken,
} from "@/lib/admin-auth";
import { ADMIN_NO_STORE_HEADERS } from "@/lib/security";

export async function GET() {
  const mfaEnabled = isTotpEnabled();
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!sessionToken) {
    return NextResponse.json(
      {
        authenticated: false,
        mfaEnabled,
        sessionMaxAgeSeconds: SESSION_MAX_AGE_SECONDS,
      },
      { status: 401, headers: ADMIN_NO_STORE_HEADERS }
    );
  }

  const payload = await verifySessionToken(sessionToken);
  if (!payload) {
    return NextResponse.json(
      {
        authenticated: false,
        mfaEnabled,
        sessionMaxAgeSeconds: SESSION_MAX_AGE_SECONDS,
      },
      { status: 401, headers: ADMIN_NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      authenticated: true,
      role: payload.role,
      authMethod: payload.authMethod,
      mfaEnabled,
      mfaVerified: payload.mfaVerified,
      email: payload.email,
      issuedAt: payload.issuedAt,
      expiresAt: payload.expiresAt,
      remainingMs: Math.max(0, payload.expiresAt - Date.now()),
    },
    { headers: ADMIN_NO_STORE_HEADERS }
  );
}
