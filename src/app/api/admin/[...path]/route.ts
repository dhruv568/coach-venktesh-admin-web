import { getBackendApiBaseUrl } from "@/lib/server/env";
import { NextResponse, type NextRequest } from "next/server";
import { backendFetch } from "@/lib/server/backend-client";
import {
  clearSessionCookie,
  SESSION_COOKIE_NAME,
  unsealSessionToken,
  verifyCsrfRequest,
} from "@/lib/server/session-cookie";

export const maxDuration = 90;

const ALLOWED_PUBLIC_READ_SUBPATHS = [
  /^consultations\/[0-9a-f-]{36}\/availability$/i,
  /^app-config$/i,
];

function resolveUpstreamPath(segments: string[], method: string): string | null {
  if (!segments.length) return null;
  if (segments.some((s) => !s || s === "." || s === ".." || s.includes("\\") || s.includes("/"))) {
    return null;
  }
  const joined = segments.join("/");
  if (method === "GET" && ALLOWED_PUBLIC_READ_SUBPATHS.some((re) => re.test(joined))) {
    return `/${joined}`;
  }
  return `/admin/${joined}`;
}

async function handleProxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const method = request.method.toUpperCase();
  const csrf = verifyCsrfRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ code: "CSRF_INVALID", message: csrf.reason }, { status: 403 });
  }

  const token = unsealSessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!token) {
    const res = NextResponse.json(
      { code: "UNAUTHORIZED", message: "Authentication required." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
    clearSessionCookie(res, request);
    return res;
  }

  const { path } = await context.params;
  const upstreamPath = resolveUpstreamPath(path, method);
  if (!upstreamPath) {
    return NextResponse.json({ message: "Invalid API path." }, { status: 400 });
  }

  const search = request.nextUrl.searchParams.toString();
  const fullPath = search ? `${upstreamPath}?${search}` : upstreamPath;

  let body: unknown = undefined;
  if (method !== "GET" && method !== "HEAD") {
    const raw = await request.text();
    if (raw) {
      try {
        body = JSON.parse(raw);
      } catch {
        return NextResponse.json({ message: "Invalid JSON request body." }, { status: 400 });
      }
    }
  }

  const extraHeaders: Record<string, string> = {};
  if (request.headers.get("x-admin-confirm") === "true") {
    extraHeaders["X-Admin-Confirm"] = "true";
  }

  try {
    if (method === "GET" && /^\/admin\/commerce\/orders\/[0-9a-f-]{36}\/receipt\.pdf$/i.test(upstreamPath)) {
      const pdf = await fetch(`${getBackendApiBaseUrl()}${upstreamPath}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000) });
      if (!pdf.ok) return NextResponse.json({ message: 'Receipt unavailable' }, { status: pdf.status });
      return new NextResponse(await pdf.arrayBuffer(), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="purchase-receipt.pdf"', 'Cache-Control': 'private, no-store' } });
    }
    const upstream = await backendFetch(fullPath, {
      method,
      token,
      body,
      headers: extraHeaders,
      ...(method === "POST" && upstreamPath === "/admin/live-sessions" ? { timeoutMs: 75000 } : {}),
    });

    const response = NextResponse.json(upstream.data, {
      status: upstream.status,
      headers: { "Cache-Control": "no-store" },
    });

    if (upstream.status === 401) {
      clearSessionCookie(response, request);
    }

    return response;
  } catch {
    return NextResponse.json(
      { message: "Backend API is currently unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, ctx);
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, ctx);
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, ctx);
}

export async function PUT(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, ctx);
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return handleProxy(req, ctx);
}
