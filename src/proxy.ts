import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "cv_admin_session";
const CSRF_COOKIE_NAME = "cv_admin_csrf";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/users",
  "/courses",
  "/live-classes",
  "/bookings",
  "/payments",
  "/commerce",
  "/notifications",
  "/homepage",
  "/support-chat",
  "/customization",
  "/system-health",
  "/audit-logs",
];

function buildCspHeader(): string {
  const isDev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://storage.googleapis.com https://*.mux.com",
    "media-src 'self' blob: https://stream.mux.com https://*.mux.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isProtectedPath(pathname)) {
    const hasSessionCookie = Boolean(request.cookies.get(SESSION_COOKIE_NAME)?.value);
    if (!hasSessionCookie) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  const response = NextResponse.next();

  // Security headers
  response.headers.set("Content-Security-Policy", buildCspHeader());
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (process.env.NODE_ENV === "production") {
    response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }

  // Ensure readable double-submit CSRF cookie exists for subsequent client mutations.
  if (!request.cookies.get(CSRF_COOKIE_NAME)?.value) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const csrfToken = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    const host = request.headers.get("host") || request.nextUrl.host;
    const isLocalHttp =
      request.nextUrl.protocol === "http:" &&
      (host.startsWith("127.0.0.1") || host.startsWith("localhost"));

    response.cookies.set({
      name: CSRF_COOKIE_NAME,
      value: csrfToken,
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production" && !isLocalHttp,
      path: "/",
    });
  }

  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico|brand/).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
