import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  revokeSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/admin-auth";
import {
  ADMIN_NO_STORE_HEADERS,
  auditSecurityEvent,
  getClientIp,
  verifySameOrigin,
} from "@/lib/security";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!verifySameOrigin(request)) {
    auditSecurityEvent("CSRF_BLOCKED", { route: "/api/admin/logout", ip });
    return NextResponse.json(
      { ok: false, error: "Forbidden cross-origin request" },
      { status: 403, headers: ADMIN_NO_STORE_HEADERS }
    );
  }

  const cookieStore = await cookies();
  const currentToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const revokedJti = await revokeSessionToken(currentToken);
  auditSecurityEvent("AUTH_LOGOUT", {
    ip,
    jtiPrefix: revokedJti ? revokedJti.slice(0, 8) : undefined,
  });

  const response = NextResponse.json(
    {
      ok: true,
      message: "Logged out successfully",
    },
    { headers: ADMIN_NO_STORE_HEADERS }
  );

  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  return response;
}
