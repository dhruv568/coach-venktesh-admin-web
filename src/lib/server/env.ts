import "server-only";
import { scryptSync } from "node:crypto";

let cachedDevSecret: Buffer | null = null;

export function getBackendApiBaseUrl(): string {
  const raw = (
    process.env.BACKEND_API_URL ||
    process.env.ADMIN_API_BASE_URL ||
    "http://127.0.0.1:3000/api/v1"
  )
    .trim()
    .replace(/\/+$/, "");

  const parsed = new URL(raw);
  const isLocalHost = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  if (process.env.NODE_ENV === "production" && !isLocalHost && parsed.protocol !== "https:") {
    throw new Error("Production BACKEND_API_URL must use HTTPS for non-local backends.");
  }
  return raw;
}

export function getSessionSecretKey(): Buffer {
  const explicit = process.env.ADMIN_SESSION_SECRET?.trim();
  if (explicit && explicit.length >= 32) {
    return scryptSync(explicit, "cv-admin-session-v1", 32);
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Production requires ADMIN_SESSION_SECRET (at least 32 characters).");
  }
  if (!cachedDevSecret) {
    // Deterministic local-only development key so Next.js dev HMR reloads preserve local sessions.
    cachedDevSecret = scryptSync(
      `dev-only-${process.cwd()}-${process.env.BACKEND_API_URL || "127.0.0.1:3000"}`,
      "cv-admin-dev-salt",
      32,
    );
  }
  return cachedDevSecret;
}
