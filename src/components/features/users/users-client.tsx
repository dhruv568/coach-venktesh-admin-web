"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  KeyRound,
  Search,
  Shield,
  ShieldAlert,
  UserCheck,
  UserMinus,
  Users as UsersIcon,
} from "lucide-react";
import { adminApi } from "@/lib/api/endpoints";
import type { AdminUserListItem, UserRole, UserStatus } from "@/lib/api/types";
import { formatCurrencyMinor, formatIstDate, formatIstDateTime } from "@/lib/utils";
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
import { Input, Label, Select } from "@/components/ui/input";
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

export function UsersClient() {
  const { toast, confirm } = useAdminUi();
  const queryClient = useQueryClient();

  const [tab, setTab] = React.useState("directory");
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [failuresPage, setFailuresPage] = React.useState(1);

  const [selectedUserId, setSelectedUserId] = React.useState<string | null>(null);
  const [reasonDraft, setReasonDraft] = React.useState("");
  const [roleOverride, setRoleOverride] = React.useState<{ userId: string; role: UserRole } | null>(null);
  const [actionBusy, setActionBusy] = React.useState(false);

  React.useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [searchInput]);

  const usersQuery = useQuery({
    queryKey: ["admin", "users", { page, search: debouncedSearch, role: roleFilter, status: statusFilter }],
    queryFn: ({ signal }) =>
      adminApi.listUsers(
        {
          page,
          pageSize: 20,
          search: debouncedSearch || undefined,
          role: roleFilter || undefined,
          status: statusFilter || undefined,
        },
        signal,
      ),
  });

  const userDetailQuery = useQuery({
    queryKey: ["admin", "users", "detail", selectedUserId],
    queryFn: ({ signal }) => adminApi.getUserDetail(selectedUserId!, signal),
    enabled: Boolean(selectedUserId),
  });

  const roleDraft: UserRole =
    userDetailQuery.data && roleOverride?.userId === userDetailQuery.data.id
      ? roleOverride.role
      : (userDetailQuery.data?.role ?? "USER");

  const permissionsQuery = useQuery({
    queryKey: ["admin", "roles", "permissions"],
    queryFn: ({ signal }) => adminApi.getRolePermissionsMatrix(signal),
    enabled: tab === "roles",
  });

  const failuresQuery = useQuery({
    queryKey: ["admin", "users", "auth-failures", failuresPage],
    queryFn: ({ signal }) => adminApi.listAuthFailures({ page: failuresPage, pageSize: 20 }, signal),
    enabled: tab === "failures",
  });

  const refreshUsers = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    if (selectedUserId) {
      await queryClient.invalidateQueries({ queryKey: ["admin", "users", "detail", selectedUserId] });
    }
  };

  const handleToggleStatus = async (userId: string, currentStatus: UserStatus) => {
    const nextStatus: UserStatus = currentStatus === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    const ok = await confirm({
      title: nextStatus === "ACTIVE" ? "Reactivate Account?" : "Suspend Account?",
      description:
        nextStatus === "ACTIVE"
          ? "Restores sign-in and platform access for this user. This action is recorded in the audit log."
          : "Suspending immediately revokes active sessions and blocks future OTP sign-ins. Last active Super Admin protection applies.",
      confirmLabel: nextStatus === "ACTIVE" ? "Reactivate Account" : "Suspend Account",
      destructive: nextStatus !== "ACTIVE",
    });
    if (!ok) return;

    setActionBusy(true);
    try {
      const res = await adminApi.updateUserStatus(userId, nextStatus, reasonDraft.trim() || undefined);
      toast(
        `Account ${res.status.toLowerCase()}. Revoked ${res.revokedSessionCount} active session(s).`,
        "success",
      );
      await refreshUsers();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not update user status.", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const handleRevokeSessions = async (userId: string) => {
    const ok = await confirm({
      title: "Revoke All Active Sessions?",
      description:
        "Immediately terminates all active mobile and web sessions for this account. The user must re-verify via OTP.",
      confirmLabel: "Revoke Sessions",
      destructive: true,
    });
    if (!ok) return;

    setActionBusy(true);
    try {
      const res = await adminApi.revokeUserSessions(userId);
      toast(`Revoked ${res.revokedCount} active session(s).`, "success");
      await refreshUsers();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not revoke sessions.", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const handleChangeRole = async (userId: string, currentRole: UserRole) => {
    if (roleDraft === currentRole) return;
    const ok = await confirm({
      title: `Change Role from ${currentRole} to ${roleDraft}?`,
      description:
        "Updates administrative authorization immediately. The backend prevents demoting the last active SUPER_ADMIN account.",
      confirmLabel: `Assign ${roleDraft}`,
      destructive: roleDraft === "SUPER_ADMIN" || currentRole === "SUPER_ADMIN",
    });
    if (!ok) return;

    setActionBusy(true);
    try {
      await adminApi.updateUserRole(userId, roleDraft, reasonDraft.trim() || undefined);
      toast(`Role updated to ${roleDraft}.`, "success");
      await refreshUsers();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not update user role.", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const totalPages = usersQuery.data ? Math.max(1, Math.ceil(usersQuery.data.total / 20)) : 1;
  const failuresTotalPages = failuresQuery.data
    ? Math.max(1, Math.ceil(failuresQuery.data.total / 20))
    : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-heading)] sm:text-3xl">
            User Management &amp; Access Governance
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Search registered members, inspect enrollments and sessions, manage roles, and review OTP
            failure telemetry with masked PII protection.
          </p>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="directory">
            <UsersIcon className="h-3.5 w-3.5" />
            Users Directory
          </TabsTrigger>
          <TabsTrigger value="roles">
            <Shield className="h-3.5 w-3.5" />
            Roles &amp; Permissions Matrix
          </TabsTrigger>
          <TabsTrigger value="failures">
            <ShieldAlert className="h-3.5 w-3.5" />
            Auth Failures Log
          </TabsTrigger>
        </TabsList>

        <TabsContent value="directory" className="space-y-4">
          <Card>
            <CardContent className="grid gap-3 p-4 sm:grid-cols-4">
              <div className="relative sm:col-span-2">
                <Search className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[var(--text-muted)]" />
                <Input
                  aria-label="Search users"
                  placeholder="Search by name, email, or phone..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Select
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Roles</option>
                <option value="USER">USER</option>
                <option value="ADMIN">ADMIN</option>
                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
              </Select>
              <Select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Statuses</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="SUSPENDED">SUSPENDED</option>
                <option value="DEACTIVATED">DEACTIVATED</option>
              </Select>
            </CardContent>
          </Card>

          {usersQuery.isLoading ? (
            <PageSkeleton />
          ) : usersQuery.isError ? (
            <ErrorState
              message={
                usersQuery.error instanceof Error ? usersQuery.error.message : "Could not load users."
              }
              onRetry={() => void usersQuery.refetch()}
            />
          ) : !usersQuery.data?.items.length ? (
            <EmptyState
              title="No matching users found"
              message="Try clearing your search filter or selecting a different role/status."
            />
          ) : (
            <>
              <TableWrapper>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Member</TableHead>
                      <TableHead>Phone / Email (Masked)</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Enrollments</TableHead>
                      <TableHead>Active Sessions</TableHead>
                      <TableHead>Joined</TableHead>
                      <TableHead className="text-right">Inspect</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {usersQuery.data.items.map((u: AdminUserListItem) => (
                      <TableRow key={u.id}>
                        <TableCell>
                          <p className="font-semibold text-[var(--text-heading)]">{u.name}</p>
                          <p className="font-mono text-[11px] text-[var(--text-muted)]">
                            {u.id.slice(0, 8)}…
                          </p>
                        </TableCell>
                        <TableCell>
                          <p className="font-mono text-xs">{u.phoneMasked}</p>
                          {u.emailMasked && (
                            <p className="text-xs text-[var(--text-muted)]">{u.emailMasked}</p>
                          )}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={u.role} />
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={u.status} />
                        </TableCell>
                        <TableCell className="text-xs">
                          {u.activeEnrollmentCount} courses · {u.bookingCount} bookings
                        </TableCell>
                        <TableCell>
                          <span className="font-semibold">{u.activeSessionCount}</span>
                        </TableCell>
                        <TableCell className="text-xs text-[var(--text-muted)]">
                          {formatIstDate(u.createdAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedUserId(u.id);
                              setReasonDraft("");
                              setRoleOverride(null);
                            }}
                          >
                            Manage
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableWrapper>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
                <span>
                  Showing page {page} of {totalPages} ({usersQuery.data.total} total accounts)
                </span>
                <div className="flex gap-2">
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
            </>
          )}
        </TabsContent>

        <TabsContent value="roles" className="space-y-4">
          {permissionsQuery.isLoading ? (
            <PageSkeleton />
          ) : permissionsQuery.isError ? (
            <ErrorState
              message="Could not load role permission matrix."
              onRetry={() => void permissionsQuery.refetch()}
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-3">
              {permissionsQuery.data?.roles.map((r) => (
                <Card key={r.role} className="border-[var(--border-gold)]">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <StatusBadge status={r.role} />
                      <span className="text-xs font-semibold text-[var(--text-muted)]">
                        {r.effectivePermissions.length} permissions
                      </span>
                    </div>
                    <CardDescription className="pt-2">{r.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {r.effectivePermissions.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">
                        No administrative API capabilities granted.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {r.effectivePermissions.map((perm) => (
                          <span
                            key={perm}
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/70 px-2 py-0.5 font-mono text-[11px]"
                          >
                            {perm}
                          </span>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="failures" className="space-y-4">
          {failuresQuery.isLoading ? (
            <PageSkeleton />
          ) : failuresQuery.isError ? (
            <ErrorState
              message="Could not load authentication failure logs."
              onRetry={() => void failuresQuery.refetch()}
            />
          ) : !failuresQuery.data?.items.length ? (
            <EmptyState
              title="No authentication failures recorded"
              message="Failed OTP attempts, rate limits, and suspended sign-in attempts appear here."
            />
          ) : (
            <>
              <TableWrapper>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Time (IST)</TableHead>
                      <TableHead>Phone (Masked)</TableHead>
                      <TableHead>Failure Reason</TableHead>
                      <TableHead>User ID</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {failuresQuery.data.items.map((f) => (
                      <TableRow key={f.id}>
                        <TableCell className="text-xs">{formatIstDateTime(f.createdAt)}</TableCell>
                        <TableCell className="font-mono text-xs">{f.phoneMasked}</TableCell>
                        <TableCell>
                          <StatusBadge status="FAILED" className="mr-2" />
                          <span className="font-mono text-xs">{f.reason}</span>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-[var(--text-muted)]">
                          {f.userId || "Unregistered"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableWrapper>
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>
                  Page {failuresPage} of {failuresTotalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={failuresPage <= 1}
                    onClick={() => setFailuresPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={failuresPage >= failuresTotalPages}
                    onClick={() => setFailuresPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </TabsContent>
      </Tabs>

      {/* User Detail & Governance Dialog */}
      <Dialog open={Boolean(selectedUserId)} onOpenChange={(open) => !open && setSelectedUserId(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {userDetailQuery.data?.profile?.name || "Member Profile & Governance"}
            </DialogTitle>
            <DialogDescription>
              Inspect enrollments, bookings, active sessions, OTP limits, and execute audited account
              actions.
            </DialogDescription>
          </DialogHeader>

          {userDetailQuery.isLoading ? (
            <PageSkeleton />
          ) : userDetailQuery.isError || !userDetailQuery.data ? (
            <ErrorState
              message="Could not load user profile."
              onRetry={() => void userDetailQuery.refetch()}
            />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                <div className="space-y-1 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold">{userDetailQuery.data.phoneMasked}</span>
                    <StatusBadge status={userDetailQuery.data.role} />
                    <StatusBadge status={userDetailQuery.data.status} />
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    Email: {userDetailQuery.data.profile?.emailMasked || "Not provided"} · Hourly OTP
                    requests: {userDetailQuery.data.otpCooldown.hourlyRequestCount}/
                    {userDetailQuery.data.otpCooldown.hourlyLimit} · Joined{" "}
                    {formatIstDateTime(userDetailQuery.data.createdAt)}
                  </p>
                </div>
              </div>

              {/* Administrative Controls */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Audited Account Actions</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label htmlFor="admin-reason">Audit Reason (optional)</Label>
                    <Input
                      id="admin-reason"
                      value={reasonDraft}
                      onChange={(e) => setReasonDraft(e.target.value)}
                      placeholder="Document reason for suspension, role change, or session revocation..."
                    />
                  </div>
                  <div className="flex flex-wrap items-end gap-3">
                    <Button
                      variant={userDetailQuery.data.status === "ACTIVE" ? "danger" : "gold"}
                      size="sm"
                      loading={actionBusy}
                      onClick={() =>
                        void handleToggleStatus(
                          userDetailQuery.data!.id,
                          userDetailQuery.data!.status,
                        )
                      }
                    >
                      {userDetailQuery.data.status === "ACTIVE" ? (
                        <>
                          <UserMinus className="h-3.5 w-3.5" /> Suspend Account
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5" /> Reactivate Account
                        </>
                      )}
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      loading={actionBusy}
                      onClick={() => void handleRevokeSessions(userDetailQuery.data!.id)}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Revoke All Sessions ({userDetailQuery.data.activeSessions.length})
                    </Button>

                    <div className="flex items-end gap-2 ml-auto">
                      <div>
                        <Label htmlFor="role-select">Assign Role</Label>
                        <Select
                          id="role-select"
                          value={roleDraft}
                          onChange={(e) =>
                            setRoleOverride({
                              userId: userDetailQuery.data!.id,
                              role: e.target.value as UserRole,
                            })
                          }
                          className="min-w-36"
                        >
                          <option value="USER">USER</option>
                          <option value="ADMIN">ADMIN</option>
                          <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                        </Select>
                      </div>
                      <Button
                        variant="primary"
                        size="sm"
                        loading={actionBusy}
                        disabled={roleDraft === userDetailQuery.data.role}
                        onClick={() =>
                          void handleChangeRole(
                            userDetailQuery.data!.id,
                            userDetailQuery.data!.role,
                          )
                        }
                      >
                        Update Role
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Active Sessions */}
              <div className="grid gap-4 sm:grid-cols-2">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">
                      Authorized Active Sessions ({userDetailQuery.data.activeSessions.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    {userDetailQuery.data.activeSessions.length === 0 ? (
                      <p className="text-[var(--text-muted)]">No active sessions.</p>
                    ) : (
                      userDetailQuery.data.activeSessions.map((s) => (
                        <div
                          key={s.id}
                          className="rounded-xl border border-[var(--border-subtle)] p-2.5"
                        >
                          <p className="font-mono font-semibold">{s.id.slice(0, 12)}…</p>
                          <p className="text-[var(--text-muted)]">
                            Created: {formatIstDateTime(s.createdAt)}
                          </p>
                          <p className="text-[var(--text-muted)]">
                            Expires: {formatIstDateTime(s.expiresAt)}
                          </p>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">
                      Recent Auth Failures ({userDetailQuery.data.authFailures.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    {userDetailQuery.data.authFailures.length === 0 ? (
                      <p className="text-[var(--text-muted)]">No recent failures.</p>
                    ) : (
                      userDetailQuery.data.authFailures.slice(0, 5).map((f) => (
                        <div
                          key={f.id}
                          className="rounded-xl border border-[var(--border-subtle)] p-2.5"
                        >
                          <p className="font-semibold text-[#b3261e] dark:text-[#fca5a5]">
                            {f.reason}
                          </p>
                          <p className="text-[var(--text-muted)]">
                            {formatIstDateTime(f.createdAt)}
                          </p>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Enrollments & Bookings */}
              <div className="grid gap-4 sm:grid-cols-2">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">
                      Course Enrollments ({userDetailQuery.data.enrollments.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    {userDetailQuery.data.enrollments.length === 0 ? (
                      <p className="text-[var(--text-muted)]">No course enrollments.</p>
                    ) : (
                      userDetailQuery.data.enrollments.map((e) => (
                        <div
                          key={e.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] p-2.5"
                        >
                          <div>
                            <p className="font-semibold">{e.course.title}</p>
                            <p className="text-[var(--text-muted)]">{e.accessSource}</p>
                          </div>
                          <StatusBadge status={e.enrollmentStatus} />
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">
                      Consultation Bookings ({userDetailQuery.data.bookings.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    {userDetailQuery.data.bookings.length === 0 ? (
                      <p className="text-[var(--text-muted)]">No consultation bookings.</p>
                    ) : (
                      userDetailQuery.data.bookings.map((b) => (
                        <div
                          key={b.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] p-2.5"
                        >
                          <div>
                            <p className="font-semibold">{b.service.title}</p>
                            <p className="text-[var(--text-muted)]">
                              {formatIstDateTime(b.startAt)} ·{" "}
                              {formatCurrencyMinor(b.priceMinorSnapshot, b.currency)}
                            </p>
                          </div>
                          <StatusBadge status={b.status} />
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedUserId(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
