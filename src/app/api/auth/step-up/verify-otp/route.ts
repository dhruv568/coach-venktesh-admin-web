import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { backendFetch } from "@/lib/server/backend-client";
import {
  clearSessionCookie,
  SESSION_COOKIE_NAME,
  unsealSessionToken,
  verifyCsrfRequest,
} from "@/lib/server/session-cookie";

const StepUpVerifySchema = z.object({
  challengeId: z.string().uuid(),
  code: z.string().regex(/^\d{6}$/),
});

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = StepUpVerifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ message: "Enter a valid 6-digit OTP code." }, { status: 400 });
  }

  try {
    const upstream = await backendFetch<{ code?: string }>("/auth/step-up/verify-otp", {
      method: "POST",
      token,
      body: parsed.data,
      timeoutMs: 25000,
    });
    const res = NextResponse.json(upstream.data, {
      status: upstream.status,
      headers: { "Cache-Control": "no-store" },
    });
    const upstreamCode = String(upstream.data?.code ?? "");
    if (upstream.status === 401 && !upstreamCode.startsWith("OTP_")) {
      clearSessionCookie(res, request);
    }
    return res;
  } catch {
    return NextResponse.json(
      { message: "Step-up verification service is temporarily unreachable." },
      { status: 503 },
    );
  }
}
