import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/admin-auth";
import { ADMIN_NO_STORE_HEADERS } from "@/lib/security";

function buildCsp(
  nonce: string,
  isAdminRoute: boolean,
  skipUpgradeInsecure = false
): string {
  const isDev = process.env.NODE_ENV === "development";
  const evalFlag = isDev ? " 'unsafe-eval'" : "";
  const upgradeDirective =
    isDev || skipUpgradeInsecure ? [] : ["upgrade-insecure-requests"];

  if (isAdminRoute) {
    return [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${evalFlag}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-src 'none'",
      "worker-src 'self' blob:",
      ...upgradeDirective,
    ].join("; ");
  }

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://va.vercel-scripts.com https://www.googletagmanager.com https://www.clarity.ms https://*.clarity.ms${evalFlag}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://www.googletagmanager.com https://www.google-analytics.com https://www.google.com https://www.google.co.in https://www.googleadservices.com https://googleads.g.doubleclick.net https://ad.doubleclick.net https://www.clarity.ms https://*.clarity.ms https://c.bing.com",
    "font-src 'self' data:",
    "connect-src 'self' https://vitals.vercel-insights.com https://va.vercel-scripts.com https://www.google-analytics.com https://region1.google-analytics.com https://www.googletagmanager.com https://www.google.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://ad.doubleclick.net https://www.clarity.ms https://*.clarity.ms",
    "frame-src 'self' https://maps.google.com https://www.google.com",
    "worker-src 'self' blob:",
    ...upgradeDirective,
  ].join("; ");
}

function applyAdminHeaders(res: NextResponse) {
  res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
  for (const [k, v] of Object.entries(ADMIN_NO_STORE_HEADERS)) {
    res.headers.set(k, v);
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isAdminPage = pathname.startsWith("/admin");
  const isAdminApi = pathname.startsWith("/api/admin");

  if (isAdminApi) {
    const res = NextResponse.next();
    applyAdminHeaders(res);
    return res;
  }

  // Protected /admin page routes (excluding /admin/login)
  if (isAdminPage && pathname !== "/admin/login") {
    const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;

    if (!sessionCookie) {
      const res = NextResponse.redirect(new URL("/admin/login", request.url));
      applyAdminHeaders(res);
      return res;
    }

    const payload = await verifySessionToken(sessionCookie);
    if (!payload) {
      const res = NextResponse.redirect(new URL("/admin/login", request.url));
      res.cookies.delete(SESSION_COOKIE_NAME);
      applyAdminHeaders(res);
      return res;
    }
  }

  // If already logged in and visiting /admin/login, redirect straight to dashboard
  if (pathname === "/admin/login") {
    const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (sessionCookie) {
      const payload = await verifySessionToken(sessionCookie);
      if (payload) {
        const res = NextResponse.redirect(new URL("/admin", request.url));
        applyAdminHeaders(res);
        return res;
      }
    }
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isLocalHttp =
    !process.env.VERCEL &&
    request.nextUrl.protocol === "http:" &&
    request.headers.get("x-forwarded-proto") !== "https" &&
    (request.nextUrl.hostname === "localhost" ||
      request.nextUrl.hostname === "127.0.0.1");
  const cspHeaderValue = buildCsp(nonce, isAdminPage, isLocalHttp);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", cspHeaderValue);
  if (isAdminPage) {
    requestHeaders.set("x-admin-pathname", pathname);
  }

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.headers.set("Content-Security-Policy", cspHeaderValue);

  if (isAdminPage) {
    applyAdminHeaders(response);
  }

  return response;
}

export const config = {
  matcher: [
    // Always enforce auth, security headers, and nonces on /admin/* and /api/admin/*
    // even when next-router-prefetch or purpose: prefetch headers are sent.
    "/admin/:path*",
    "/api/admin/:path*",
    {
      source:
        "/((?!_next/static|_next/image|favicon.ico|books/|logo-.*\\.png|pdf\\.worker\\.min\\.mjs|robots\\.txt|sitemap\\.xml|admin(?:/|$)|api/admin(?:/|$)).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
