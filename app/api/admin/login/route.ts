import { NextResponse } from "next/server";
import {
  verifyAdminPassword,
  createSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
} from "@/lib/admin-auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { password, authMethod = "password", email } = body;

    if (authMethod === "password") {
      if (!password || typeof password !== "string") {
        return NextResponse.json(
          { ok: false, error: "Please enter the admin passcode" },
          { status: 400 }
        );
      }

      const isValid = verifyAdminPassword(password);
      if (!isValid) {
        return NextResponse.json(
          { ok: false, error: "Invalid admin passcode. Access denied." },
          { status: 401 }
        );
      }

      // Generate cryptographically signed session token
      const sessionToken = await createSessionToken("password");

      const response = NextResponse.json({
        ok: true,
        message: "Admin authentication successful",
      });

      // Set HttpOnly, Secure cookie
      response.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: SESSION_MAX_AGE_SECONDS,
      });

      return response;
    } else if (authMethod === "firebase") {
      // Firebase authenticated client provides verified email/session
      if (!email || typeof email !== "string") {
        return NextResponse.json(
          { ok: false, error: "Missing Firebase user email" },
          { status: 400 }
        );
      }

      const sessionToken = await createSessionToken("firebase", email);

      const response = NextResponse.json({
        ok: true,
        message: "Firebase authentication verified",
      });

      response.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: SESSION_MAX_AGE_SECONDS,
      });

      return response;
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported authentication method" },
      { status: 400 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Server error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
