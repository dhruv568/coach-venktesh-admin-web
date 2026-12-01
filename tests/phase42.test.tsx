import * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextRequest } from "next/server";
import { SystemHealthClient } from "@/components/features/system-health/system-health-client";
import { MuxVideoStudio } from "@/components/features/courses/mux-video-studio";
import { LoginClient } from "@/components/features/auth/login-client";
import { StatusBadge } from "@/components/ui/status-badge";

const { adminApiMock, apiRequestMock, backendFetchMock, clearSessionCookieMock } = vi.hoisted(() => ({
  adminApiMock: {
    getDiagnostics: vi.fn(),
    listRepairActions: vi.fn(),
    diagnoseUser: vi.fn(),
    diagnoseCourses: vi.fn(),
    diagnoseBookings: vi.fn(),
    diagnoseMux: vi.fn(),
    diagnoseZoom: vi.fn(),
    previewRepairAction: vi.fn(),
    executeRepairAction: vi.fn(),
    rollbackRepairOperation: vi.fn(),
    requestOtp: vi.fn(),
    verifyOtp: vi.fn(),
  },
  apiRequestMock: vi.fn(),
  backendFetchMock: vi.fn(),
  clearSessionCookieMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

vi.mock("next/image", () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={props.alt || ""} src={typeof props.src === "string" ? props.src : ""} className={props.className} />
  ),
}));

vi.mock("@/components/providers/app-providers", () => ({
  useAdminUi: () => ({
    toast: vi.fn(),
    confirm: vi.fn().mockResolvedValue(true),
    triggerStepUp: vi.fn().mockResolvedValue(true),
    theme: "light",
    toggleTheme: vi.fn(),
  }),
}));

vi.mock("@/lib/api/endpoints", () => ({
  adminApi: adminApiMock,
}));

vi.mock("@/lib/api/client", async (orig) => ({
  ...(await orig<object>()),
  apiRequest: apiRequestMock,
}));

vi.mock("@/lib/server/backend-client", () => ({
  backendFetch: backendFetchMock,
}));

vi.mock("@/lib/server/session-cookie", () => ({
  SESSION_COOKIE_NAME: "cv_admin_session",
  verifyCsrfRequest: () => ({ ok: true }),
  unsealSessionToken: (val?: string) => (val === "valid-cookie" ? "raw-session-token" : null),
  clearSessionCookie: clearSessionCookieMock,
}));

function renderQuery(ui: React.ReactNode) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {ui}
    </QueryClientProvider>,
  );
}

describe("Phase 42 Super Admin Reliability, Mux Branding Removal, and System Health UI", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    apiRequestMock.mockResolvedValue({ totalUnreadConversations: 0 });
  });

  it("renders SystemHealthClient separating current integration health, active unresolved incidents, and historical audit logs with zero visible Mux branding", async () => {
    adminApiMock.getDiagnostics.mockResolvedValueOnce({
      backend: { status: "Healthy", environment: "production", appVersion: "0.2.0", uptimeSeconds: 7200 },
      database: { status: "Healthy", latencyMs: 6 },
      integrations: [
        {
          key: "otp",
          name: "SMS Verification (OTP)",
          status: "Unverified",
          configured: true,
          summary: "Credentials configured. Live SMS delivery is unverified until a verification code is sent.",
          verificationState: "Unverified",
        },
        {
          key: "mux",
          name: "Video Streaming Service",
          status: "Healthy",
          configured: true,
          summary: "Video upload, processing, and signed playback are active.",
          verificationState: "Verified",
        },
        {
          key: "razorpay",
          name: "Razorpay Payments",
          status: "Unavailable",
          configured: false,
          summary: "Live Razorpay payments are currently disabled.",
          verificationState: "Unavailable",
        },
      ],
      activeIncidents: [
        {
          id: "inc-1",
          category: "API_ERROR",
          operationName: "POST /api/v1/auth/verify-otp",
          status: "FAILED",
          sanitizedMessage: "Verification gateway timeout",
          requestId: "req-active-42",
          lifecycle: "ACTIVE_INCIDENT",
          isHistorical: false,
          createdAt: "2026-12-01T05:00:00.000Z",
        },
      ],
      historicalErrors: [
        {
          id: "hist-1",
          category: "API_ERROR",
          operationName: "GET /api/v1/categories",
          status: "RESOLVED",
          sanitizedMessage: "Transient startup database delay",
          requestId: "req-hist-42",
          lifecycle: "RESOLVED_HISTORICAL",
          isHistorical: true,
          resolvedAt: "2026-11-30T10:00:00.000Z",
          createdAt: "2026-11-29T09:00:00.000Z",
        },
      ],
      errorSummary: {
        recentErrorsCount: 52,
        activeRecentCount: 1,
        unresolvedHistoricalCount: 44,
        confirmedOngoingCount: 45,
        resolvedHistoricalCount: 7,
        manualAcknowledgmentCount: 3,
        verifiedRecoveryCount: 4,
        totalOpenIncidents: 45,
        failedBackgroundCount: 0,
        windowHours: 24,
        displayLimits: {
          activeIncidentsLimit: 40,
          historicalErrorsLimit: 40,
          backgroundJobsLimit: 20,
          activeTruncated: true,
        },
      },
      recentApiErrors: [],
      failedBackgroundOperations: [],
      recentRepairOperations: [],
    });
    adminApiMock.listRepairActions.mockResolvedValueOnce({
      actions: [
        {
          key: "refresh_mux_video_status",
          title: "Refresh Video Processing Status",
          explanation: "Checks the video streaming service for the latest status.",
          requiresTargetId: true,
          targetLabel: "Target Lesson UUID",
          requiresConfirmation: false,
          rollbackSupported: false,
        },
        {
          key: "resolve_acknowledged_incidents",
          title: "Resolve Selected Error Incidents",
          explanation: "Requires explicitly selected incidents and reason.",
          requiresTargetId: false,
          requiresIncidentSelection: true,
          requiresConfirmation: true,
          rollbackSupported: false,
        },
      ],
    });
    adminApiMock.previewRepairAction.mockResolvedValueOnce({
      action: { key: "resolve_acknowledged_incidents" },
      impactPreview: {
        affectedCount: 1,
        selectedIncidentIds: ["inc-1"],
        remainingOpenCount: 44,
        description: "Will resolve 1 explicitly selected open incident(s) while preserving 44 unselected active incident(s).",
      },
    });
    adminApiMock.executeRepairAction.mockResolvedValueOnce({
      operationId: "op-42-1",
      idempotentReplay: false,
      canRollback: false,
      executionResult: { resolvedCount: 1, resolutionType: "VERIFIED_TECHNICAL_RECOVERY" },
    });

    const { container } = renderQuery(<SystemHealthClient />);

    expect(await screen.findByText("Current Integration Health")).toBeInTheDocument();
    expect(screen.getByText("Primary Database")).toBeInTheDocument();
    expect(screen.getByText("SMS Verification (OTP)")).toBeInTheDocument();
    expect(screen.getByText("Video Streaming Service")).toBeInTheDocument();
    expect(screen.getByText("Unverified")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\bmux\b/i);

    const errorsTab = screen.getByRole("tab", { name: /Incidents & Error Audit/i });
    fireEvent.mouseDown(errorsTab, { button: 0 });
    fireEvent.click(errorsTab);
    expect(await screen.findByText("Active & Unresolved Incidents")).toBeInTheDocument();
    expect(screen.getByText("Historical Error Audit Log")).toBeInTheDocument();
    expect(screen.getByText("45")).toBeInTheDocument();
    expect(screen.getByText("52")).toBeInTheDocument();
    expect(screen.getByText("req-active-42")).toBeInTheDocument();
    expect(screen.getByText("req-hist-42")).toBeInTheDocument();

    // Select inc-1 and open resolution dialog requiring classification + reason
    const checkbox = screen.getByLabelText("Select incident req-active-42");
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole("button", { name: /Resolve Selected \(1\)/i }));
    expect(await screen.findByText("Resolve Selected Error Incidents")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Confirm Incident Resolution/i })).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Resolution Classification"), {
      target: { value: "VERIFIED_TECHNICAL_RECOVERY" },
    });
    fireEvent.change(screen.getByLabelText(/Audit Resolution Reason/i), {
      target: { value: "Verified gateway timeout fix in prod logs" },
    });
    const confirmBtn = screen.getByRole("button", { name: /Confirm Incident Resolution/i });
    expect(confirmBtn).toBeEnabled();
    fireEvent.click(confirmBtn);
    await vi.waitFor(() => {
      expect(adminApiMock.executeRepairAction).toHaveBeenCalledWith("resolve_acknowledged_incidents", {
        incidentIds: ["inc-1"],
        reason: "Verified gateway timeout fix in prod logs",
        resolutionType: "VERIFIED_TECHNICAL_RECOVERY",
      });
    });
  });

  it("removes visible Mux and MyProFunnels branding from MuxVideoStudio, LoginClient, and StatusBadge", () => {
    const studio = renderQuery(
      <MuxVideoStudio
        courseId="c1"
        onUpdated={vi.fn()}
          lesson={{
          id: "l1",
          courseId: "c1",
          moduleId: null,
          title: "Chakra Healing Basics",
          description: "Healing fundamentals",
          displayOrder: 0,
          durationSeconds: 320,
          isPreview: false,
          publicationStatus: "PUBLISHED",
          mediaProvider: "mux",
          muxUploadId: "up_1",
          muxAssetId: "asset_1",
          muxPlaybackId: "play_1",
          muxPlaybackPolicy: "signed",
          videoTitle: "Chakra Healing Basics",
          videoDescription: null,
          videoProcessingStatus: "READY",
          videoErrorSummary: null,
          uploadRequestedAt: null,
          videoUploadedAt: null,
          videoReadyAt: null,
          videoLastSyncedAt: null,
          videoHistory: [],
        }}
      />,
    );
    expect(studio.container.textContent).toContain("Course Video Status:");
    expect(studio.container.textContent).toContain("Preview Course Video");
    expect(studio.container.textContent).not.toMatch(/\bmux\b/i);

    const login = renderQuery(<LoginClient />);
    expect(login.container.textContent).not.toMatch(/MyProFunnels/i);

    const { container: badgeContainer } = render(<StatusBadge status="Unverified" />);
    expect(badgeContainer.textContent).toContain("Unverified");
  });

  it("step-up verify-otp route preserves Admin session cookie on wrong OTP 401 and clears it only on genuine session 401", async () => {
    const { POST } = await import("@/app/api/auth/step-up/verify-otp/route");
    const makeReq = () =>
      new NextRequest("http://localhost:3000/api/auth/step-up/verify-otp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: "cv_admin_session=valid-cookie",
        },
        body: JSON.stringify({
          challengeId: "11111111-1111-4111-8111-111111111111",
          code: "123456",
        }),
      });

    backendFetchMock.mockResolvedValueOnce({
      ok: false,
      status: 401,
      data: { code: "OTP_INVALID", message: "Invalid verification code." },
    });
    const otpWrongRes = await POST(makeReq());
    expect(otpWrongRes.status).toBe(401);
    expect(clearSessionCookieMock).not.toHaveBeenCalled();

    backendFetchMock.mockResolvedValueOnce({
      ok: false,
      status: 401,
      data: { code: "UNAUTHORIZED", message: "Session expired." },
    });
    const sessionExpiredRes = await POST(makeReq());
    expect(sessionExpiredRes.status).toBe(401);
    expect(clearSessionCookieMock).toHaveBeenCalledTimes(1);
  });
});
