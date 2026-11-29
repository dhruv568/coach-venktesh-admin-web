import "server-only";
import { cookies } from "next/headers";
import { getBackendApiBaseUrl } from "./env";
import { SESSION_COOKIE_NAME, unsealSessionToken } from "./session-cookie";

export interface BackendCallOptions {
  method?: string;
  token?: string;
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export interface BackendCallResult<T = unknown> {
  status: number;
  ok: boolean;
  data: T;
}

export async function backendFetch<T = unknown>(
  path: string,
  options: BackendCallOptions = {},
): Promise<BackendCallResult<T>> {
  const baseUrl = getBackendApiBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    ...(options.headers || {}),
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 15000);
  try {
    const res = await fetch(`${baseUrl}${normalizedPath}`, {
      method: options.method || "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
    });
    const text = await res.text();
    let parsed: unknown = {};
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { message: "Unexpected non-JSON backend response" };
      }
    }
    return {
      status: res.status,
      ok: res.ok,
      data: parsed as T,
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface VerifiedAdminSession {
  authenticated: boolean;
  user: {
    id: string;
    phone: string;
    role: "USER" | "ADMIN" | "SUPER_ADMIN";
    status: "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
  };
  permissions: string[];
  profile: {
    id: string;
    name: string;
    email: string | null;
    notificationsEnabled: boolean;
    bio: string | null;
    avatarUrl: string | null;
  } | null;
  session: {
    sessionId: string;
    expiresAt: string;
    createdAt: string;
    lastReverifiedAt: string;
  };
}

export async function getRawTokenFromCookies(): Promise<string | null> {
  const store = await cookies();
  const sealed = store.get(SESSION_COOKIE_NAME)?.value;
  return unsealSessionToken(sealed);
}

export async function getVerifiedSuperAdmin(): Promise<VerifiedAdminSession | null> {
  const token = await getRawTokenFromCookies();
  if (!token) return null;

  try {
    const [meRes, sessRes] = await Promise.all([
      backendFetch<{
        user: VerifiedAdminSession["user"];
        permissions: string[];
        profile: VerifiedAdminSession["profile"];
      }>("/auth/me", { token }),
      backendFetch<{
        valid: boolean;
        sessionId: string;
        expiresAt: string;
        createdAt: string;
        lastReverifiedAt: string;
      }>("/auth/session", { token }),
    ]);

    if (!meRes.ok || !sessRes.ok || !sessRes.data?.valid) {
      return null;
    }
    if (meRes.data.user?.role !== "SUPER_ADMIN" || meRes.data.user?.status !== "ACTIVE") {
      return null;
    }

    return {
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
    };
  } catch {
    return null;
  }
}
