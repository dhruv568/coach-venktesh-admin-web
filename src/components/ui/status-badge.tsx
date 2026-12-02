import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, string> = {
  // Positive / Healthy
  Healthy: "border-[#1f6e43]/30 bg-[#1f6e43]/12 text-[#1f6e43] dark:text-[#4ade80]",
  ACTIVE: "border-[#1f6e43]/30 bg-[#1f6e43]/12 text-[#1f6e43] dark:text-[#4ade80]",
  PUBLISHED: "border-[#1f6e43]/30 bg-[#1f6e43]/12 text-[#1f6e43] dark:text-[#4ade80]",
  CONFIRMED: "border-[#1f6e43]/30 bg-[#1f6e43]/12 text-[#1f6e43] dark:text-[#4ade80]",
  COMPLETED: "border-[#1f6e43]/30 bg-[#1f6e43]/12 text-[#1f6e43] dark:text-[#4ade80]",
  CAPTURED: "border-[#1f6e43]/30 bg-[#1f6e43]/12 text-[#1f6e43] dark:text-[#4ade80]",
  PAID: "border-[#1f6e43]/30 bg-[#1f6e43]/12 text-[#1f6e43] dark:text-[#4ade80]",
  SUCCESS: "border-[#1f6e43]/30 bg-[#1f6e43]/12 text-[#1f6e43] dark:text-[#4ade80]",
  READY: "border-[#1f6e43]/30 bg-[#1f6e43]/12 text-[#1f6e43] dark:text-[#4ade80]",
  PROCESSED: "border-[#1f6e43]/30 bg-[#1f6e43]/12 text-[#1f6e43] dark:text-[#4ade80]",
  RESOLVED: "border-[#1f6e43]/30 bg-[#1f6e43]/12 text-[#1f6e43] dark:text-[#4ade80]",
  RESOLVED_HISTORICAL: "border-[#1f6e43]/30 bg-[#1f6e43]/12 text-[#1f6e43] dark:text-[#4ade80]",
  VERIFIED_TECHNICAL_RECOVERY: "border-[#1f6e43]/30 bg-[#1f6e43]/12 text-[#1f6e43] dark:text-[#4ade80]",
  LIVE: "border-[#1f6e43]/30 bg-[#1f6e43]/12 text-[#1f6e43] dark:text-[#4ade80]",
  REGISTERED: "border-[#1f6e43]/30 bg-[#1f6e43]/12 text-[#1f6e43] dark:text-[#4ade80]",
  // Warning / Pending
  Degraded: "border-[#9a6700]/35 bg-[#9a6700]/12 text-[#9a6700] dark:text-[#facc15]",
  Unverified: "border-[#42144f]/30 bg-[#42144f]/10 text-[#42144f] dark:border-[#d8a83e]/35 dark:bg-[#d8a83e]/15 dark:text-[#f6e7ba]",
  MANUAL_ACKNOWLEDGMENT: "border-[#9a6700]/35 bg-[#9a6700]/12 text-[#9a6700] dark:text-[#facc15]",
  HISTORICAL_UNRESOLVED: "border-[#9a6700]/35 bg-[#9a6700]/12 text-[#9a6700] dark:text-[#facc15]",
  ACTIVE_INCIDENT: "border-[#b3261e]/35 bg-[#b3261e]/12 text-[#b3261e] dark:text-[#fca5a5]",
  PENDING: "border-[#9a6700]/35 bg-[#9a6700]/12 text-[#9a6700] dark:text-[#facc15]",
  PENDING_PAYMENT: "border-[#9a6700]/35 bg-[#9a6700]/12 text-[#9a6700] dark:text-[#facc15]",
  DRAFT: "border-[#9a6700]/35 bg-[#9a6700]/12 text-[#9a6700] dark:text-[#facc15]",
  RETRYING: "border-[#9a6700]/35 bg-[#9a6700]/12 text-[#9a6700] dark:text-[#facc15]",
  UPLOADING: "border-[#9a6700]/35 bg-[#9a6700]/12 text-[#9a6700] dark:text-[#facc15]",
  PROCESSING: "border-[#9a6700]/35 bg-[#9a6700]/12 text-[#9a6700] dark:text-[#facc15]",
  RECONCILIATION_REQUIRED: "border-[#9a6700]/35 bg-[#9a6700]/12 text-[#9a6700] dark:text-[#facc15]",
  PARTIALLY_REFUNDED: "border-[#9a6700]/35 bg-[#9a6700]/12 text-[#9a6700] dark:text-[#facc15]",
  REQUESTED: "border-[#9a6700]/35 bg-[#9a6700]/12 text-[#9a6700] dark:text-[#facc15]",
  REFUNDED: "border-[#42144f]/30 bg-[#f5edf7] text-[#42144f] dark:bg-[#78338d]/25 dark:text-[#e9d5ff]",
  SCHEDULED: "border-[#42144f]/30 bg-[#42144f]/10 text-[#42144f] dark:border-[#d8a83e]/35 dark:bg-[#d8a83e]/15 dark:text-[#f6e7ba]",
  PREPARED_NO_PROVIDER: "border-[#9a6700]/35 bg-[#9a6700]/12 text-[#9a6700] dark:text-[#facc15]",
  // Danger / Unavailable
  Unavailable: "border-[#b3261e]/35 bg-[#b3261e]/12 text-[#b3261e] dark:text-[#fca5a5]",
  SUSPENDED: "border-[#b3261e]/35 bg-[#b3261e]/12 text-[#b3261e] dark:text-[#fca5a5]",
  DEACTIVATED: "border-[#b3261e]/35 bg-[#b3261e]/12 text-[#b3261e] dark:text-[#fca5a5]",
  REVOKED: "border-[#b3261e]/35 bg-[#b3261e]/12 text-[#b3261e] dark:text-[#fca5a5]",
  FAILED: "border-[#b3261e]/35 bg-[#b3261e]/12 text-[#b3261e] dark:text-[#fca5a5]",
  CANCELLED: "border-[#b3261e]/35 bg-[#b3261e]/12 text-[#b3261e] dark:text-[#fca5a5]",
  DENIED: "border-[#b3261e]/35 bg-[#b3261e]/12 text-[#b3261e] dark:text-[#fca5a5]",
  FAILURE: "border-[#b3261e]/35 bg-[#b3261e]/12 text-[#b3261e] dark:text-[#fca5a5]",
  EXPIRED: "border-[#b3261e]/35 bg-[#b3261e]/12 text-[#b3261e] dark:text-[#fca5a5]",
  // Brand / Role
  SUPER_ADMIN: "border-[#d8a83e]/50 bg-[#f6e7ba]/55 text-[#24182a] dark:bg-[#d8a83e]/20 dark:text-[#f6e7ba]",
  ADMIN: "border-[#42144f]/30 bg-[#f5edf7] text-[#42144f] dark:bg-[#78338d]/25 dark:text-[#e9d5ff]",
};

export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const style =
    STATUS_STYLES[status] ??
    "border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-muted)]";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap",
        style,
        className,
      )}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}
