import { NextResponse, type NextRequest } from "next/server";
import { backendFetch } from "@/lib/server/backend-client";
import {
  clearSessionCookie,
  SESSION_COOKIE_NAME,
  unsealSessionToken,
  verifyCsrfRequest,
} from "@/lib/server/session-cookie";

export async function POST(request: NextRequest) {
  const csrf = verifyCsrfRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ code: "CSRF_INVALID", message: csrf.reason }, { status: 403 });
  }

  const token = unsealSessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!token) {
    const res = NextResponse.json({ code: "UNAUTHORIZED", message: "Sign in required." }, { status: 401 });
    clearSessionCookie(res, request);
    return res;
  }

  try {
    const upstream = await backendFetch("/auth/step-up/request-otp", {
      method: "POST",
      token,
      timeoutMs: 25000,
    });
    const res = NextResponse.json(upstream.data, {
      status: upstream.status,
      headers: { "Cache-Control": "no-store" },
    });
    if (upstream.status === 401) clearSessionCookie(res, request);
    return res;
  } catch {
    return NextResponse.json(
      { message: "Step-up OTP service is temporarily unreachable." },
      { status: 503 },
    );
  }
}
