"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Database,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  ShieldCheck,
  Stethoscope,
  Wrench,
} from "lucide-react";
import { apiRequest } from "@/lib/api/client";
import { adminApi } from "@/lib/api/endpoints";
import type { RepairActionDefinition } from "@/lib/api/types";
import { formatIstDateTime, formatUptime } from "@/lib/utils";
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
import { Input, Label, Select, Textarea } from "@/components/ui/input";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function SystemHealthClient() {
  const { toast, confirm, triggerStepUp } = useAdminUi();
  const queryClient = useQueryClient();

  const [tab, setTab] = React.useState("overview");
  const [userQuery, setUserQuery] = React.useState("");
  const [diagnosticResult, setDiagnosticResult] = React.useState<{
    title: string;
    data: Record<string, unknown>;
  } | null>(null);
  const [diagBusy, setDiagBusy] = React.useState(false);

  const [repairTargets, setRepairTargets] = React.useState<Record<string, string>>({});
  const [previewModal, setPreviewModal] = React.useState<{
    action: RepairActionDefinition;
    targetId?: string;
    affectedCount: number;
    description: string;
    extra: Record<string, unknown>;
  } | null>(null);
  const [selectedIncidentIds, setSelectedIncidentIds] = React.useState<string[]>([]);
  const [resolveModalOpen, setResolveModalOpen] = React.useState(false);
  const [resolveType, setResolveType] = React.useState<"MANUAL_ACKNOWLEDGMENT" | "VERIFIED_TECHNICAL_RECOVERY">(
    "MANUAL_ACKNOWLEDGMENT",
  );
  const [resolveReason, setResolveReason] = React.useState("");
  const [resolvePreview, setResolvePreview] = React.useState<{
    affectedCount: number;
    remainingOpenCount: number;
    description: string;
  } | null>(null);
  const [repairBusy, setRepairBusy] = React.useState(false);

  const diagnosticsQuery = useQuery({
    queryKey: ["admin", "troubleshooting", "diagnostics"],
    queryFn: ({ signal }) => adminApi.getDiagnostics(signal),
  });

  const chatHealth = useQuery({ queryKey: ["admin", "chat-health"], queryFn: ({ signal }) => apiRequest<{ total: number }>("/api/admin/chat/conversations?page=1&pageSize=1", { signal }) });
  const actionsQuery = useQuery({
    queryKey: ["admin", "troubleshooting", "actions"],
    queryFn: ({ signal }) => adminApi.listRepairActions(signal),
  });

  const runModuleDiagnostic = async (
    title: string,
    loader: () => Promise<Record<string, unknown>>,
  ) => {
    setDiagBusy(true);
    try {
      const data = await loader();
      setDiagnosticResult({ title, data });
    } catch (err) {
      toast(err instanceof Error ? err.message : `Failed to run ${title}.`, "error");
    } finally {
      setDiagBusy(false);
    }
  };

  const handlePreviewRepair = async (action: RepairActionDefinition) => {
    if (action.requiresIncidentSelection || action.key === "resolve_acknowledged_incidents") {
      setTab("errors");
      toast("Select specific open incidents in Incidents & Error Audit before resolving.", "info");
      return;
    }
    const targetId = repairTargets[action.key]?.trim() || undefined;
    if (action.requiresTargetId && !targetId) {
      toast(`Please enter ${action.targetLabel || "a Target ID"} first.`, "error");
      return;
    }
    setRepairBusy(true);
    try {
      const res = await adminApi.previewRepairAction(action.key, targetId);
      setPreviewModal({
        action,
        targetId,
        affectedCount: res.impactPreview.affectedCount,
        description: res.impactPreview.description,
        extra: res.impactPreview,
      });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to preview repair impact.", "error");
    } finally {
      setRepairBusy(false);
    }
  };

  const toggleIncidentSelection = (id: string) => {
    setSelectedIncidentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const openResolveSelectedDialog = async () => {
    if (selectedIncidentIds.length === 0) {
      toast("Select one or more open incidents to resolve.", "error");
      return;
    }
    setRepairBusy(true);
    try {
      const preview = await adminApi.previewRepairAction("resolve_acknowledged_incidents", {
        incidentIds: selectedIncidentIds,
      });
      setResolvePreview({
        affectedCount: preview.impactPreview.affectedCount,
        remainingOpenCount: Number(preview.impactPreview.remainingOpenCount ?? 0),
        description: preview.impactPreview.description,
      });
      setResolveReason("");
      setResolveType("MANUAL_ACKNOWLEDGMENT");
      setResolveModalOpen(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to preview selected incidents.", "error");
    } finally {
      setRepairBusy(false);
    }
  };

  const handleResolveSelectedIncidents = async () => {
    const trimmed = resolveReason.trim();
    if (selectedIncidentIds.length === 0) {
      toast("Select at least one open incident.", "error");
      return;
    }
    if (trimmed.length < 5) {
      toast("Enter an audit reason of at least 5 characters.", "error");
      return;
    }

    const ok = await confirm({
      title:
        resolveType === "VERIFIED_TECHNICAL_RECOVERY"
          ? "Record Verified Technical Recovery?"
          : "Record Manual Incident Acknowledgment?",
      description: `Marks ${selectedIncidentIds.length} selected incident(s) as RESOLVED while keeping unselected active failures untouched.`,
      confirmLabel: "Confirm Resolution",
    });
    if (!ok) return;

    setRepairBusy(true);
    try {
      const execute = () =>
        adminApi.executeRepairAction("resolve_acknowledged_incidents", {
          incidentIds: selectedIncidentIds,
          reason: trimmed,
          resolutionType: resolveType,
        });
      let res;
      try {
        res = await execute();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (/recent|re-?auth|step-?up|RECENT_AUTH/i.test(msg)) {
          const verified = await triggerStepUp();
          if (!verified) return;
          res = await execute();
        } else {
          throw err;
        }
      }
      toast(
        res.idempotentReplay
          ? "Resolution already recorded."
          : `Resolved ${selectedIncidentIds.length} selected incident(s) atomically with audit log.`,
      );
      setResolveModalOpen(false);
      setSelectedIncidentIds([]);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "troubleshooting"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] }),
      ]);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Incident resolution failed.", "error");
    } finally {
      setRepairBusy(false);
    }
  };

  const handleExecuteRepair = async () => {
    if (!previewModal) return;
    if (previewModal.action.requiresConfirmation) {
      const ok = await confirm({
        title: `Execute "${previewModal.action.title}"`,
        description: `Proceed with safe repair on ${previewModal.affectedCount} record(s)? ${previewModal.description}`,
        confirmLabel: "Execute Repair",
      });
      if (!ok) return;
    }

    setRepairBusy(true);
    try {
      const res = await adminApi.executeRepairAction(
        previewModal.action.key,
        previewModal.targetId,
      );
      toast(
        res.idempotentReplay
          ? "Idempotent repair already recorded."
          : `Repair executed cleanly (Operation ${res.operationId.slice(0, 8)}).`,
      );
      setPreviewModal(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "troubleshooting"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] }),
      ]);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Repair execution failed.", "error");
    } finally {
      setRepairBusy(false);
    }
  };

  const handleRollbackOperation = async (operationId: string, actionKey: string) => {
    const ok = await confirm({
      title: "Rollback Repair Operation",
      description: `Undo previously applied repair "${actionKey}" (${operationId.slice(0, 8)})?`,
      confirmLabel: "Confirm Rollback",
      destructive: true,
    });
    if (!ok) return;

    setRepairBusy(true);
    try {
      await adminApi.rollbackRepairOperation(operationId);
      toast("Repair operation rolled back cleanly.");
      await queryClient.invalidateQueries({ queryKey: ["admin", "troubleshooting"] });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Rollback failed.", "error");
    } finally {
      setRepairBusy(false);
    }
  };

  if (diagnosticsQuery.isPending) {
    return <PageSkeleton />;
  }

  if (diagnosticsQuery.isError) {
    return (
      <ErrorState
        title="Unable to load system diagnostics"
        message={diagnosticsQuery.error.message}
        onRetry={() => diagnosticsQuery.refetch()}
      />
    );
  }

  const diag = diagnosticsQuery.data;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-heading)] sm:text-3xl">
            System Health &amp; Troubleshooting
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Sanitized infrastructure health, third-party integration readiness, and audited safe repair actions.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => { void diagnosticsQuery.refetch(); void chatHealth.refetch(); }}
          loading={diagnosticsQuery.isFetching}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Re-Check Health
        </Button>
      </div>

      <Card><CardHeader><CardTitle>Chat service</CardTitle></CardHeader><CardContent><p>{chatHealth.isPending ? "Checking authenticated chat API…" : chatHealth.isError ? `Unavailable: ${chatHealth.error.message}` : "Authenticated chat REST API reachable"}</p><p className="text-sm">Support uses five-second authenticated polling. Socket transport and typing presence are not verified by this check.</p></CardContent></Card>
      {/* Infrastructure Health Summary */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Backend API Service</span>
              <Server className="h-4 w-4 text-[var(--text-heading)]" />
            </CardDescription>
            <CardTitle className="flex items-center gap-2 font-display text-2xl">
              <StatusBadge status={diag.backend.status} />
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs text-[var(--text-muted)]">
            <div>
              Environment: <strong className="text-[var(--text-primary)]">{diag.backend.environment}</strong>
            </div>
            <div>
              Version: <strong className="text-[var(--text-primary)]">{diag.backend.appVersion}</strong> • Uptime:{" "}
              {formatUptime(diag.backend.uptimeSeconds)}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Primary Database</span>
              <Database className="h-4 w-4 text-[var(--brand-gold)]" />
            </CardDescription>
            <CardTitle className="flex items-center gap-2 font-display text-2xl">
              <StatusBadge status={diag.database.status} />
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs text-[var(--text-muted)]">
            <div>
              Query Latency: <strong className="text-[var(--text-primary)]">{diag.database.latencyMs} ms</strong>
            </div>
            <div>Database connection pool healthy</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Security Guardrails</span>
              <ShieldCheck className="h-4 w-4 text-[#1f6e43] dark:text-[#4ade80]" />
            </CardDescription>
            <CardTitle className="font-display text-xl">Credentials Protected</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-[var(--text-muted)]">
            API secrets and provider credentials remain isolated on the server and are never exposed in responses.
          </CardContent>
        </Card>
      </div>

      {/* Third-party Integrations Matrix — Current Live Status Separate from Historical Error Logs */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Current Integration Health</CardTitle>
          <CardDescription>
            Live configuration and readiness across SMS Verification, Payments, Video Streaming, Push Notifications, and Live Video Classes. Historical errors are tracked separately below.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {diag.integrations.map((item) => (
              <div
                key={item.key}
                className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/35 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[var(--text-heading)]">{item.name}</div>
                    <div className="mt-1 text-xs text-[var(--text-muted)]">{item.summary}</div>
                  </div>
                  <StatusBadge status={item.status} />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-[var(--text-muted)]">
                  <span className="flex items-center gap-1.5">
                    {item.configured ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#1f6e43] dark:text-[#4ade80]" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 text-[#9a6700] dark:text-[#facc15]" />
                    )}
                    {item.configured ? "Configured" : "Not configured in active environment"}
                  </span>
                  {item.verificationState && <span>Status: {item.verificationState}</span>}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="overview">
            <Stethoscope className="h-3.5 w-3.5" />
            Troubleshooters
          </TabsTrigger>
          <TabsTrigger value="repairs">
            <Wrench className="h-3.5 w-3.5" />
            Authorized Repair Actions ({actionsQuery.data?.actions.length ?? 0})
          </TabsTrigger>
          <TabsTrigger value="errors">
            <Activity className="h-3.5 w-3.5" />
            Incidents &amp; Error Audit ({(diag.errorSummary?.totalOpenIncidents ?? diag.activeIncidents?.length ?? diag.recentApiErrors.length) + (diag.errorSummary?.failedBackgroundCount ?? diag.failedBackgroundOperations.length)})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {/* User Account Troubleshooter */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">User Session &amp; Verification Troubleshooter</CardTitle>
                <CardDescription>
                  Diagnose sign-in issues, verification limits, and active single-device sessions for any user.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                    <Input
                      value={userQuery}
                      onChange={(e) => setUserQuery(e.target.value)}
                      placeholder="User ID, name, or masked phone..."
                      className="pl-9"
                    />
                  </div>
                  <Button
                    variant="primary"
                    loading={diagBusy}
                    disabled={!userQuery.trim()}
                    onClick={() =>
                      runModuleDiagnostic(`User Diagnostic: ${userQuery}`, () =>
                        adminApi.diagnoseUser(userQuery.trim()),
                      )
                    }
                  >
                    Inspect
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Module Checkers */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Service Verification Checks</CardTitle>
                <CardDescription>
                  Run read-only readiness checks on Courses, Consultations, Video Streaming, and Live Video Classes.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  loading={diagBusy}
                  onClick={() => runModuleDiagnostic("Courses & Enrollments", () => adminApi.diagnoseCourses())}
                >
                  Courses Integrity
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  loading={diagBusy}
                  onClick={() => runModuleDiagnostic("Bookings & Slots", () => adminApi.diagnoseBookings())}
                >
                  Bookings Integrity
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  loading={diagBusy}
                  onClick={() => runModuleDiagnostic("Video Streaming Service", () => adminApi.diagnoseMux())}
                >
                  Video Streaming Health
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  loading={diagBusy}
                  onClick={() => runModuleDiagnostic("Live Video Classes (Zoom)", () => adminApi.diagnoseZoom())}
                >
                  Zoom Config
                </Button>
              </CardContent>
            </Card>
          </div>

          {diagnosticResult && (
            <Card className="border-[var(--border-gold)]">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">{diagnosticResult.title}</CardTitle>
                <Button size="sm" variant="ghost" onClick={() => setDiagnosticResult(null)}>
                  Clear
                </Button>
              </CardHeader>
              <CardContent>
                <details className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/35 p-3">
                  <summary className="cursor-pointer text-xs font-semibold text-[var(--text-heading)]">
                    Developer Diagnostics Payload (Read-Only)
                  </summary>
                  <pre className="mt-3 max-h-96 overflow-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs">
                    {JSON.stringify(diagnosticResult.data, null, 2)}
                  </pre>
                </details>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="repairs" className="space-y-4">
          {actionsQuery.isPending ? (
            <PageSkeleton />
          ) : actionsQuery.isError ? (
            <ErrorState message={actionsQuery.error.message} onRetry={() => actionsQuery.refetch()} />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {actionsQuery.data.actions.map((act) => (
                <Card key={act.key}>
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base">{act.title}</CardTitle>
                      {act.rollbackSupported && <StatusBadge status="ACTIVE" />}
                    </div>
                    <CardDescription>{act.explanation}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {act.requiresTargetId && (
                      <div>
                        <Label>{act.targetLabel || "Target ID"}</Label>
                        <Input
                          value={repairTargets[act.key] ?? ""}
                          onChange={(e) =>
                            setRepairTargets((prev) => ({ ...prev, [act.key]: e.target.value }))
                          }
                          placeholder={`Enter ${act.targetLabel || "record UUID"}...`}
                        />
                      </div>
                    )}
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant={act.requiresIncidentSelection ? "outline" : "gold"}
                        loading={repairBusy}
                        onClick={() => handlePreviewRepair(act)}
                      >
                        <Play className="h-3.5 w-3.5" />
                        {act.requiresIncidentSelection ? "Select Incidents in Audit Tab" : "Preview & Run"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Recent Repair Operations History with Rollback */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent Repair Operations</CardTitle>
              <CardDescription>Audited recovery actions with idempotency and rollback controls.</CardDescription>
            </CardHeader>
            <CardContent>
              {diag.recentRepairOperations.length === 0 ? (
                <EmptyState
                  title="No repair operations executed yet"
                  message="Executed recovery operations and rollback history appear here."
                />
              ) : (
                <TableWrapper>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Action</TableHead>
                        <TableHead>Target</TableHead>
                        <TableHead>Executed By</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Timestamp</TableHead>
                        <TableHead className="text-right">Rollback</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {diag.recentRepairOperations.map((op) => (
                        <TableRow key={op.id}>
                          <TableCell className="font-mono text-xs font-medium">{op.actionKey}</TableCell>
                          <TableCell className="text-xs">
                            {op.targetType ? `${op.targetType}: ${op.targetId?.slice(0, 10) ?? "—"}` : "Global"}
                          </TableCell>
                          <TableCell className="text-xs">{op.actorName}</TableCell>
                          <TableCell>
                            <StatusBadge status={op.rolledBackAt ? "REVOKED" : op.status} />
                          </TableCell>
                          <TableCell className="text-xs whitespace-nowrap">
                            {formatIstDateTime(op.createdAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            {op.canRollback && !op.rolledBackAt ? (
                              <Button
                                size="sm"
                                variant="outline"
                                loading={repairBusy}
                                onClick={() => handleRollbackOperation(op.id, op.actionKey)}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Rollback
                              </Button>
                            ) : (
                              <span className="text-xs text-[var(--text-muted)]">
                                {op.rolledBackAt ? "Rolled Back" : "—"}
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableWrapper>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="errors" className="space-y-4">
          {diag.errorSummary && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-xs text-[var(--text-muted)]">Recent Errors (24h Total)</div>
                  <div className="mt-1 font-display text-2xl font-bold text-[var(--text-heading)]">
                    {diag.errorSummary.recentErrorsCount ?? diag.errorSummary.activeRecentCount}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Open in 24h: {diag.errorSummary.activeRecentCount}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-xs text-[var(--text-muted)]">Confirmed Ongoing Failures</div>
                  <div className="mt-1 font-display text-2xl font-bold text-[#b3261e] dark:text-[#fca5a5]">
                    {diag.errorSummary.confirmedOngoingCount ?? diag.errorSummary.totalOpenIncidents}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Older &gt;24h open: {diag.errorSummary.unresolvedHistoricalCount}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-xs text-[var(--text-muted)]">Resolved Historical</div>
                  <div className="mt-1 font-display text-2xl font-bold text-[#1f6e43] dark:text-[#4ade80]">
                    {diag.errorSummary.resolvedHistoricalCount}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Verified: {diag.errorSummary.verifiedRecoveryCount ?? 0} · Ack: {diag.errorSummary.manualAcknowledgmentCount ?? 0}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <div className="text-xs text-[var(--text-muted)]">Failed Background Jobs</div>
                  <div className="mt-1 font-display text-2xl font-bold text-[var(--text-heading)]">
                    {diag.errorSummary.failedBackgroundCount}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Exact database count
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Active & Unresolved Incidents — never hidden */}
          <Card className={(diag.activeIncidents?.length ?? 0) > 0 ? "border-[#b3261e]/35" : undefined}>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Active &amp; Unresolved Incidents</CardTitle>
                <CardDescription>
                  Select specific incidents to record manual acknowledgment or verified technical recovery. Unselected open failures always stay active.
                  {diag.errorSummary?.displayLimits?.activeTruncated
                    ? ` Showing latest ${diag.activeIncidents?.length ?? 40} of ${diag.errorSummary.totalOpenIncidents} open incidents.`
                    : ""}
                </CardDescription>
              </div>
              {(diag.activeIncidents ?? []).length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={selectedIncidentIds.length === 0}
                    onClick={() => setSelectedIncidentIds([])}
                  >
                    Clear Selection
                  </Button>
                  <Button
                    size="sm"
                    variant="gold"
                    loading={repairBusy}
                    disabled={selectedIncidentIds.length === 0}
                    onClick={() => void openResolveSelectedDialog()}
                  >
                    Resolve Selected ({selectedIncidentIds.length})
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent>
              {(diag.activeIncidents ?? diag.recentApiErrors.filter((e) => e.status !== "RESOLVED")).length === 0 ? (
                <EmptyState
                  title="No active unresolved incidents"
                  message="All recent API handlers and background workflows show zero open failures."
                />
              ) : (
                <TableWrapper>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">Select</TableHead>
                        <TableHead>Classification</TableHead>
                        <TableHead>Operation</TableHead>
                        <TableHead>Sanitized Message</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Request ID</TableHead>
                        <TableHead>Occurred At</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(diag.activeIncidents ?? diag.recentApiErrors.filter((e) => e.status !== "RESOLVED")).map((err) => {
                        const checked = selectedIncidentIds.includes(err.id);
                        return (
                          <TableRow key={err.id}>
                            <TableCell>
                              <input
                                type="checkbox"
                                aria-label={`Select incident ${err.requestId || err.id}`}
                                checked={checked}
                                onChange={() => toggleIncidentSelection(err.id)}
                                className="h-4 w-4 cursor-pointer accent-[#42144f]"
                              />
                            </TableCell>
                            <TableCell className="text-xs">
                              <StatusBadge status={err.lifecycle || "ACTIVE_INCIDENT"} />
                            </TableCell>
                            <TableCell className="text-xs">
                              <div className="font-semibold">{err.operationName}</div>
                              <div className="text-[var(--text-muted)]">{err.category}</div>
                            </TableCell>
                            <TableCell className="max-w-md text-xs">{err.sanitizedMessage}</TableCell>
                            <TableCell>
                              <StatusBadge status={err.status} />
                            </TableCell>
                            <TableCell className="font-mono text-[11px]">{err.requestId || "—"}</TableCell>
                            <TableCell className="whitespace-nowrap text-xs">
                              {formatIstDateTime(err.createdAt)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableWrapper>
              )}
            </CardContent>
          </Card>

          {/* Historical Audit Error Log */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Historical Error Audit Log</CardTitle>
              <CardDescription>
                Complete immutable record of historical errors and resolution details. Sensitive credentials and tokens are stripped before storage.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {(diag.historicalErrors ?? diag.recentApiErrors).length === 0 ? (
                <EmptyState
                  title="No historical error records"
                  message="No backend error logs have been recorded yet."
                />
              ) : (
                <TableWrapper>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Category &amp; Operation</TableHead>
                        <TableHead>Sanitized Message &amp; Resolution</TableHead>
                        <TableHead>Lifecycle / Status</TableHead>
                        <TableHead>Request ID</TableHead>
                        <TableHead>Occurred At</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(diag.historicalErrors ?? diag.recentApiErrors).map((err) => (
                        <TableRow key={err.id}>
                          <TableCell className="text-xs">
                            <div className="font-semibold">{err.operationName}</div>
                            <div className="text-[var(--text-muted)]">{err.category}</div>
                          </TableCell>
                          <TableCell className="max-w-md text-xs">
                            <div>{err.sanitizedMessage}</div>
                            {err.resolutionReason && (
                              <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                                Reason: {err.resolutionReason}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              <StatusBadge status={err.status} />
                              {err.lifecycle && <StatusBadge status={err.lifecycle} />}
                              {err.resolutionType && <StatusBadge status={err.resolutionType} />}
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-[11px]">{err.requestId || "—"}</TableCell>
                          <TableCell className="whitespace-nowrap text-xs">
                            <div>{formatIstDateTime(err.createdAt)}</div>
                            {err.resolvedAt && (
                              <div className="text-[11px] text-[var(--text-muted)]">
                                Resolved: {formatIstDateTime(err.resolvedAt)}
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableWrapper>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Background Operations Queue</CardTitle>
            </CardHeader>
            <CardContent>
              {diag.failedBackgroundOperations.length === 0 ? (
                <EmptyState
                  title="No failed background operations"
                  message="Webhook processors and background repair workers show zero unresolved failures."
                />
              ) : (
                <div className="space-y-2">
                  {diag.failedBackgroundOperations.map((op) => (
                    <div
                      key={op.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] p-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[var(--text-heading)]">{op.operationName}</div>
                        <div className="text-[var(--text-muted)]">{op.sanitizedMessage}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span>Retries: {op.retryCount}</span>
                        <StatusBadge status={op.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Resolve Selected Incidents Dialog */}
      <Dialog open={resolveModalOpen} onOpenChange={setResolveModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Resolve Selected Error Incidents</DialogTitle>
            <DialogDescription>
              Only explicitly selected incidents will be updated atomically with an audit log entry.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            {resolvePreview && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3.5 text-xs space-y-1">
                <div>
                  Selected open incidents: <strong>{resolvePreview.affectedCount}</strong> · Unselected active failures remaining untouched:{" "}
                  <strong>{resolvePreview.remainingOpenCount}</strong>
                </div>
                <p className="text-[var(--text-muted)]">{resolvePreview.description}</p>
              </div>
            )}
            <div>
              <Label htmlFor="resolve-classification">Resolution Classification</Label>
              <Select
                id="resolve-classification"
                value={resolveType}
                onChange={(e) =>
                  setResolveType(
                    e.target.value as "MANUAL_ACKNOWLEDGMENT" | "VERIFIED_TECHNICAL_RECOVERY",
                  )
                }
              >
                <option value="MANUAL_ACKNOWLEDGMENT">
                  Manual Acknowledgment (Reviewed / Historical Noise)
                </option>
                <option value="VERIFIED_TECHNICAL_RECOVERY">
                  Verified Technical Recovery (Root Cause Fixed &amp; Verified)
                </option>
              </Select>
            </div>
            <div>
              <Label htmlFor="resolve-reason">Audit Resolution Reason (minimum 5 characters)</Label>
              <Textarea
                id="resolve-reason"
                value={resolveReason}
                onChange={(e) => setResolveReason(e.target.value)}
                placeholder="Explain why these selected incidents are acknowledged or verified fixed..."
                maxLength={500}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResolveModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="gold"
              loading={repairBusy}
              disabled={resolveReason.trim().length < 5}
              onClick={() => void handleResolveSelectedIncidents()}
            >
              Confirm Incident Resolution
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Impact Preview Dialog */}
      <Dialog open={Boolean(previewModal)} onOpenChange={(open) => !open && setPreviewModal(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{previewModal?.action.title}</DialogTitle>
            <DialogDescription>Review estimated impact before committing changes.</DialogDescription>
          </DialogHeader>
          {previewModal && (
            <div className="space-y-3 text-sm">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-4">
                <div className="text-xs text-[var(--text-muted)]">Affected Records</div>
                <div className="font-display text-2xl font-bold text-[var(--text-heading)]">
                  {previewModal.affectedCount}
                </div>
                <p className="mt-1 text-xs text-[var(--text-primary)]">{previewModal.description}</p>
              </div>
              <pre className="max-h-48 overflow-auto rounded-xl border border-[var(--border-subtle)] p-3 text-[11px]">
                {JSON.stringify(previewModal.extra, null, 2)}
              </pre>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewModal(null)}>
              Cancel
            </Button>
            <Button variant="gold" loading={repairBusy} onClick={handleExecuteRepair}>
              Execute Authorized Repair
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
