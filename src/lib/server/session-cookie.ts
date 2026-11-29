import "server-only";
import { createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { getSessionSecretKey } from "./env";

export const SESSION_COOKIE_NAME = "cv_admin_session";
export const CSRF_COOKIE_NAME = "cv_admin_csrf";

interface SealedSessionPayload {
  t: string;
  exp: number;
}

export function sealSessionToken(rawToken: string, ttlDays = 30): string {
  const key = getSessionSecretKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const payload: SealedSessionPayload = {
    t: rawToken,
    exp: Date.now() + ttlDays * 24 * 60 * 60 * 1000,
  };
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function unsealSessionToken(sealed: string | undefined | null): string | null {
  if (!sealed || typeof sealed !== "string") return null;
  const parts = sealed.split(".");
  if (parts.length !== 3) return null;
  const [ivB64, tagB64, dataB64] = parts;
  if (!ivB64 || !tagB64 || !dataB64) return null;
  try {
    const key = getSessionSecretKey();
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const data = Buffer.from(dataB64, "base64url");
    if (iv.length !== 12 || tag.length !== 16) return null;

    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(decrypted) as Partial<SealedSessionPayload>;
    if (!parsed.t || typeof parsed.t !== "string" || typeof parsed.exp !== "number") {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed.t;
  } catch {
    return null;
  }
}

export function isSecureCookieContext(request?: NextRequest): boolean {
  if (process.env.NODE_ENV !== "production") return false;
  if (!request) return true;
  const proto = request.headers.get("x-forwarded-proto") || request.nextUrl.protocol.replace(":", "");
  const host = request.headers.get("host") || request.nextUrl.host;
  if (proto === "http" && (host.startsWith("127.0.0.1") || host.startsWith("localhost"))) {
    return false;
  }
  return true;
}

export function setSessionCookie(response: NextResponse, rawToken: string, request?: NextRequest): void {
  const sealed = sealSessionToken(rawToken);
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: sealed,
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureCookieContext(request),
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });
}

export function clearSessionCookie(response: NextResponse, request?: NextRequest): void {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureCookieContext(request),
    path: "/",
    maxAge: 0,
  });
}

export function generateCsrfToken(): string {
  return randomBytes(32).toString("hex");
}

export function verifyCsrfRequest(request: NextRequest): { ok: true } | { ok: false; reason: string } {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return { ok: true };
  }

  // 1. Validate Origin / Referer matches host
  const expectedHost = (request.headers.get("x-forwarded-host") || request.headers.get("host") || "").toLowerCase();
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const candidate = origin || referer;
  if (!candidate) {
    return { ok: false, reason: "Missing Origin header for state-changing request." };
  }
  try {
    const parsed = new URL(candidate);
    if (expectedHost && parsed.host.toLowerCase() !== expectedHost) {
      return { ok: false, reason: "Cross-origin request rejected." };
    }
  } catch {
    return { ok: false, reason: "Invalid Origin header." };
  }

  // 2. Validate double-submit CSRF token header === cookie
  const cookieToken = request.cookies.get(CSRF_COOKIE_NAME)?.value || "";
  const headerToken = request.headers.get("x-csrf-token") || "";
  if (!cookieToken || !headerToken || cookieToken.length !== headerToken.length) {
    return { ok: false, reason: "CSRF verification token missing or invalid." };
  }

  const bufA = Buffer.from(cookieToken, "utf8");
  const bufB = Buffer.from(headerToken, "utf8");
  if (bufA.length !== bufB.length || !timingSafeEqual(bufA, bufB)) {
    return { ok: false, reason: "CSRF verification token mismatch." };
  }

  return { ok: true };
}
