"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  CreditCard,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Users,
  Video,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiRequest } from "@/lib/api/client";
import { adminApi } from "@/lib/api/endpoints";
import { formatCurrencyMinor, formatIstDateTime, formatUptime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/ui/state-views";
import { CelestialLotusWatermark } from "@/components/layout/brand-emblem";

export function DashboardClient() {
  const overviewQuery = useQuery({
    queryKey: ["admin", "dashboard"],
    queryFn: ({ signal }) => adminApi.getDashboard(signal),
  });

  const paymentsQuery = useQuery({
    queryKey: ["admin", "payments", "summary-check"],
    queryFn: ({ signal }) => adminApi.listPayments({ page: 1, pageSize: 5 }, signal),
  });

  const supportQuery = useQuery({ queryKey: ["admin", "support-summary"], queryFn: ({ signal }) => apiRequest<{ totalUnreadConversations: number }>("/api/admin/chat/conversations?page=1&pageSize=1", { signal }), refetchInterval: 15000 });
  const campaignsQuery = useQuery({ queryKey: ["admin", "notifications", "overview"], queryFn: ({ signal }) => adminApi.getNotificationsOverview(signal) });

  if (overviewQuery.isLoading) return <PageSkeleton />;

  if (overviewQuery.isError || !overviewQuery.data) {
    return (
      <ErrorState
        message={
          overviewQuery.error instanceof Error
            ? overviewQuery.error.message
            : "Could not load Super Admin dashboard metrics."
        }
        onRetry={() => void overviewQuery.refetch()}
      />
    );
  }

  const data = overviewQuery.data;
  const { metrics, health, recentActivity } = data;
  const livePaymentsEnabled = paymentsQuery.data?.livePaymentsEnabled ?? false;

  const platformBarData = [
    { name: "Active Users", value: metrics.users.active },
    { name: "Published Courses", value: metrics.courses.published },
    { name: "Enrollments", value: metrics.courses.activeEnrollments },
    { name: "Upcoming Bookings", value: metrics.bookings.upcoming },
    { name: "Upcoming Live", value: metrics.liveSessions.upcoming },
  ];

  const paymentBarData = [
    { name: "Captured", count: metrics.transactions.capturedOrders },
    { name: "Failed", count: metrics.transactions.failedOrders },
    { name: "Reconcile", count: metrics.transactions.reconciliationRequiredOrders },
    {
      name: "Other/Pending",
      count: Math.max(
        0,
        metrics.transactions.totalOrders -
          metrics.transactions.capturedOrders -
          metrics.transactions.failedOrders -
          metrics.transactions.reconciliationRequiredOrders,
      ),
    },
  ];

  const kpis = [
    {
      label: "Registered Users",
      value: metrics.users.total.toLocaleString("en-IN"),
      sub: `Active: ${metrics.users.active} · Suspended: ${metrics.users.suspended}`,
      icon: Users,
      href: "/users",
    },
    {
      label: "Courses & Enrollments",
      value: metrics.courses.total.toLocaleString("en-IN"),
      sub: `Published: ${metrics.courses.published} · Active Enrollments: ${metrics.courses.activeEnrollments}`,
      icon: BookOpen,
      href: "/courses",
    },
    {
      label: "Upcoming Schedule",
      value: `${metrics.bookings.upcoming + metrics.liveSessions.upcoming}`,
      sub: `Bookings: ${metrics.bookings.upcoming} · Live Classes: ${metrics.liveSessions.upcoming}`,
      icon: CalendarClock,
      href: "/bookings",
    },
    {
      label: "Verified Revenue",
      value:
        metrics.transactions.capturedOrders > 0
          ? formatCurrencyMinor(metrics.transactions.capturedVolumeMinor, metrics.transactions.currency)
          : livePaymentsEnabled
            ? "₹0"
            : "Payments Off",
      sub: `${metrics.transactions.capturedOrders} captured of ${metrics.transactions.totalOrders} orders`,
      icon: CreditCard,
      href: "/payments",
    },
  ];

  const quickActions = [
    { href: "/courses", label: "Create Course / Mux Upload", icon: BookOpen },
    { href: "/live-classes", label: "Schedule Zoom Class", icon: Video },
    { href: "/users", label: "Review Users & Roles", icon: Users },
    { href: "/homepage", label: "Manage Homepage", icon: Sliders },
    { href: "/support-chat", label: "Open Support Inbox", icon: Users },
    { href: "/customization", label: "Edit App Remote Config", icon: Sliders },
    { href: "/system-health", label: "Run Diagnostics", icon: Activity },
    { href: "/audit-logs", label: "Inspect Audit Trail", icon: ShieldCheck },
  ];

  return (
    <div className="min-w-0 space-y-6">
      {/* Branded Sanctuary Command Header */}
      <section className="relative overflow-hidden rounded-2xl border border-[#d8a83e]/35 brand-hero-gradient p-6 text-[#fff9ed] shadow-lg sm:p-7">
        <CelestialLotusWatermark className="absolute -right-12 -bottom-12 h-64 w-64 text-[#d8a83e]/12" />
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#d8a83e]/35 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wider uppercase text-[#f6e7ba]">
              <Sparkles className="h-3.5 w-3.5 text-[#d8a83e]" aria-hidden="true" />
              Coach Dr. Venktesh — Command Center
            </div>
            <h1 className="mt-2.5 font-display text-2xl font-semibold sm:text-3xl">
              Platform Operations &amp; Spiritual Sanctuary Overview
            </h1>
            <p className="mt-1 text-xs text-[#e2d4ea] sm:text-sm">
              Environment: <strong className="text-[#f6e7ba]">{health.backend.environment}</strong> ·
              API v{health.backend.appVersion} · Uptime {formatUptime(health.backend.uptimeSeconds)} ·
              Synced {formatIstDateTime(data.generatedAt)}
            </p>
          </div>
          <Button
            type="button"
            variant="gold"
            onClick={() => {
              void overviewQuery.refetch();
              void paymentsQuery.refetch();
              void supportQuery.refetch();
              void campaignsQuery.refetch();
            }}
            loading={overviewQuery.isFetching}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh Live Metrics
          </Button>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2" aria-label="Support and notification metrics">
        <Card><CardHeader><CardTitle>Unread support conversations</CardTitle></CardHeader><CardContent><p className="text-2xl font-semibold">{supportQuery.data?.totalUnreadConversations ?? (supportQuery.isError ? "Unavailable" : "Loading…")}</p>{supportQuery.isError && <p role="alert" className="text-sm">{supportQuery.error.message}</p>}<Link href="/support-chat" className="underline">Open support inbox</Link></CardContent></Card>
        <Card><CardHeader><CardTitle>Notification campaigns</CardTitle></CardHeader><CardContent>{campaignsQuery.data?.campaignStats ? <dl className="grid grid-cols-2 gap-2">{Object.entries(campaignsQuery.data.campaignStats).map(([name, count]) => <div key={name}><dt className="capitalize text-sm">{name.replace(/([A-Z])/g, " $1")}</dt><dd className="font-semibold">{count}</dd></div>)}</dl> : <p>{campaignsQuery.isError ? campaignsQuery.error.message : campaignsQuery.isPending ? "Loading…" : "Campaign statistics unavailable"}</p>}<Link href="/notifications" className="underline">Manage campaigns</Link></CardContent></Card>
      </section>
      {/* Primary KPI Grid */}
      <section aria-label="Platform key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link key={kpi.label} href={kpi.href} className="group block">
              <Card className="h-full border-[var(--border-gold)] transition-all group-hover:-translate-y-0.5 group-hover:shadow-md">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {kpi.label}
                    </span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand-lavender)] text-[var(--text-heading)]">
                      <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                    </div>
                  </div>
                  <div className="mt-3 flex items-baseline justify-between">
                    <p className="font-display text-2xl font-bold text-[var(--text-heading)] sm:text-3xl">
                      {kpi.value}
                    </p>
                    <ArrowUpRight className="h-4 w-4 text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100" />
                  </div>
                  <p className="mt-1.5 text-xs text-[var(--text-muted)]">{kpi.sub}</p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </section>

      {/* Real Backend Charts + Quick Actions */}
      <div className="grid min-w-0 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Live Platform Totals</CardTitle>
            <CardDescription>
              Direct counts from PostgreSQL — zero simulated or placeholder metrics.
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={platformBarData} margin={{ top: 8, right: 16, left: -12, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(120, 80, 140, 0.16)" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: "currentColor" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "currentColor" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#d8a83e",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-primary)",
                  }}
                />
                <Bar dataKey="value" fill="#42144f" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Quick Administrative Actions</CardTitle>
            <CardDescription>Jump straight into core operational workflows.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2.5">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <Link
                  key={act.href}
                  href={act.href}
                  className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[#d8a83e] hover:bg-[var(--bg-muted)]"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 text-[#42144f] dark:text-[#d8a83e]" aria-hidden="true" />
                    {act.label}
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Payment Breakdown + System & Integration Health */}
      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle>Payment Order Status Breakdown</CardTitle>
              <CardDescription>
                {livePaymentsEnabled
                  ? "Razorpay sandbox test mode active."
                  : "Razorpay production payments are currently disabled."}
              </CardDescription>
            </div>
            <StatusBadge status={livePaymentsEnabled ? "Healthy" : "Not Configured"} />
          </CardHeader>
          <CardContent className="h-64">
            {metrics.transactions.totalOrders === 0 ? (
              <EmptyState
                title="No payment orders recorded yet"
                message="Verified order totals will appear here once payment orders are created. Live production payments remain disabled."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={paymentBarData} margin={{ top: 8, right: 16, left: -12, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(120, 80, 140, 0.16)" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: "currentColor" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "currentColor" }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "12px",
                      borderColor: "#d8a83e",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <Bar dataKey="count" fill="#d8a83e" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>System &amp; Integration Health</CardTitle>
              <CardDescription>
                Live backend, database latency, and external service configuration status.
              </CardDescription>
            </div>
            <Link
              href="/system-health"
              className="text-xs font-semibold text-[#42144f] hover:underline dark:text-[#f6e7ba]"
            >
              Diagnostics →
            </Link>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)]">
            <div className="flex items-center justify-between py-2.5">
              <div>
                <p className="text-sm font-semibold">NestJS Backend API</p>
                <p className="text-xs text-[var(--text-muted)]">
                  v{health.backend.appVersion} · {health.backend.environment}
                </p>
              </div>
              <StatusBadge status={health.backend.status} />
            </div>
            <div className="flex items-center justify-between py-2.5">
              <div>
                <p className="text-sm font-semibold">PostgreSQL Database</p>
                <p className="text-xs text-[var(--text-muted)]">
                  Query latency: {health.database.latencyMs} ms
                </p>
              </div>
              <StatusBadge status={health.database.status} />
            </div>
            {health.integrations.items.map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{item.name}</p>
                  <p className="truncate text-xs text-[var(--text-muted)]">{item.summary}</p>
                </div>
                <StatusBadge status={item.status} />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Recent Administrative Activity */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle>Recent Administrative Activity</CardTitle>
            <CardDescription>Latest immutable audit events across the portal.</CardDescription>
          </div>
          <Link
            href="/audit-logs"
            className="text-xs font-semibold text-[#42144f] hover:underline dark:text-[#f6e7ba]"
          >
            View All Logs →
          </Link>
        </CardHeader>
        <CardContent>
          {recentActivity.length === 0 ? (
            <EmptyState
              title="No administrative actions recorded yet"
              message="Sensitive administrative operations and configuration updates appear here."
            />
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {recentActivity.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-heading)]">
                      {item.actionType.replaceAll("_", " ")} ·{" "}
                      <span className="font-normal text-[var(--text-muted)]">
                        {item.targetResource}
                      </span>
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {item.actorName} ({item.actorRole || "SYSTEM"}) · {formatIstDateTime(item.createdAt)} ·
                      Req {item.requestId.slice(0, 8)}
                    </p>
                  </div>
                  <StatusBadge status={item.result} />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
