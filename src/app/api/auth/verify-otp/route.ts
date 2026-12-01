import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { backendFetch } from "@/lib/server/backend-client";
import {
  clearSessionCookie,
  setSessionCookie,
  verifyCsrfRequest,
} from "@/lib/server/session-cookie";

const VerifyOtpSchema = z.object({
  challengeId: z.string().uuid(),
  code: z.string().regex(/^\d{6}$/),
});

interface VerifyUpstreamBody {
  token?: string;
  user?: {
    id: string;
    phone: string;
    role: string;
    status: string;
  };
  profile?: {
    id: string;
    name: string;
    email: string | null;
    notificationsEnabled: boolean;
    bio: string | null;
    avatarUrl: string | null;
  };
  code?: string;
  message?: string;
  error?: string;
}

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

  const parsed = VerifyOtpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: "Enter a valid 6-digit OTP verification code." },
      { status: 400 },
    );
  }

  try {
    const verifyRes = await backendFetch<VerifyUpstreamBody>("/auth/verify-otp", {
      method: "POST",
      body: parsed.data,
      timeoutMs: 25000,
    });

    if (!verifyRes.ok || !verifyRes.data?.token) {
      return NextResponse.json(verifyRes.data, {
        status: verifyRes.status,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const rawToken = verifyRes.data.token;

    // Server-side RBAC enforcement: verify via /auth/me before sealing cookie
    const meRes = await backendFetch<{
      user: { id: string; phone: string; role: string; status: string };
      permissions: string[];
      profile: VerifyUpstreamBody["profile"] | null;
    }>("/auth/me", { token: rawToken });

    if (!meRes.ok || meRes.data?.user?.role !== "SUPER_ADMIN" || meRes.data?.user?.status !== "ACTIVE") {
      // Revoke the newly created session on backend so no non-Super-Admin session lingers
      await backendFetch("/auth/logout", { method: "POST", token: rawToken }).catch(() => {});
      const denied = NextResponse.json(
        {
          code: "SUPER_ADMIN_REQUIRED",
          message: "Access restricted: active SUPER_ADMIN authorization is required for this web portal.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
      clearSessionCookie(denied, request);
      return denied;
    }

    // Never return raw backend token to browser JavaScript!
    const response = NextResponse.json(
      {
        authenticated: true,
        user: meRes.data.user,
        permissions: meRes.data.permissions,
        profile: meRes.data.profile,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
    setSessionCookie(response, rawToken, request);
    return response;
  } catch {
    return NextResponse.json(
      { message: "Verification service is temporarily unreachable." },
      { status: 503 },
    );
  }
}
