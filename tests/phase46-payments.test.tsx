import * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PaymentsClient } from "@/components/features/payments/payments-client";
import type { AdminPaymentsResponse } from "@/lib/api/types";

const { adminApiMock, toastMock, confirmMock, triggerStepUpMock } = vi.hoisted(() => ({
  adminApiMock: {
    listPayments: vi.fn(),
    previewRepairAction: vi.fn(),
    executeRepairAction: vi.fn(),
  },
  toastMock: vi.fn(),
  confirmMock: vi.fn().mockResolvedValue(true),
  triggerStepUpMock: vi.fn().mockResolvedValue(true),
}));

vi.mock("@/components/providers/app-providers", () => ({
  useAdminUi: () => ({
    toast: toastMock,
    confirm: confirmMock,
    triggerStepUp: triggerStepUpMock,
    theme: "light",
    toggleTheme: vi.fn(),
  }),
}));

vi.mock("@/lib/api/endpoints", () => ({
  adminApi: adminApiMock,
}));

function renderQuery(ui: React.ReactNode) {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {ui}
    </QueryClientProvider>,
  );
}

const samplePaymentsResponse: AdminPaymentsResponse = {
  items: [
    {
      id: "ord-course-1",
      purpose: "COURSE",
      provider: "razorpay-test",
      providerOrderId: "order_rzp_course_1",
      amountMinor: 149900,
      currency: "INR",
      status: "CAPTURED",
      paymentStatus: "CAPTURED",
      titleSnapshot: "Angel Healing Mastery",
      verifiedAt: "2026-12-02T09:00:00.000Z",
      fulfilledAt: "2026-12-02T09:00:01.000Z",
      createdAt: "2026-12-02T08:59:00.000Z",
      receipt: {
        id: "rcpt-1",
        number: "CV-2026-0001",
        issuedAt: "2026-12-02T09:00:01.000Z",
      },
      user: {
        id: "usr-1",
        name: "Asha Sharma",
        phoneMasked: "***4321",
      },
      booking: null,
      course: {
        id: "crs-1",
        title: "Angel Healing Mastery",
      },
      liveSession: null,
      transactions: [
        {
          id: "tx-1",
          provider: "razorpay-test",
          providerPaymentId: "pay_course_001",
          amountMinor: 149900,
          currency: "INR",
          status: "CAPTURED",
          verifiedAt: "2026-12-02T09:00:01.000Z",
          createdAt: "2026-12-02T09:00:00.000Z",
          refunds: [],
        },
      ],
    },
    {
      id: "ord-live-2",
      purpose: "LIVE_SESSION",
      provider: "razorpay-test",
      providerOrderId: "order_rzp_live_2",
      amountMinor: 49900,
      currency: "INR",
      status: "CAPTURED",
      paymentStatus: "REFUNDED",
      titleSnapshot: "Full Moon Healing Circle",
      verifiedAt: "2026-12-02T09:10:00.000Z",
      fulfilledAt: "2026-12-02T09:10:01.000Z",
      createdAt: "2026-12-02T09:09:00.000Z",
      receipt: {
        id: "rcpt-2",
        number: "CV-2026-0002",
        issuedAt: "2026-12-02T09:10:01.000Z",
      },
      reservation: {
        status: "CANCELLED",
        expiresAt: "2026-12-02T09:25:00.000Z",
      },
      user: {
        id: "usr-2",
        name: "Rohan Verma",
        phoneMasked: "***9876",
      },
      booking: null,
      course: null,
      liveSession: {
        id: "live-1",
        title: "Full Moon Healing Circle",
      },
      transactions: [
        {
          id: "tx-2",
          provider: "razorpay-test",
          providerPaymentId: "pay_live_002",
          amountMinor: 49900,
          currency: "INR",
          status: "CAPTURED",
          verifiedAt: "2026-12-02T09:10:01.000Z",
          createdAt: "2026-12-02T09:10:00.000Z",
          refunds: [
            {
              id: "rfnd-row-1",
              amountMinor: 49900,
              reason: "Verified Razorpay refund",
              status: "PROCESSED",
              providerRefundId: "rfnd_live_002",
              createdAt: "2026-12-02T09:20:00.000Z",
            },
          ],
        },
      ],
    },
    {
      id: "ord-booking-3",
      purpose: "BOOKING",
      provider: "razorpay-test",
      providerOrderId: "order_rzp_book_3",
      amountMinor: 99900,
      currency: "INR",
      status: "FAILED",
      paymentStatus: "CANCELLED",
      titleSnapshot: "1:1 Energy Alignment",
      cancelledAt: "2026-12-02T09:30:00.000Z",
      verifiedAt: null,
      fulfilledAt: null,
      createdAt: "2026-12-02T09:25:00.000Z",
      user: {
        id: "usr-3",
        name: "Meera Nair",
        phoneMasked: "***1122",
      },
      booking: {
        id: "bk-1",
        status: "CANCELLED",
        paymentStatus: "PENDING",
        startAt: "2026-12-03T10:00:00.000Z",
      },
      course: null,
      liveSession: null,
      transactions: [],
    },
  ],
  page: 1,
  pageSize: 20,
  total: 3,
  livePaymentsEnabled: true,
  gateway: {
    mode: "SANDBOX",
    provider: "razorpay-test",
    status: "HEALTHY",
    summary: "Direct APK distribution active (direct_apk): Razorpay enabled for consultations, courses, and live classes; store billing disabled.",
    keyIdPrefix: "rzp_test_12",
    webhookConfigured: true,
    distributionChannel: "direct_apk",
    directApkDigitalCheckoutEnabled: true,
    storeBillingEnabled: false,
  },
  summary: {
    totalOrders: 3,
    capturedCount: 1,
    pendingCount: 0,
    failedCount: 1,
    reconciliationRequiredCount: 0,
    refundedCount: 1,
    refundedVolumeMinor: 49900,
    capturedVolumeMinor: 149900,
    currency: "INR",
  },
  failedDiagnostics: [],
};

describe("Phase 46 Unified Razorpay Admin Monitoring UI", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    adminApiMock.listPayments.mockResolvedValue(samplePaymentsResponse);
  });

  it("displays course, live-class, and booking Razorpay orders with distribution banner, refund status, and receipt link", async () => {
    renderQuery(<PaymentsClient />);

    expect(await screen.findByText("Angel Healing Mastery")).toBeInTheDocument();
    expect(screen.getByText("Full Moon Healing Circle")).toBeInTheDocument();
    expect(screen.getByText("1:1 Energy Alignment")).toBeInTheDocument();

    expect(screen.getByText(/Channel: direct_apk/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Razorpay enabled for courses, live classes & consultations/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/REFUNDED/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/CANCELLED/i).length).toBeGreaterThanOrEqual(1);

    const inspectButtons = screen.getAllByRole("button", { name: /Inspect/i });
    expect(inspectButtons).toHaveLength(3);
    fireEvent.click(inspectButtons[1]!);
    expect(await screen.findByText(/Payment Order & Gateway Receipts/i)).toBeInTheDocument();
    expect(screen.getByText(/rfnd_live_002/)).toBeInTheDocument();
    const receiptLink = screen.getByRole("link", { name: /Download CV-2026-0002/i });
    expect(receiptLink).toHaveAttribute(
      "href",
      "/api/admin/commerce/orders/ord-live-2/receipt.pdf",
    );
  });

  it("filters Razorpay transactions by purpose via adminApi.listPayments", async () => {
    renderQuery(<PaymentsClient />);
    await screen.findByText("Angel Healing Mastery");

    fireEvent.change(screen.getByLabelText("Filter payment purpose"), {
      target: { value: "LIVE_SESSION" },
    });

    await waitFor(() =>
      expect(adminApiMock.listPayments).toHaveBeenCalledWith(
        expect.objectContaining({ purpose: "LIVE_SESSION", page: 1, pageSize: 20 }),
        expect.anything(),
      ),
    );
  });
});
