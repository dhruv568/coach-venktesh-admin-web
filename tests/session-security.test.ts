import { describe, expect, it, vi, afterEach } from "vitest";
import { NextRequest } from "next/server";
import {
  CSRF_COOKIE_NAME,
  sealSessionToken,
  unsealSessionToken,
  verifyCsrfRequest,
} from "@/lib/server/session-cookie";
import {
  utcIsoToWallTime,
  wallTimeToUtcIso,
} from "@/components/features/live-classes/live-classes-client";

describe("BFF Session Cookie Encryption & CSRF Security", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("seals and unseals opaque backend bearer tokens with AES-256-GCM", () => {
    const raw = "opaque-super-admin-token-123456";
    const sealed = sealSessionToken(raw, 7);

    expect(sealed).not.toContain(raw);
    expect(sealed.split(".")).toHaveLength(3);
    expect(unsealSessionToken(sealed)).toBe(raw);
  });

  it("rejects tampered, malformed, or expired sealed session tokens", () => {
    const sealed = sealSessionToken("secret-token", 1);
    const parts = sealed.split(".");
    const tampered = `${parts[0]}.${parts[1]}.${parts[2].slice(0, -2)}AA`;

    expect(unsealSessionToken(tampered)).toBeNull();
    expect(unsealSessionToken("invalid-format")).toBeNull();
    expect(unsealSessionToken(null)).toBeNull();

    const expired = sealSessionToken("secret-token", -1);
    expect(unsealSessionToken(expired)).toBeNull();
  });

  it("enforces same-origin and double-submit CSRF tokens on state-changing requests", () => {
    const getReq = new NextRequest("http://127.0.0.1:3001/api/admin/dashboard", {
      method: "GET",
    });
    expect(verifyCsrfRequest(getReq)).toEqual({ ok: true });

    const missingOriginReq = new NextRequest("http://127.0.0.1:3001/api/auth/logout", {
      method: "POST",
      headers: { host: "127.0.0.1:3001" },
    });
    expect(verifyCsrfRequest(missingOriginReq).ok).toBe(false);

    const crossOriginReq = new NextRequest("http://127.0.0.1:3001/api/auth/logout", {
      method: "POST",
      headers: {
        host: "127.0.0.1:3001",
        origin: "https://evil.example.com",
        "x-csrf-token": "abc",
        cookie: `${CSRF_COOKIE_NAME}=abc`,
      },
    });
    expect(verifyCsrfRequest(crossOriginReq).ok).toBe(false);

    const mismatchTokenReq = new NextRequest("http://127.0.0.1:3001/api/auth/logout", {
      method: "POST",
      headers: {
        host: "127.0.0.1:3001",
        origin: "http://127.0.0.1:3001",
        "x-csrf-token": "token-one",
        cookie: `${CSRF_COOKIE_NAME}=token-two`,
      },
    });
    expect(verifyCsrfRequest(mismatchTokenReq).ok).toBe(false);

    const validPostReq = new NextRequest("http://127.0.0.1:3001/api/auth/logout", {
      method: "POST",
      headers: {
        host: "127.0.0.1:3001",
        origin: "http://127.0.0.1:3001",
        "x-csrf-token": "valid-csrf-token-64chars",
        cookie: `${CSRF_COOKIE_NAME}=valid-csrf-token-64chars`,
      },
    });
    expect(verifyCsrfRequest(validPostReq)).toEqual({ ok: true });
  });

  it("converts live class wall times accurately between Asia/Kolkata IST and UTC ISO", () => {
    const utcIso = wallTimeToUtcIso("2026-12-01", "19:30", "Asia/Kolkata");
    expect(utcIso).toBe("2026-12-01T14:00:00.000Z");

    const wall = utcIsoToWallTime(utcIso, "Asia/Kolkata");
    expect(wall).toEqual({ date: "2026-12-01", time: "19:30" });
  });
});
