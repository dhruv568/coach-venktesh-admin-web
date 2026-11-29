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
  if (token) {
    await backendFetch("/auth/logout", { method: "POST", token }).catch(() => {});
  }

  const res = NextResponse.json(
    { success: true, message: "Signed out securely." },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
  clearSessionCookie(res, request);
  return res;
}
