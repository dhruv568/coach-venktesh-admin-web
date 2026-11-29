import { NextResponse, type NextRequest } from "next/server";
import { backendFetch } from "@/lib/server/backend-client";
import {
  clearSessionCookie,
  SESSION_COOKIE_NAME,
  unsealSessionToken,
} from "@/lib/server/session-cookie";

export async function GET(request: NextRequest) {
  const token = unsealSessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!token) {
    const res = NextResponse.json(
      { authenticated: false, code: "UNAUTHORIZED", message: "Not signed in." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
    clearSessionCookie(res, request);
    return res;
  }

  try {
    const [sessRes, meRes] = await Promise.all([
      backendFetch<{
        valid?: boolean;
        sessionId?: string;
        expiresAt?: string;
        createdAt?: string;
        lastReverifiedAt?: string;
        code?: string;
        message?: string;
      }>("/auth/session", { token }),
      backendFetch<{
        user?: { id: string; phone: string; role: string; status: string };
        permissions?: string[];
        profile?: unknown;
      }>("/auth/me", { token }),
    ]);

    if (!sessRes.ok || !meRes.ok || !sessRes.data?.valid) {
      const res = NextResponse.json(
        {
          authenticated: false,
          code: sessRes.data?.code || "UNAUTHORIZED",
          message: sessRes.data?.message || "Your session is no longer active.",
        },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
      clearSessionCookie(res, request);
      return res;
    }

    if (meRes.data.user?.role !== "SUPER_ADMIN" || meRes.data.user?.status !== "ACTIVE") {
      const res = NextResponse.json(
        {
          authenticated: false,
          code: "SUPER_ADMIN_REQUIRED",
          message: "SUPER_ADMIN privileges are required.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
      clearSessionCookie(res, request);
      return res;
    }

    return NextResponse.json(
      {
        authenticated: true,
        user: meRes.data.user,
        permissions: meRes.data.permissions ?? [],
        profile: meRes.data.profile ?? null,
        session: {
          sessionId: sessRes.data.sessionId,
          expiresAt: sessRes.data.expiresAt,
          createdAt: sessRes.data.createdAt,
          lastReverifiedAt: sessRes.data.lastReverifiedAt,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { message: "Unable to verify session with backend." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
