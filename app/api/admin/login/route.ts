import { NextResponse } from "next/server";
import {
  verifyAdminPassword,
  verifyTotpCode,
  isTotpEnabled,
  createSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
} from "@/lib/admin-auth";
import {
  ADMIN_NO_STORE_HEADERS,
  auditSecurityEvent,
  checkRateLimitAsync,
  getClientIp,
  verifySameOrigin,
} from "@/lib/security";
import { logger } from "@/lib/logger";

export async function POST(request: Request) {
  const ip = getClientIp(request);

  try {
    if (!verifySameOrigin(request)) {
      auditSecurityEvent("CSRF_BLOCKED", { route: "/api/admin/login", ip });
      return NextResponse.json(
        { ok: false, error: "Forbidden cross-origin request" },
        { status: 403, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const rate = await checkRateLimitAsync(
      `admin-login:${ip}`,
      8,
      15 * 60 * 1000
    );
    if (!rate.allowed) {
      auditSecurityEvent("RATE_LIMIT_TRIGGERED", {
        route: "/api/admin/login",
        ip,
      });
      return NextResponse.json(
        {
          ok: false,
          error: "Too many attempts. Wait 15 minutes.",
        },
        {
          status: 429,
          headers: {
            ...ADMIN_NO_STORE_HEADERS,
            "Retry-After": String(rate.retryAfterSeconds),
          },
        }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      password?: unknown;
      authMethod?: unknown;
      totpCode?: unknown;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { ok: false, error: "Invalid request payload." },
        { status: 400, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const authMethod = body.authMethod ?? "password";
    if (authMethod !== "password") {
      auditSecurityEvent("AUTH_FAILURE", {
        route: "/api/admin/login",
        ip,
        reason: "unsupported_auth_method",
      });
      return NextResponse.json(
        { ok: false, error: "Unsupported login method." },
        { status: 400, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const password = body.password;
    if (!password || typeof password !== "string") {
      return NextResponse.json(
        { ok: false, error: "Enter your password." },
        { status: 400, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const isValid = verifyAdminPassword(password);
    if (!isValid) {
      auditSecurityEvent("AUTH_FAILURE", {
        route: "/api/admin/login",
        ip,
        reason: "invalid_password",
      });
      return NextResponse.json(
        { ok: false, error: "Invalid password." },
        { status: 401, headers: ADMIN_NO_STORE_HEADERS }
      );
    }

    const mfaRequired = isTotpEnabled();
    if (mfaRequired) {
      const totpCode =
        typeof body.totpCode === "string"
          ? body.totpCode.replace(/\s+/g, "").trim()
          : "";
      if (!totpCode) {
        return NextResponse.json(
          {
            ok: false,
            requiresMfa: true,
            error: "Enter your 6-digit authenticator code.",
          },
          { status: 401, headers: ADMIN_NO_STORE_HEADERS }
        );
      }
      if (!(await verifyTotpCode(totpCode))) {
        auditSecurityEvent("AUTH_FAILURE", {
          route: "/api/admin/login",
          ip,
          reason: "invalid_mfa_totp",
        });
        return NextResponse.json(
          {
            ok: false,
            requiresMfa: true,
            error: "Invalid or already-used code.",
          },
          { status: 401, headers: ADMIN_NO_STORE_HEADERS }
        );
      }
    }

    const sessionToken = await createSessionToken(mfaRequired);
    const expiresAt = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
    auditSecurityEvent("AUTH_SUCCESS", {
      route: "/api/admin/login",
      ip,
      mfa: mfaRequired,
    });

    const response = NextResponse.json(
      {
        ok: true,
        mfaVerified: mfaRequired,
        expiresAt,
        message: "Signed in.",
      },
      { headers: ADMIN_NO_STORE_HEADERS }
    );

    response.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });

    return response;
  } catch (error) {
    logger.error("Admin login failed", "admin-login", error);
    return NextResponse.json(
      { ok: false, error: "Authentication service error" },
      { status: 500, headers: ADMIN_NO_STORE_HEADERS }
    );
  }
}
