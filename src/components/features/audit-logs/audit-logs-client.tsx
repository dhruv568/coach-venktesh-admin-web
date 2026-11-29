"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { FileClock, RefreshCw, Search } from "lucide-react";
import { adminApi } from "@/lib/api/endpoints";
import type { AuditLogItem } from "@/lib/api/types";
import { formatIstDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

export function AuditLogsClient() {
  const [actionInput, setActionInput] = React.useState("");
  const [debouncedAction, setDebouncedAction] = React.useState("");
  const [resourceFilter, setResourceFilter] = React.useState("");
  const [resultFilter, setResultFilter] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [selectedLog, setSelectedLog] = React.useState<AuditLogItem | null>(null);

  React.useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedAction(actionInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [actionInput]);

  const logsQuery = useQuery({
    queryKey: [
      "admin",
      "audit-logs",
      { page, actionType: debouncedAction, targetResource: resourceFilter, result: resultFilter },
    ],
    queryFn: ({ signal }) =>
      adminApi.listAuditLogs(
        {
          page,
          pageSize: 25,
          actionType: debouncedAction || undefined,
          targetResource: resourceFilter || undefined,
          result: resultFilter || undefined,
        },
        signal,
      ),
  });

  if (logsQuery.isPending) {
    return <PageSkeleton />;
  }

  if (logsQuery.isError) {
    return (
      <ErrorState
        title="Unable to load audit logs"
        message={logsQuery.error.message}
        onRetry={() => logsQuery.refetch()}
      />
    );
  }

  const data = logsQuery.data;
  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-heading)] sm:text-3xl">
            Super Admin Audit Logs
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Immutable administrative ledger tracking sensitive changes, authorization checks, and recovery actions.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => logsQuery.refetch()}
          loading={logsQuery.isFetching}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Refresh Trail
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 py-4 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input
              value={actionInput}
              onChange={(e) => setActionInput(e.target.value)}
              placeholder="Filter action type (e.g. USER_ROLE)..."
              className="pl-9"
              aria-label="Filter by audit action type"
            />
          </div>
          <Select
            value={resourceFilter}
            onChange={(e) => {
              setResourceFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter target resource"
          >
            <option value="">All Target Resources</option>
            <option value="user">User</option>
            <option value="category">Category</option>
            <option value="course">Course</option>
            <option value="course_module">Course Module</option>
            <option value="lesson">Lesson</option>
            <option value="enrollment">Enrollment</option>
            <option value="consultation_service">Consultation Service</option>
            <option value="booking">Booking</option>
            <option value="live_session">Live Session</option>
            <option value="chat_conversation">Support Conversation</option>
            <option value="chat_report">Chat Report</option>
            <option value="notification_campaign">Notification Campaign</option>
            <option value="remote_config_version">Remote Config / Homepage</option>
            <option value="troubleshooting_operation">Troubleshooting Operation</option>
            <option value="system">System</option>
          </Select>
          <Select
            value={resultFilter}
            onChange={(e) => {
              setResultFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter audit result"
          >
            <option value="">All Results</option>
            <option value="SUCCESS">Success</option>
            <option value="FAILURE">Failure</option>
            <option value="DENIED">Denied</option>
          </Select>
        </CardContent>
      </Card>

      {data.items.length === 0 ? (
        <EmptyState
          title="No matching audit events"
          message="Adjust your action, resource, or result filter criteria to view administrative audit history."
        />
      ) : (
        <div className="space-y-4">
          <TableWrapper>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action Type</TableHead>
                  <TableHead>Target Resource</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Timestamp (IST)</TableHead>
                  <TableHead className="text-right">Inspect</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell>
                      <div className="font-semibold text-[var(--text-heading)]">{log.actorName}</div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {log.actorRole || "System"}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs font-medium">{log.actionType}</TableCell>
                    <TableCell className="text-xs">
                      <div className="font-medium text-[var(--text-primary)]">{log.targetResource}</div>
                      <div className="font-mono text-[11px] text-[var(--text-muted)]">
                        {log.targetId ? log.targetId.slice(0, 14) : "—"}
                      </div>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={log.result} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {formatIstDateTime(log.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => setSelectedLog(log)}>
                        <FileClock className="h-3.5 w-3.5" />
                        Diff
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableWrapper>

          <div className="flex flex-col items-center justify-between gap-2 text-xs text-[var(--text-muted)] sm:flex-row">
            <span>
              Page {data.page} of {totalPages} ({data.total} events)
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

      {/* Audit Detail / Diff Dialog */}
      <Dialog open={Boolean(selectedLog)} onOpenChange={(open) => !open && setSelectedLog(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-mono text-base">{selectedLog?.actionType}</DialogTitle>
            <DialogDescription>
              Request ID: <span className="font-mono">{selectedLog?.requestId}</span> •{" "}
              {selectedLog ? formatIstDateTime(selectedLog.createdAt) : ""}
            </DialogDescription>
          </DialogHeader>
          {selectedLog && (
            <div className="space-y-4">
              {selectedLog.errorSummary && (
                <div className="rounded-xl border border-[#b3261e]/35 bg-[#b3261e]/10 p-3 text-xs text-[#b3261e] dark:text-[#fca5a5]">
                  Error Summary: {selectedLog.errorSummary}
                </div>
              )}
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <div className="mb-1 text-xs font-semibold text-[var(--text-muted)]">
                    Previous Values
                  </div>
                  <pre className="max-h-72 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3 text-[11px]">
                    {JSON.stringify(selectedLog.previousValues ?? null, null, 2)}
                  </pre>
                </div>
                <div>
                  <div className="mb-1 text-xs font-semibold text-[var(--text-heading)]">
                    Updated Values
                  </div>
                  <pre className="max-h-72 overflow-auto rounded-xl border border-[var(--border-gold)] bg-[var(--bg-muted)]/40 p-3 text-[11px]">
                    {JSON.stringify(selectedLog.updatedValues ?? null, null, 2)}
                  </pre>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedLog(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
