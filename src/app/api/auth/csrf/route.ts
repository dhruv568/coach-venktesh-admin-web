import { NextResponse, type NextRequest } from "next/server";
import {
  CSRF_COOKIE_NAME,
  generateCsrfToken,
  isSecureCookieContext,
} from "@/lib/server/session-cookie";

export async function GET(request: NextRequest) {
  const existing = request.cookies.get(CSRF_COOKIE_NAME)?.value;
  const token = existing || generateCsrfToken();
  const response = NextResponse.json({ csrfToken: token }, { headers: { "Cache-Control": "no-store" } });
  if (!existing) {
    response.cookies.set({
      name: CSRF_COOKIE_NAME,
      value: token,
      httpOnly: false,
      sameSite: "lax",
      secure: isSecureCookieContext(request),
      path: "/",
    });
  }
  return response;
}
