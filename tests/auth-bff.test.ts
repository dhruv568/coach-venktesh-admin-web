import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  sealSessionToken,
} from "@/lib/server/session-cookie";

const { backendFetchMock } = vi.hoisted(() => ({
  backendFetchMock: vi.fn(),
}));

vi.mock("@/lib/server/backend-client", () => ({
  backendFetch: backendFetchMock,
}));

import { POST as verifyOtpPost } from "@/app/api/auth/verify-otp/route";
import { GET as adminProxyGet, POST as adminProxyPost } from "@/app/api/admin/[...path]/route";

function makeAuthedHeaders(csrf = "csrf_1234567890", rawToken?: string) {
  const cookies = [`${CSRF_COOKIE_NAME}=${csrf}`];
  if (rawToken) {
    cookies.push(`${SESSION_COOKIE_NAME}=${sealSessionToken(rawToken)}`);
  }
  return {
    host: "127.0.0.1:3001",
    origin: "http://127.0.0.1:3001",
    "content-type": "application/json",
    "x-csrf-token": csrf,
    cookie: cookies.join("; "),
  };
}

describe("BFF Auth & Admin Proxy Authorization", () => {
  beforeEach(() => {
    backendFetchMock.mockReset();
  });

  it("blocks non-SUPER_ADMIN logins in /api/auth/verify-otp and revokes upstream token", async () => {
    backendFetchMock
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { token: "raw-admin-token" },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          user: { id: "u1", phone: "+919999999999", role: "ADMIN", status: "ACTIVE" },
          permissions: [],
          profile: null,
        },
      })
      .mockResolvedValueOnce({ ok: true, status: 200, data: { success: true } });

    const req = new NextRequest("http://127.0.0.1:3001/api/auth/verify-otp", {
      method: "POST",
      headers: makeAuthedHeaders(),
      body: JSON.stringify({
        challengeId: "11111111-1111-4111-8111-111111111111",
        code: "123456",
      }),
    });

    const res = await verifyOtpPost(req);
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe("SUPER_ADMIN_REQUIRED");
    expect(backendFetchMock).toHaveBeenCalledWith(
      "/auth/logout",
      expect.objectContaining({ method: "POST", token: "raw-admin-token" }),
    );
  });

  it("seals SUPER_ADMIN token in HttpOnly cookie without exposing raw token in JSON", async () => {
    backendFetchMock
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { token: "super-secret-upstream-token" },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          user: { id: "sa1", phone: "+919876543210", role: "SUPER_ADMIN", status: "ACTIVE" },
          permissions: ["users:read", "courses:write"],
          profile: { id: "p1", name: "Coach Dr. Venktesh", email: null, notificationsEnabled: true, bio: null, avatarUrl: null },
        },
      });

    const req = new NextRequest("http://127.0.0.1:3001/api/auth/verify-otp", {
      method: "POST",
      headers: makeAuthedHeaders(),
      body: JSON.stringify({
        challengeId: "11111111-1111-4111-8111-111111111111",
        code: "654321",
      }),
    });

    const res = await verifyOtpPost(req);
    const jsonText = JSON.stringify(await res.json());

    expect(res.status).toBe(200);
    expect(jsonText).not.toContain("super-secret-upstream-token");
    const cookie = res.cookies.get(SESSION_COOKIE_NAME);
    expect(cookie?.value).toBeTruthy();
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("lax");
  });

  it("enforces session cookie and rejects path traversal on /api/admin proxy", async () => {
    const unauthReq = new NextRequest("http://127.0.0.1:3001/api/admin/dashboard");
    const unauthRes = await adminProxyGet(unauthReq, {
      params: Promise.resolve({ path: ["dashboard"] }),
    });
    expect(unauthRes.status).toBe(401);

    const traversalReq = new NextRequest("http://127.0.0.1:3001/api/admin/users/../auth/me", {
      headers: makeAuthedHeaders("csrf_1234567890", "valid-token"),
    });
    const traversalRes = await adminProxyGet(traversalReq, {
      params: Promise.resolve({ path: ["users", "..", "auth", "me"] }),
    });
    expect(traversalRes.status).toBe(400);
    expect(backendFetchMock).not.toHaveBeenCalled();
  });

  it("forwards X-Admin-Confirm and clears session cookie when backend returns 401", async () => {
    backendFetchMock.mockResolvedValueOnce({
      ok: false,
      status: 401,
      data: { code: "SESSION_REPLACED", message: "Signed in on another device." },
    });

    const req = new NextRequest("http://127.0.0.1:3001/api/admin/users/u1/revoke-sessions", {
      method: "POST",
      headers: {
        ...makeAuthedHeaders("csrf_1234567890", "replaced-token"),
        "x-admin-confirm": "true",
      },
      body: JSON.stringify({}),
    });

    const res = await adminProxyPost(req, {
      params: Promise.resolve({ path: ["users", "u1", "revoke-sessions"] }),
    });

    expect(res.status).toBe(401);
    expect(backendFetchMock).toHaveBeenCalledWith(
      "/admin/users/u1/revoke-sessions",
      expect.objectContaining({
        method: "POST",
        token: "replaced-token",
        headers: { "X-Admin-Confirm": "true" },
      }),
    );
    expect(res.cookies.get(SESSION_COOKIE_NAME)?.value).toBe("");
  });
});
