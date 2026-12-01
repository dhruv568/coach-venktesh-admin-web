"use client";

export class ApiClientError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

type StepUpHandler = () => Promise<boolean>;
type SessionExpiredHandler = (code?: string, message?: string) => void;

let stepUpHandler: StepUpHandler | null = null;
let pendingStepUp: Promise<boolean> | null = null;
let sessionExpiredHandler: SessionExpiredHandler | null = null;

export function registerAuthHandlers(handlers: {
  onStepUpRequired: StepUpHandler;
  onSessionExpired: SessionExpiredHandler;
}) {
  stepUpHandler = handlers.onStepUpRequired;
  sessionExpiredHandler = handlers.onSessionExpired;
}

export function getCsrfCookieValue(): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("cv_admin_csrf="));
  return match ? decodeURIComponent(match.split("=").slice(1).join("=")) : "";
}

export async function ensureCsrfToken(): Promise<string> {
  const existing = getCsrfCookieValue();
  if (existing) return existing;
  const res = await fetch("/api/auth/csrf", { cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as { csrfToken?: string };
  return data.csrfToken || getCsrfCookieValue();
}

export interface ApiFetchOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  confirm?: boolean;
  signal?: AbortSignal;
  skipAuthRedirect?: boolean;
  retryAfterStepUp?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const method = options.method ?? "GET";
  const isMutation = method !== "GET";
  const csrfToken = isMutation ? await ensureCsrfToken() : "";

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(isMutation && csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
    ...(options.confirm ? { "X-Admin-Confirm": "true" } : {}),
  };

  const res = await fetch(path, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as {
    code?: string;
    message?: string;
    error?: string;
    requestId?: string;
  };

  if (res.status === 401 && !options.skipAuthRedirect) {
    sessionExpiredHandler?.(data.code, data.message || "Your session is no longer active.");
    throw new ApiClientError(
      data.message || "Your session expired or was replaced. Please sign in again.",
      401,
      data.code,
    );
  }

  if (
    res.status === 403 &&
    data.code === "RECENT_AUTH_REQUIRED" &&
    options.retryAfterStepUp !== false &&
    stepUpHandler
  ) {
    // Polling and simultaneous queries share one OTP challenge dialog.
    pendingStepUp ??= stepUpHandler().finally(() => { pendingStepUp = null; });
    const verified = await pendingStepUp;
    if (verified) {
      return apiRequest<T>(path, { ...options, retryAfterStepUp: false });
    }
    throw new ApiClientError("Step-up OTP verification was cancelled.", 403, "RECENT_AUTH_REQUIRED");
  }

  if (!res.ok) {
    const reference = typeof data.requestId === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(data.requestId)
      ? ` (Request ID: ${data.requestId})` : '';
    throw new ApiClientError(
      `${data.message || data.error || `Request failed (${res.status})`}${reference}`,
      res.status,
      data.code,
    );
  }

  return data as T;
}

export function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      search.set(k, String(v));
    }
  }
  const str = search.toString();
  return str ? `?${str}` : "";
}
