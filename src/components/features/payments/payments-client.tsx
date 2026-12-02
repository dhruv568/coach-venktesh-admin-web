"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  RefreshCw,
  Search,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { adminApi } from "@/lib/api/endpoints";
import type { AdminPaymentOrderItem } from "@/lib/api/types";
import { formatCurrencyMinor, formatIstDateTime } from "@/lib/utils";
import { useAdminUi } from "@/components/providers/app-providers";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/ui/state-views";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableWrapper,
} from "@/components/ui/table";

export function PaymentsClient() {
  const { toast, confirm } = useAdminUi();
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [purposeFilter, setPurposeFilter] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [selectedOrder, setSelectedOrder] = React.useState<AdminPaymentOrderItem | null>(null);
  const [reconcilePreview, setReconcilePreview] = React.useState<{
    affectedCount: number;
    description: string;
  } | null>(null);
  const [reconcileBusy, setReconcileBusy] = React.useState(false);

  React.useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [searchInput]);

  const paymentsQuery = useQuery({
    queryKey: [
      "admin",
      "payments",
      { page, status: statusFilter, purpose: purposeFilter, search: debouncedSearch },
    ],
    queryFn: ({ signal }) =>
      adminApi.listPayments(
        {
          page,
          pageSize: 20,
          status: statusFilter || undefined,
          purpose: purposeFilter || undefined,
          search: debouncedSearch || undefined,
        },
        signal,
      ),
  });

  const handlePreviewReconcile = async () => {
    setReconcileBusy(true);
    try {
      const res = await adminApi.previewRepairAction("reconcile_verified_enrollments");
      setReconcilePreview({
        affectedCount: res.impactPreview.affectedCount,
        description: res.impactPreview.description,
      });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to preview reconciliation.", "error");
    } finally {
      setReconcileBusy(false);
    }
  };

  const handleExecuteReconcile = async () => {
    const ok = await confirm({
      title: "Run Verified Enrollment Reconciliation",
      description:
        "Safely grant missing ACTIVE course enrollments for orders that already have a VERIFIED & CAPTURED payment record without touching gateway configuration.",
      confirmLabel: "Run Reconciliation",
    });
    if (!ok) return;

    setReconcileBusy(true);
    try {
      const res = await adminApi.executeRepairAction("reconcile_verified_enrollments");
      toast(
        res.idempotentReplay
          ? "Reconciliation already executed for this window."
          : "Verified payment enrollment reconciliation completed.",
      );
      setReconcilePreview(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "payments"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] }),
      ]);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Reconciliation execution failed.", "error");
    } finally {
      setReconcileBusy(false);
    }
  };

  if (paymentsQuery.isPending) {
    return <PageSkeleton />;
  }

  if (paymentsQuery.isError) {
    return (
      <ErrorState
        title="Unable to load payments ledger"
        message={paymentsQuery.error.message}
        onRetry={() => paymentsQuery.refetch()}
      />
    );
  }

  const data = paymentsQuery.data;
  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-heading)] sm:text-3xl">
            Payments &amp; Verified Revenue Ledger
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Audit Razorpay orders, verified transaction receipts, and authorized enrollment reconciliation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" loading={reconcileBusy} onClick={handlePreviewReconcile}>
            <Wrench className="h-4 w-4" aria-hidden="true" />
            Reconcile Verified Orders
          </Button>
          <Button
            variant="ghost"
            onClick={() => paymentsQuery.refetch()}
            loading={paymentsQuery.isFetching}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Razorpay Production Mode Safety Banner */}
      <Card className="border-[var(--border-gold)]/80 bg-[var(--brand-lavender)]/35">
        <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#42144f] text-[#f6e7ba]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--text-heading)]">
                  Razorpay Payment Gateway Status
                </span>
                <StatusBadge status={data.livePaymentsEnabled ? "ACTIVE" : "Not Configured"} />
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {data.livePaymentsEnabled
                  ? `Verified payment checkout is active in the current backend environment.${data.gateway?.distributionChannel ? ` Channel: ${data.gateway.distributionChannel} (${data.gateway.directApkDigitalCheckoutEnabled ? "Razorpay enabled for courses, live classes & consultations" : "Razorpay enabled for consultations"}).` : ""}`
                  : "Live Razorpay payments are currently disabled (PAYMENTS_ENABLED=false). This portal preserves that safety lock and only reflects real database orders."}
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Zero simulated transactions
          </span>
        </CardContent>
      </Card>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Verified Captured Volume</span>
              <IndianRupee className="h-4 w-4 text-[var(--brand-gold)]" />
            </CardDescription>
            <CardTitle className="font-display text-2xl">
              {formatCurrencyMinor(data.summary.capturedVolumeMinor, data.summary.currency)}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-[var(--text-muted)]">
            From {data.summary.capturedCount} verified captured orders
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Total Recorded Orders</span>
              <CreditCard className="h-4 w-4 text-[var(--text-heading)]" />
            </CardDescription>
            <CardTitle className="font-display text-2xl">{data.summary.totalOrders}</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-[var(--text-muted)]">
            Captured: {data.summary.capturedCount} • Pending: {data.summary.pendingCount}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Failed Gateway Orders</span>
              <AlertTriangle className="h-4 w-4 text-[#b3261e]" />
            </CardDescription>
            <CardTitle className="font-display text-2xl">{data.summary.failedCount}</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-[var(--text-muted)]">
            Signature mismatches or declined attempts
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Needs Reconciliation</span>
              <CheckCircle2 className="h-4 w-4 text-[#9a6700]" />
            </CardDescription>
            <CardTitle className="font-display text-2xl">
              {data.summary.reconciliationRequiredCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-[var(--text-muted)]">
            Review and run safe fulfillment check
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 py-4 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search student, order ID, or item..."
              className="pl-9"
              aria-label="Search payment orders"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter order status"
          >
            <option value="">All Payment Statuses</option>
            <option value="CAPTURED">Captured</option>
            <option value="PENDING">Pending</option>
            <option value="FAILED">Failed</option>
            <option value="RECONCILIATION_REQUIRED">Reconciliation Required</option>
          </Select>
          <Select
            value={purposeFilter}
            onChange={(e) => {
              setPurposeFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter payment purpose"
          >
            <option value="">All Purposes</option>
            <option value="COURSE">Course Enrollment</option>
            <option value="BOOKING">1:1 / Group Booking</option>
            <option value="LIVE_SESSION">Paid Live Class</option>
          </Select>
        </CardContent>
      </Card>

      {/* Transactions Table */}
      {data.items.length === 0 ? (
        <EmptyState
          title="No payment orders recorded"
          message="Payment orders from courses, consultations, and paid live classes appear here once recorded."
        />
      ) : (
        <div className="space-y-4">
          <TableWrapper>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Purpose &amp; Item</TableHead>
                  <TableHead>Provider / Order ID</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Recorded At</TableHead>
                  <TableHead className="text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell>
                      <div className="font-semibold text-[var(--text-heading)]">{order.user.name}</div>
                      <div className="text-xs text-[var(--text-muted)]">{order.user.phoneMasked}</div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={order.purpose} />
                      </div>
                      <div className="mt-1 text-xs text-[var(--text-primary)]">
                        {order.course?.title ||
                          order.liveSession?.title ||
                          order.titleSnapshot ||
                          (order.booking
                            ? `Consultation (${formatIstDateTime(order.booking.startAt)})`
                            : "—")}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-medium uppercase">{order.provider}</div>
                      <div className="font-mono text-[11px] text-[var(--text-muted)]">
                        {order.providerOrderId || order.id.slice(0, 14)}
                      </div>
                    </TableCell>
                    <TableCell className="font-semibold text-[var(--text-heading)] whitespace-nowrap">
                      {formatCurrencyMinor(order.amountMinor, order.currency)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={order.paymentStatus ?? order.status} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {formatIstDateTime(order.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => setSelectedOrder(order)}>
                        Inspect
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableWrapper>

          <div className="flex flex-col items-center justify-between gap-2 text-xs text-[var(--text-muted)] sm:flex-row">
            <span>
              Page {data.page} of {totalPages} ({data.total} total)
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Failed / Attention Section */}
      {data.failedDiagnostics.length > 0 && (
        <Card className="border-[#b3261e]/30">
          <CardHeader>
            <CardTitle className="text-base text-[#b3261e] dark:text-[#fca5a5]">
              Orders Flagged for Reconciliation or Attention ({data.failedDiagnostics.length})
            </CardTitle>
            <CardDescription>
              Sanitized diagnostics for incomplete or failed payment orders.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.failedDiagnostics.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/35 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono font-medium">{item.id.slice(0, 12)}</span> •{" "}
                  <span>{item.purpose}</span> •{" "}
                  <span className="font-semibold">
                    {formatCurrencyMinor(item.amountMinor, item.currency)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[var(--text-muted)]">{formatIstDateTime(item.updatedAt)}</span>
                  <StatusBadge status={item.status} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Order Detail Modal */}
      <Dialog open={Boolean(selectedOrder)} onOpenChange={(open) => !open && setSelectedOrder(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Payment Order &amp; Gateway Receipts</DialogTitle>
            <DialogDescription>
              Order Reference: <span className="font-mono">{selectedOrder?.providerOrderId || selectedOrder?.id}</span>
            </DialogDescription>
          </DialogHeader>
          {selectedOrder && (
            <div className="space-y-4">
              <div className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/35 p-4 text-sm sm:grid-cols-2">
                <div>
                  <div className="text-xs text-[var(--text-muted)]">User</div>
                  <div className="font-semibold text-[var(--text-heading)]">{selectedOrder.user.name}</div>
                  <div className="text-xs text-[var(--text-muted)]">{selectedOrder.user.phoneMasked}</div>
                </div>
                <div>
                  <div className="text-xs text-[var(--text-muted)]">Amount &amp; Status</div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">
                      {formatCurrencyMinor(selectedOrder.amountMinor, selectedOrder.currency)}
                    </span>
                    <StatusBadge status={selectedOrder.paymentStatus ?? selectedOrder.status} />
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[var(--text-muted)]">Verified At</div>
                  <div className="text-xs">{formatIstDateTime(selectedOrder.verifiedAt)}</div>
                </div>
                <div>
                  <div className="text-xs text-[var(--text-muted)]">Fulfilled At</div>
                  <div className="text-xs">{formatIstDateTime(selectedOrder.fulfilledAt)}</div>
                </div>
                {selectedOrder.receipt && (
                  <div>
                    <div className="text-xs text-[var(--text-muted)]">Receipt</div>
                    <a
                      className="text-xs font-medium text-[var(--brand-purple)] underline"
                      href={`/api/admin/commerce/orders/${selectedOrder.id}/receipt.pdf`}
                    >
                      Download {selectedOrder.receipt.number}
                    </a>
                  </div>
                )}
                {(selectedOrder.cancelledAt || selectedOrder.expiresAt) && (
                  <div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {selectedOrder.cancelledAt ? "Cancelled At" : "Expires At"}
                    </div>
                    <div className="text-xs">
                      {formatIstDateTime(selectedOrder.cancelledAt ?? selectedOrder.expiresAt ?? null)}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-2 text-sm font-semibold text-[var(--text-heading)]">
                  Gateway Transactions ({selectedOrder.transactions.length})
                </h4>
                {selectedOrder.transactions.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    No captured gateway transactions linked to this order yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedOrder.transactions.map((tx) => (
                      <div
                        key={tx.id}
                        className="rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-mono font-medium">{tx.providerPaymentId}</div>
                            <div className="text-[var(--text-muted)]">
                              {tx.provider} • {formatIstDateTime(tx.createdAt)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold">
                              {formatCurrencyMinor(tx.amountMinor, tx.currency)}
                            </span>
                            <StatusBadge status={tx.status} />
                          </div>
                        </div>
                        {tx.refunds && tx.refunds.length > 0 && (
                          <div className="mt-2 space-y-1 border-t border-[var(--border-subtle)] pt-2">
                            {tx.refunds.map((refund) => (
                              <div key={refund.id} className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[var(--text-muted)]">
                                  Refund {refund.providerRefundId ?? refund.id.slice(0, 10)}: {refund.reason}
                                </span>
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold">
                                    {formatCurrencyMinor(refund.amountMinor, tx.currency)}
                                  </span>
                                  <StatusBadge status={refund.status} />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedOrder(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reconciliation Preview Modal */}
      <Dialog open={Boolean(reconcilePreview)} onOpenChange={(open) => !open && setReconcilePreview(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Enrollment Reconciliation Preview</DialogTitle>
            <DialogDescription>
              Safe backend repair inspection before committing changes.
            </DialogDescription>
          </DialogHeader>
          {reconcilePreview && (
            <div className="space-y-3 text-sm">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-4">
                <div className="text-xs text-[var(--text-muted)]">Records Requiring Reconciliation</div>
                <div className="mt-1 font-display text-2xl font-bold text-[var(--text-heading)]">
                  {reconcilePreview.affectedCount}
                </div>
                <p className="mt-2 text-xs text-[var(--text-primary)]">{reconcilePreview.description}</p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReconcilePreview(null)}>
              Cancel
            </Button>
            <Button
              variant="gold"
              loading={reconcileBusy}
              disabled={(reconcilePreview?.affectedCount ?? 0) === 0}
              onClick={handleExecuteReconcile}
            >
              Execute Reconciliation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
