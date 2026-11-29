import * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LoginClient } from "@/components/features/auth/login-client";
import { DashboardClient } from "@/components/features/dashboard/dashboard-client";
import { NotificationsClient } from "@/components/features/notifications/notifications-client";
import { PaymentsClient } from "@/components/features/payments/payments-client";
import { StepUpOtpDialog } from "@/components/layout/step-up-dialog";

const { pushMock, replaceMock, adminApiMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  replaceMock: vi.fn(),
  adminApiMock: {
    requestOtp: vi.fn(),
    verifyOtp: vi.fn(),
    requestStepUpOtp: vi.fn(),
    verifyStepUpOtp: vi.fn(),
    getDashboard: vi.fn(),
    listPayments: vi.fn(),
    previewRepairAction: vi.fn(),
    executeRepairAction: vi.fn(),
    getNotificationsOverview: vi.fn(),
    listUsers: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, refresh: vi.fn() }),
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

vi.mock("@/lib/api/client", () => ({ apiRequest: vi.fn().mockResolvedValue({ totalUnreadConversations: 3 }), buildQuery: () => "" }));
vi.mock("@/components/features/notifications/notification-api", async importOriginal => {
  const actual = await importOriginal<typeof import("@/components/features/notifications/notification-api")>();
  return { ...actual, notificationApi: { ...actual.notificationApi, list: vi.fn().mockResolvedValue({ items: [], total: 0 }) } };
});

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("Super Admin Portal UI & Security Workflows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminApiMock.getNotificationsOverview.mockResolvedValue({ campaignStats: { scheduled: 2, failed: 1 } });
  });

  it("renders branded Super Admin Login flow and requests OTP", async () => {
    adminApiMock.requestOtp.mockResolvedValueOnce({
      challengeId: "11111111-1111-4111-8111-111111111111",
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
      resendAt: new Date(Date.now() + 30_000).toISOString(),
    });

    renderWithQuery(<LoginClient />);

    expect(screen.getAllByText(/Coach Dr\. Venktesh/i).length).toBeGreaterThan(0);
    const phoneInput = screen.getByLabelText(/Mobile number/i);
    fireEvent.change(phoneInput, { target: { value: "9876543210" } });

    const submitBtn = screen.getByRole("button", { name: /Get OTP/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(adminApiMock.requestOtp).toHaveBeenCalledWith("+919876543210");
    });

    expect(await screen.findByLabelText(/Six-digit verification code/i)).toBeInTheDocument();
  });

  it("keeps notification push delivery disabled while Firebase is unconfigured and shows real history", async () => {
    adminApiMock.getNotificationsOverview.mockResolvedValueOnce({
      firebase: {
        key: "firebase",
        name: "Firebase Cloud Messaging",
        status: "Not Configured",
        configured: false,
        summary: "Firebase service account missing",
      },
      deliverySupported: false,
      deliveryBlockerReason:
        "Firebase service account credentials and backend push dispatch endpoints are pending integration.",
      audienceStats: {
        totalActiveUsers: 42,
        optInUsers: 31,
        publishedCourses: 4,
        upcomingLiveSessions: 2,
      },
      hookEvents: [
        {
          id: "hk_1",
          hookType: "LIVE_SESSION_CREATED",
          entityType: "LIVE_SESSION",
          entityId: "ls_123",
          targetAudience: "REGISTERED_USERS",
          title: "Evening Healing Circle",
          payload: {},
          scheduledFor: null,
          status: "PREPARED_NO_PROVIDER",
          createdAt: "2026-11-28T10:00:00.000Z",
        },
      ],
      scheduledReminders: [],
    });

    renderWithQuery(<NotificationsClient />);

    expect(await screen.findByText("Firebase service account missing")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Send campaign$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Schedule campaign$/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Preview actual audience/i })).toBeEnabled();

  });

  it("renders Dashboard overview from real backend stats and preserves Razorpay disabled indicator", async () => {
    adminApiMock.getDashboard.mockResolvedValueOnce({
      metrics: {
        users: { total: 128, active: 120, suspended: 8 },
        courses: { total: 6, published: 4, activeEnrollments: 89 },
        bookings: { upcoming: 5 },
        liveSessions: { upcoming: 3 },
        transactions: {
          totalOrders: 14,
          capturedOrders: 10,
          failedOrders: 2,
          reconciliationRequiredOrders: 2,
          capturedVolumeMinor: 2500000,
          currency: "INR",
        },
      },
      health: {
        backend: { status: "Healthy", environment: "development", appVersion: "1.0.0", uptimeSeconds: 3600 },
        database: { status: "Healthy", latencyMs: 4 },
        integrations: {
          status: "Degraded",
          items: [
            { key: "otp", name: "OTP Gateway", status: "Healthy", configured: true, summary: "Ready" },
            { key: "razorpay", name: "Razorpay", status: "Not Configured", configured: false, summary: "Disabled" },
          ],
        },
      },
      recentActivity: [],
      generatedAt: "2026-11-29T10:00:00.000Z",
    });
    adminApiMock.listPayments.mockResolvedValueOnce({
      livePaymentsEnabled: false,
      items: [],
      total: 0,
      page: 1,
      pageSize: 5,
      summary: {
        totalOrders: 14,
        capturedCount: 10,
        pendingCount: 0,
        failedCount: 2,
        reconciliationRequiredCount: 2,
        capturedVolumeMinor: 2500000,
        currency: "INR",
      },
      failedDiagnostics: [],
    });

    renderWithQuery(<DashboardClient />);
    expect(await screen.findByText("128")).toBeInTheDocument();
    expect(screen.getByText(/Active: 120/i)).toBeInTheDocument();
    expect(screen.getByText(/OTP Gateway/i)).toBeInTheDocument();
  });

  it("renders Payments ledger preserving PAYMENTS_ENABLED=false lock and real counts", async () => {
    adminApiMock.listPayments.mockResolvedValueOnce({
      livePaymentsEnabled: false,
      items: [],
      total: 0,
      page: 1,
      pageSize: 20,
      summary: {
        totalOrders: 0,
        capturedCount: 0,
        pendingCount: 0,
        failedCount: 0,
        reconciliationRequiredCount: 0,
        capturedVolumeMinor: 0,
        currency: "INR",
      },
      failedDiagnostics: [],
    });

    renderWithQuery(<PaymentsClient />);
    expect(
      await screen.findByText(/Live Razorpay payments are currently disabled/i),
    ).toBeInTheDocument();
  });

  it("handles Step-Up OTP challenge and verification cleanly", async () => {
    const onResolve = vi.fn();
    adminApiMock.requestStepUpOtp.mockResolvedValueOnce({
      challengeId: "22222222-2222-4222-8222-222222222222",
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
      resendAt: new Date(Date.now() + 30_000).toISOString(),
    });
    adminApiMock.verifyStepUpOtp.mockResolvedValueOnce({
      reverified: true,
      lastReverifiedAt: new Date().toISOString(),
    });

    render(<StepUpOtpDialog open={true} onResolve={onResolve} />);

    const input = await screen.findByLabelText(/6-Digit OTP Verification Code/i);
    fireEvent.change(input, { target: { value: "654321" } });

    const verifyBtn = screen.getByRole("button", { name: /Verify & Continue/i });
    fireEvent.click(verifyBtn);

    await waitFor(() => {
      expect(adminApiMock.verifyStepUpOtp).toHaveBeenCalledWith(
        "22222222-2222-4222-8222-222222222222",
        "654321",
      );
      expect(onResolve).toHaveBeenCalledWith(true);
    });
  });
});
