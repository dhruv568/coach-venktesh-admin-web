import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { backendFetch } from "@/lib/server/backend-client";
import { verifyCsrfRequest } from "@/lib/server/session-cookie";

const RequestOtpSchema = z.object({
  phone: z.string().trim().min(10).max(20),
});

export async function POST(request: NextRequest) {
  const csrf = verifyCsrfRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ code: "CSRF_INVALID", message: csrf.reason }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = RequestOtpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: "Please provide a valid mobile number." },
      { status: 400 },
    );
  }

  try {
    const upstream = await backendFetch("/auth/request-otp", {
      method: "POST",
      body: { phone: parsed.data.phone, signUp: false },
      timeoutMs: 25000,
    });
    return NextResponse.json(upstream.data, {
      status: upstream.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { message: "Authentication service is temporarily unreachable." },
      { status: 503 },
    );
  }
}
