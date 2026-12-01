"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Activity,
  CalendarClock,
  Edit3,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  Video,
  XCircle,
} from "lucide-react";
import { adminApi } from "@/lib/api/endpoints";
import type { AdminLiveSession } from "@/lib/api/types";
import { LiveSessionFormSchema } from "@/lib/validation/schemas";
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
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/ui/state-views";
import { Switch } from "@/components/ui/switch";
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

type LiveSessionFormValues = z.input<typeof LiveSessionFormSchema>;

const TIMEZONE_OPTIONS = [
  "Asia/Kolkata",
  "UTC",
  "Asia/Dubai",
  "Europe/London",
  "America/New_York",
  "Australia/Sydney",
];

function getTimeZoneOffsetMs(dateUtc: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = dtf.formatToParts(dateUtc);
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = Number(part.value);
    }
  }
  const hour = map.hour === 24 ? 0 : map.hour;
  const asUtc = Date.UTC(map.year, map.month - 1, map.day, hour, map.minute, map.second);
  return asUtc - dateUtc.getTime();
}

export function wallTimeToUtcIso(date: string, time: string, timeZone: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const approxUtc = new Date(Date.UTC(y, m - 1, d, hh, mm, 0));
  try {
    const offset1 = getTimeZoneOffsetMs(approxUtc, timeZone);
    const pass1 = new Date(approxUtc.getTime() - offset1);
    const offset2 = getTimeZoneOffsetMs(pass1, timeZone);
    const iso = new Date(approxUtc.getTime() - offset2).toISOString();
    const wall = utcIsoToWallTime(iso, timeZone);
    if (wall.date !== date || wall.time !== time) throw new Error('Invalid local time');
    return iso;
  } catch {
    throw new Error('This local time does not exist in the selected timezone. Choose another time.');
  }
}

export function utcIsoToWallTime(iso: string, timeZone: string): { date: string; time: string } {
  const dateObj = new Date(iso);
  if (Number.isNaN(dateObj.getTime())) {
    return { date: "", time: "19:00" };
  }
  try {
    const dtf = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const parts = dtf.formatToParts(dateObj);
    const map: Record<string, string> = {};
    for (const part of parts) {
      if (part.type !== "literal") map[part.type] = part.value;
    }
    const hour = map.hour === "24" ? "00" : map.hour;
    return {
      date: `${map.year}-${map.month}-${map.day}`,
      time: `${hour}:${map.minute}`,
    };
  } catch {
    return {
      date: dateObj.toISOString().slice(0, 10),
      time: dateObj.toISOString().slice(11, 16),
    };
  }
}

export function LiveClassesClient() {
  const { toast, confirm } = useAdminUi();
  const queryClient = useQueryClient();

  const [mainTab, setMainTab] = React.useState("sessions");
  const [filter, setFilter] = React.useState<"upcoming" | "completed" | "cancelled" | "all">("upcoming");
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [zoomMeetingType, setZoomMeetingType] = React.useState("scheduled");
  const [diagnosticsOpen, setDiagnosticsOpen] = React.useState(false);

  const [formOpen, setFormOpen] = React.useState(false);
  const saveInFlight = React.useRef(false);
  const createSlug = React.useRef('');
  const [editingSession, setEditingSession] = React.useState<AdminLiveSession | null>(null);
  const [selectedSessionId, setSelectedSessionId] = React.useState<string | null>(null);
  const [detailTab, setDetailTab] = React.useState("overview");

  const [actionBusy, setActionBusy] = React.useState(false);
  const [hostLaunchUrl, setHostLaunchUrl] = React.useState<string | null>(null);
  const [cancelDialogOpen, setCancelDialogOpen] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState("");

  // Participant configuration state
  const [participantSearch, setParticipantSearch] = React.useState("");
  const [debouncedParticipantSearch, setDebouncedParticipantSearch] = React.useState("");
  const [invitedUserIds, setInvitedUserIds] = React.useState<string[]>([]);
  const [invitedUsersCache, setInvitedUsersCache] = React.useState<
    Record<string, { id: string; name: string; phoneMasked: string }>
  >({});

  React.useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [searchInput]);

  React.useEffect(() => {
    const id = setTimeout(() => setDebouncedParticipantSearch(participantSearch.trim()), 300);
    return () => clearTimeout(id);
  }, [participantSearch]);

  const liveSessionsQuery = useQuery({
    queryKey: ["admin", "live-sessions", { page, filter, search: debouncedSearch }],
    queryFn: ({ signal }) =>
      adminApi.listLiveSessions(
        {
          page,
          pageSize: 15,
          filter,
          search: debouncedSearch || undefined,
        },
        signal,
      ),
  });

  const coursesQuery = useQuery({
    queryKey: ["admin", "courses", "live-selector"],
    queryFn: ({ signal }) => adminApi.listCourses({ page: 1, pageSize: 50 }, signal),
  });

  const detailQuery = useQuery({
    queryKey: ["admin", "live-sessions", "detail", selectedSessionId],
    queryFn: ({ signal }) => adminApi.getLiveSessionDetail(selectedSessionId!, signal),
    enabled: Boolean(selectedSessionId),
  });

  const zoomMeetingsQuery = useQuery({
    queryKey: ["admin", "zoom", "meetings", zoomMeetingType],
    queryFn: ({ signal }) => adminApi.listZoomMeetings({ type: zoomMeetingType, pageSize: 25 }, signal),
    enabled: mainTab === "zoom-meetings",
  });

  const zoomDiagnosticsQuery = useQuery({
    queryKey: ["admin", "troubleshooting", "zoom"],
    queryFn: ({ signal }) => adminApi.diagnoseZoom(signal),
    enabled: diagnosticsOpen,
  });

  const userLookupQuery = useQuery({
    queryKey: ["admin", "users", "invite-lookup", debouncedParticipantSearch],
    queryFn: ({ signal }) =>
      adminApi.listUsers(
        { page: 1, pageSize: 15, search: debouncedParticipantSearch || undefined, status: "ACTIVE" },
        signal,
      ),
    enabled: Boolean(selectedSessionId && detailTab === "participants"),
  });

  React.useEffect(() => {
    if (detailQuery.data) {
      const ids = detailQuery.data.eligibleParticipants.map((p) => p.userId);
      setInvitedUserIds(ids);
      setInvitedUsersCache((prev) => {
        const next = { ...prev };
        for (const p of detailQuery.data.eligibleParticipants) {
          next[p.userId] = { id: p.userId, name: p.name, phoneMasked: p.phoneMasked };
        }
        return next;
      });
    }
  }, [detailQuery.data]);

  const form = useForm<LiveSessionFormValues>({
    resolver: zodResolver(LiveSessionFormSchema),
    defaultValues: {
      title: "",
      description: "",
      thumbnailReference: "",
      instructorName: "Dr. Venktesh",
      coachSubtitle: "",
      joiningNote: "",
      date: "",
      time: "19:00",
      timezone: "Asia/Kolkata",
      durationMinutes: 60,
      capacity: 100,
      accessType: "FREE",
      courseId: "",
      priceInr: 0,
      published: true,
      autoCreateZoom: true,
    },
  });

  const watchedAccessType = form.watch("accessType");
  const watchedThumbnail = form.watch("thumbnailReference");

  const openCreateModal = () => {
    createSlug.current = `live-${crypto.randomUUID()}`;
    setEditingSession(null);
    form.reset({
      title: "",
      description: "",
      thumbnailReference: "",
      instructorName: "Dr. Venktesh",
      coachSubtitle: "",
      joiningNote: "",
      date: "",
      time: "19:00",
      timezone: "Asia/Kolkata",
      durationMinutes: 60,
      capacity: 100,
      accessType: "FREE",
      courseId: "",
      priceInr: 0,
      published: true,
      autoCreateZoom: true,
    });
    setFormOpen(true);
  };

  const openEditModal = (session: AdminLiveSession) => {
    setEditingSession(session);
    const tz = session.timezone || "Asia/Kolkata";
    const wall = utcIsoToWallTime(session.startAt, tz);
    form.reset({
      title: session.title,
      description: session.description,
      thumbnailReference: session.thumbnailReference ?? "",
      instructorName: session.instructorName,
      coachSubtitle: session.coachSubtitle ?? "",
      joiningNote: session.joiningNote ?? "",
      date: wall.date,
      time: wall.time,
      timezone: tz,
      durationMinutes: session.durationMinutes,
      capacity: session.capacity,
      accessType: session.accessType,
      courseId: session.courseId ?? "",
      priceInr: session.priceMinor / 100,
      published: session.publicationStatus === "PUBLISHED",
      autoCreateZoom: !session.hasZoomMeeting,
    });
    setFormOpen(true);
  };

  const invalidateLive = async (sessionId?: string | null) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "live-sessions"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] }),
      ...(sessionId
        ? [queryClient.invalidateQueries({ queryKey: ["admin", "live-sessions", "detail", sessionId] })]
        : []),
    ]);
  };

  const handleSaveSession = form.handleSubmit(async (raw) => {
    const parsed = LiveSessionFormSchema.parse(raw);
    let startAt: string;
    try {
      startAt = wallTimeToUtcIso(parsed.date, parsed.time, parsed.timezone);
    } catch (error) {
      form.setError('time', { message: error instanceof Error ? error.message : 'Invalid local time.' });
      return;
    }

    if (parsed.accessType === "ENROLLMENT_RESTRICTED" && !parsed.courseId) {
      form.setError("courseId", { message: "Select a required course for restricted access." });
      return;
    }

    const payload: Record<string, unknown> = {
      title: parsed.title,
      description: parsed.description,
      thumbnailReference: parsed.thumbnailReference || null,
      instructorName: parsed.instructorName,
      coachSubtitle: parsed.coachSubtitle || null,
      joiningNote: parsed.joiningNote || null,
      startAt,
      timezone: parsed.timezone,
      durationMinutes: parsed.durationMinutes,
      capacity: parsed.capacity,
      accessType: parsed.accessType,
      courseId: parsed.accessType === "ENROLLMENT_RESTRICTED" ? parsed.courseId || null : null,
      priceMinor: parsed.accessType === "PAID" ? Math.round(parsed.priceInr * 100) : 0,
      publicationStatus: parsed.published ? "PUBLISHED" : "DRAFT",
      ...(editingSession ? {} : { createZoomMeeting: parsed.autoCreateZoom, slug: createSlug.current }),
    };

    try {
      if (editingSession) {
        await adminApi.updateLiveSession(editingSession.id, payload);
        toast("Live class schedule and settings updated.");
        await invalidateLive(editingSession.id);
      } else {
        const created = await adminApi.createLiveSession(payload);
        toast("Live class scheduled successfully.");
        await invalidateLive(created.id);
        setSelectedSessionId(created.id);
      }
      setFormOpen(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save live class.", "error");

    }
  });

  const handleZoomAction = async (sessionId: string, action: "create" | "sync") => {
    setActionBusy(true);
    try {
      if (action === "create") {
        await adminApi.createLiveSessionZoomMeeting(sessionId);
        toast("Zoom meeting created and linked to this live session.");
      } else {
        await adminApi.syncLiveSessionZoomMeeting(sessionId);
        toast("Zoom meeting status synchronized.");
      }
      await invalidateLive(sessionId);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Zoom action failed.", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const handleStartAsHost = async (session: AdminLiveSession) => {
    const ok = await confirm({
      title: "Launch Authorized Zoom Host Meeting",
      description: `Start "${session.title}" as host? The Zoom host launch URL is restricted to Super Administrators and should never be shared with participants.`,
      confirmLabel: "Generate & Open Host Link",
    });
    if (!ok) return;

    setActionBusy(true);
    try {
      const res = await adminApi.startLiveSessionAsHost(session.id);
      setHostLaunchUrl(res.startUrl);
      toast("Host meeting link ready. Opening Zoom in a new window.");
      window.open(res.startUrl, "_blank", "noopener,noreferrer");
      await invalidateLive(session.id);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to launch Zoom host link.", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancelSession = async () => {
    if (!detailQuery.data) return;
    setActionBusy(true);
    try {
      await adminApi.cancelLiveSession(detailQuery.data.id, cancelReason.trim() || undefined);
      toast("Live class cancelled and status updated.");
      setCancelDialogOpen(false);
      setCancelReason("");
      await invalidateLive(detailQuery.data.id);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to cancel live session.", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveParticipants = async () => {
    if (!detailQuery.data) return;
    setActionBusy(true);
    try {
      await adminApi.configureLiveSessionParticipants(detailQuery.data.id, {
        accessType: detailQuery.data.accessType,
        courseId: detailQuery.data.courseId,
        userIds: invitedUserIds,
      });
      toast("Eligible participants updated.");
      await invalidateLive(detailQuery.data.id);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save participant access.", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const toggleInvitedUser = (user: { id: string; name: string; phoneMasked: string }) => {
    setInvitedUsersCache((prev) => ({ ...prev, [user.id]: user }));
    setInvitedUserIds((prev) =>
      prev.includes(user.id) ? prev.filter((id) => id !== user.id) : [...prev, user.id],
    );
  };

  const totalPages = liveSessionsQuery.data
    ? Math.max(1, Math.ceil(liveSessionsQuery.data.total / liveSessionsQuery.data.pageSize))
    : 1;
  const zoomStatus = liveSessionsQuery.data?.zoomStatus;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-heading)] sm:text-3xl">
            Live Classes &amp; Zoom Sanctuary
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Schedule spiritual healing circles, synchronize Zoom meetings, and protect Super Admin host URLs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setDiagnosticsOpen(true)}>
            <Activity className="h-4 w-4" aria-hidden="true" />
            Zoom Diagnostics
          </Button>
          <Button variant="gold" onClick={openCreateModal}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Schedule Live Class
          </Button>
        </div>
      </div>

      {/* Zoom Integration Status Banner */}
      {zoomStatus && (
        <Card className="border-[var(--border-gold)]/70">
          <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-lavender)] text-[var(--text-heading)]">
                <Video className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--text-heading)]">
                    Zoom Integration Status
                  </span>
                  <StatusBadge status={zoomStatus.status} />
                </div>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">{zoomStatus.summary}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              <ShieldCheck className="h-4 w-4 text-[#1f6e43] dark:text-[#4ade80]" />
              Host launch links fetched only on Super Admin authorization
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs value={mainTab} onValueChange={setMainTab}>
        <TabsList>
          <TabsTrigger value="sessions">
            <CalendarClock className="h-3.5 w-3.5" />
            Scheduled &amp; Past Sessions
          </TabsTrigger>
          <TabsTrigger value="zoom-meetings">
            <Video className="h-3.5 w-3.5" />
            Zoom Account Meetings
          </TabsTrigger>
        </TabsList>

        <TabsContent value="sessions" className="space-y-4">
          {/* Filters */}
          <Card>
            <CardContent className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {(["upcoming", "completed", "cancelled", "all"] as const).map((tabKey) => (
                  <Button
                    key={tabKey}
                    size="sm"
                    variant={filter === tabKey ? "primary" : "outline"}
                    onClick={() => {
                      setFilter(tabKey);
                      setPage(1);
                    }}
                  >
                    {tabKey === "upcoming"
                      ? "Upcoming"
                      : tabKey === "completed"
                        ? "Completed"
                        : tabKey === "cancelled"
                          ? "Cancelled"
                          : "All Sessions"}
                  </Button>
                ))}
              </div>
              <div className="relative w-full lg:max-w-xs">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search session or instructor..."
                  className="pl-9"
                  aria-label="Search live classes"
                />
              </div>
            </CardContent>
          </Card>

          {liveSessionsQuery.isPending ? (
            <PageSkeleton />
          ) : liveSessionsQuery.isError ? (
            <ErrorState
              title="Unable to load live classes"
              message={liveSessionsQuery.error.message}
              onRetry={() => liveSessionsQuery.refetch()}
            />
          ) : liveSessionsQuery.data.items.length === 0 ? (
            <EmptyState
              title="No live classes match this filter"
              message="Schedule a spiritual live circle or switch filters to review past or cancelled classes."
              action={
                <Button variant="gold" onClick={openCreateModal}>
                  <Plus className="h-4 w-4" />
                  Schedule Live Class
                </Button>
              }
            />
          ) : (
            <div className="space-y-4">
              <TableWrapper>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Live Session</TableHead>
                      <TableHead>Schedule</TableHead>
                      <TableHead>Access &amp; Capacity</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Zoom Meeting</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {liveSessionsQuery.data.items.map((session) => (
                      <TableRow key={session.id}>
                        <TableCell className="min-w-[240px]">
                          <div className="flex items-start gap-3">
                            {session.thumbnailReference ? (
                              <img
                                src={session.thumbnailReference}
                                alt=""
                                className="h-12 w-16 shrink-0 rounded-lg border border-[var(--border-subtle)] object-cover"
                              />
                            ) : (
                              <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--brand-lavender)] text-[var(--text-heading)]">
                                <Video className="h-5 w-5" aria-hidden="true" />
                              </div>
                            )}
                            <div>
                              <button
                                type="button"
                                onClick={() => {
                                  setHostLaunchUrl(null);
                                  setDetailTab("overview");
                                  setSelectedSessionId(session.id);
                                }}
                                className="text-left font-semibold text-[var(--text-heading)] hover:underline cursor-pointer"
                              >
                                {session.title}
                              </button>
                              <div className="text-xs text-[var(--text-muted)]">
                                {session.coachSubtitle || session.instructorName}
                                {session.course ? ` • ${session.course.title}` : ""}
                              </div>
                              {session.joiningNote && (
                                <div className="mt-0.5 text-[11px] font-medium text-[var(--text-heading)]">
                                  {session.joiningNote}
                                </div>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <div className="text-xs font-medium text-[var(--text-primary)]">
                            {formatIstDateTime(session.startAt)}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {session.durationMinutes} min • {session.timezone}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge status={session.accessType} />
                              {session.accessType === "PAID" && (
                                <span className="text-xs font-semibold text-[var(--text-heading)]">
                                  {formatCurrencyMinor(session.priceMinor, session.currency)}
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-[var(--text-muted)]">
                              {session.registeredCount} / {session.capacity} registered
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <StatusBadge status={session.sessionStatus} />
                            <StatusBadge status={session.publicationStatus} />
                          </div>
                        </TableCell>
                        <TableCell>
                          {session.hasZoomMeeting ? (
                            <div className="space-y-0.5 text-xs">
                              <div className="font-mono font-medium text-[var(--text-primary)]">
                                ID: {session.zoomMeetingId}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)]">
                                {session.zoomMeetingStatus || "Linked"}
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-[var(--text-muted)]">Not provisioned</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setHostLaunchUrl(null);
                                setDetailTab("overview");
                                setSelectedSessionId(session.id);
                              }}
                            >
                              Manage
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openEditModal(session)}
                              aria-label={`Edit ${session.title}`}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                            {session.hasZoomMeeting && session.sessionStatus !== "CANCELLED" && (
                              <Button
                                size="sm"
                                variant="gold"
                                loading={actionBusy}
                                onClick={() => handleStartAsHost(session)}
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                Host Start
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableWrapper>

              {/* Pagination */}
              <div className="flex flex-col items-center justify-between gap-2 text-xs text-[var(--text-muted)] sm:flex-row">
                <span>
                  Showing page {liveSessionsQuery.data.page} of {totalPages} ({liveSessionsQuery.data.total} total)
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
        </TabsContent>

        <TabsContent value="zoom-meetings" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Synced Zoom Host Account Meetings</CardTitle>
                <CardDescription>
                  Read-only live view of meetings registered directly on the configured Zoom host account.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Select
                  value={zoomMeetingType}
                  onChange={(e) => setZoomMeetingType(e.target.value)}
                  className="w-40"
                  aria-label="Filter Zoom meeting type"
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="live">Live Now</option>
                  <option value="upcoming">Upcoming</option>
                </Select>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => zoomMeetingsQuery.refetch()}
                  loading={zoomMeetingsQuery.isFetching}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {zoomMeetingsQuery.isPending ? (
                <PageSkeleton />
              ) : zoomMeetingsQuery.isError ? (
                <ErrorState
                  title="Zoom meeting sync unavailable"
                  message={zoomMeetingsQuery.error.message}
                  onRetry={() => zoomMeetingsQuery.refetch()}
                />
              ) : zoomMeetingsQuery.data.items.length === 0 ? (
                <EmptyState
                  title="No Zoom meetings found"
                  message="When Zoom OAuth is active and meetings are scheduled for the host account, they appear here."
                />
              ) : (
                <TableWrapper>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Topic</TableHead>
                        <TableHead>Zoom Meeting ID</TableHead>
                        <TableHead>Start Time</TableHead>
                        <TableHead>Duration</TableHead>
                        <TableHead className="text-right">Access Mode</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {zoomMeetingsQuery.data.items.map((m, idx) => {
                        const meetingId = String(m.id ?? m.meetingId ?? idx);
                        return (
                          <TableRow key={meetingId}>
                            <TableCell className="font-medium text-[var(--text-heading)]">
                              {String(m.topic ?? "Untitled Meeting")}
                            </TableCell>
                            <TableCell className="font-mono text-xs">{meetingId}</TableCell>
                            <TableCell className="text-xs">
                              {typeof m.start_time === "string"
                                ? formatIstDateTime(m.start_time)
                                : typeof m.startTime === "string"
                                  ? formatIstDateTime(m.startTime)
                                  : "—"}
                            </TableCell>
                            <TableCell className="text-xs">
                              {m.duration ? `${String(m.duration)} min` : "—"}
                            </TableCell>
                            <TableCell className="text-right">
                              <span className="inline-flex rounded-full bg-[var(--brand-lavender)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-heading)]">
                                Embedded In-App
                              </span>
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
        </TabsContent>
      </Tabs>

      {/* Create / Edit Live Class Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingSession ? "Edit Live Class" : "Schedule Live Class"}</DialogTitle>
            <DialogDescription>
              Configure date, timezone, capacity, access policy, and optional Zoom synchronization.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => {
            event.preventDefault();
            if (saveInFlight.current) return;
            saveInFlight.current = true;
            void handleSaveSession(event).finally(() => { saveInFlight.current = false; });
          }} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="live-title">Session Title</Label>
                <Input id="live-title" {...form.register("title")} placeholder="Full Moon Angelic Alignment Circle" />
                {form.formState.errors.title && (
                  <p className="mt-1 text-xs text-[#b3261e]">{form.formState.errors.title.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="live-instructor">Instructor Name</Label>
                <Input id="live-instructor" {...form.register("instructorName")} />
                {form.formState.errors.instructorName && (
                  <p className="mt-1 text-xs text-[#b3261e]">{form.formState.errors.instructorName.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="live-thumb">Thumbnail URL (HTTPS)</Label>
                <Input id="live-thumb" {...form.register("thumbnailReference")} placeholder="https://..." />
                {form.formState.errors.thumbnailReference && (
                  <p className="mt-1 text-xs text-[#b3261e]">{form.formState.errors.thumbnailReference.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="live-coach-subtitle">Coach Subtitle / Display (Optional)</Label>
                <Input
                  id="live-coach-subtitle"
                  {...form.register("coachSubtitle")}
                  placeholder="Coach Dr.Venktesh – Spiritual Angel Healer"
                />
                {form.formState.errors.coachSubtitle && (
                  <p className="mt-1 text-xs text-[#b3261e]">{form.formState.errors.coachSubtitle.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="live-joining-note">Joining Time Notice (Optional)</Label>
                <Input
                  id="live-joining-note"
                  {...form.register("joiningNote")}
                  placeholder="Must join at 5"
                />
                {form.formState.errors.joiningNote && (
                  <p className="mt-1 text-xs text-[#b3261e]">{form.formState.errors.joiningNote.message}</p>
                )}
              </div>

              {watchedThumbnail && watchedThumbnail.startsWith("https://") && (
                <div className="sm:col-span-2 flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-2.5">
                  <img src={watchedThumbnail} alt="Session thumbnail preview" className="h-14 w-24 rounded-lg object-cover" />
                  <span className="text-xs text-[var(--text-muted)]">Live class banner preview</span>
                </div>
              )}

              <div>
                <Label htmlFor="live-date">Date</Label>
                <Input id="live-date" type="date" {...form.register("date")} />
                {form.formState.errors.date && (
                  <p className="mt-1 text-xs text-[#b3261e]">{form.formState.errors.date.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="live-time">Start Time</Label>
                <Input id="live-time" type="time" {...form.register("time")} />
                {form.formState.errors.time && (
                  <p className="mt-1 text-xs text-[#b3261e]">{form.formState.errors.time.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="live-tz">Timezone</Label>
                <Select id="live-tz" {...form.register("timezone")}>
                  {TIMEZONE_OPTIONS.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="live-duration">Duration (min)</Label>
                  <Input id="live-duration" type="number" min={5} max={480} {...form.register("durationMinutes")} />
                </div>
                <div>
                  <Label htmlFor="live-capacity">Capacity</Label>
                  <Input id="live-capacity" type="number" min={1} max={100000} {...form.register("capacity")} />
                </div>
              </div>

              <div>
                <Label htmlFor="live-access">Access Type</Label>
                <Select id="live-access" {...form.register("accessType")}>
                  <option value="FREE">Free (Open to Registered Users)</option>
                  <option value="ENROLLMENT_RESTRICTED">Enrolled Course Students Only</option>
                  <option value="PAID">Paid Session</option>
                  <option value="INVITE_ONLY">Invite-Only Sanctuary</option>
                </Select>
              </div>

              {watchedAccessType === "ENROLLMENT_RESTRICTED" && (
                <div>
                  <Label htmlFor="live-course">Required Course</Label>
                  <Select id="live-course" {...form.register("courseId")}>
                    <option value="">Select course...</option>
                    {coursesQuery.data?.items.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </Select>
                  {form.formState.errors.courseId && (
                    <p className="mt-1 text-xs text-[#b3261e]">{form.formState.errors.courseId.message}</p>
                  )}
                </div>
              )}

              {watchedAccessType === "PAID" && (
                <div>
                  <Label htmlFor="live-price">Session Fee (INR)</Label>
                  <Input id="live-price" type="number" min={0.01} step="0.01" {...form.register("priceInr")} />
                </div>
              )}

              <div className="sm:col-span-2">
                <Label htmlFor="live-desc">Description &amp; Preparation Notes</Label>
                <Textarea id="live-desc" rows={4} {...form.register("description")} />
                {form.formState.errors.description && (
                  <p className="mt-1 text-xs text-[#b3261e]">{form.formState.errors.description.message}</p>
                )}
              </div>

              <div className="sm:col-span-2 flex flex-wrap gap-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3.5">
                <div className="flex items-center gap-3">
                  <Switch
                    id="live-published"
                    checked={form.watch("published")}
                    onCheckedChange={(checked) => form.setValue("published", checked)}
                  />
                  <Label htmlFor="live-published" className="mb-0 cursor-pointer">
                    Publish immediately to students
                  </Label>
                </div>
                {!editingSession && (
                  <div className="flex items-center gap-3">
                    <Switch
                      id="live-autozoom"
                      checked={form.watch("autoCreateZoom")}
                      onCheckedChange={(checked) => form.setValue("autoCreateZoom", checked)}
                    />
                    <Label htmlFor="live-autozoom" className="mb-0 cursor-pointer">
                      Provision Zoom meeting automatically
                    </Label>
                  </div>
                )}
              </div>
            </div>

            {Object.entries(form.formState.errors).map(([key, error]) => <p role="alert" className="text-xs text-[#b3261e]" key={key}>{key}: {error.message}</p>)}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="gold" loading={form.formState.isSubmitting}>
                {editingSession ? "Save Changes" : "Create Live Class"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Live Session Detail & Participants Dialog */}
      <Dialog
        open={Boolean(selectedSessionId)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedSessionId(null);
            setHostLaunchUrl(null);
          }
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{detailQuery.data?.title || "Live Session Details"}</DialogTitle>
            <DialogDescription>
              Manage Zoom sync, Super Admin host launch, invite-only access, and student registrations.
            </DialogDescription>
          </DialogHeader>

          {detailQuery.isPending ? (
            <PageSkeleton />
          ) : detailQuery.isError ? (
            <ErrorState message={detailQuery.error.message} onRetry={() => detailQuery.refetch()} />
          ) : (
            <Tabs value={detailTab} onValueChange={setDetailTab}>
              <TabsList>
                <TabsTrigger value="overview">Session &amp; Zoom</TabsTrigger>
                <TabsTrigger value="participants">
                  <UserPlus className="h-3.5 w-3.5" />
                  Eligible Access ({detailQuery.data.eligibleParticipants.length})
                </TabsTrigger>
                <TabsTrigger value="registrations">
                  <Users className="h-3.5 w-3.5" />
                  Registrations ({detailQuery.data.registrations.length})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="space-y-4">
                <div className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/35 p-4 sm:grid-cols-2">
                  <div>
                    <div className="text-xs text-[var(--text-muted)]">Scheduled Start</div>
                    <div className="text-sm font-semibold text-[var(--text-heading)]">
                      {formatIstDateTime(detailQuery.data.startAt)}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {detailQuery.data.durationMinutes} min • {detailQuery.data.timezone}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[var(--text-muted)]">Statuses</div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <StatusBadge status={detailQuery.data.sessionStatus} />
                      <StatusBadge status={detailQuery.data.publicationStatus} />
                      <StatusBadge status={detailQuery.data.accessType} />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-xs text-[var(--text-muted)]">Description</div>
                    <p className="mt-1 text-sm text-[var(--text-primary)]">{detailQuery.data.description}</p>
                  </div>
                </div>

                {/* Zoom Controls */}
                <Card className="border-[var(--border-gold)]/70">
                  <CardHeader>
                    <CardTitle className="text-base">Zoom Host &amp; Participant Controls</CardTitle>
                    <CardDescription>
                      Meeting ID:{" "}
                      <span className="font-mono">{detailQuery.data.zoomMeetingId || "Not provisioned"}</span>
                      {detailQuery.data.zoomLastSyncedAt
                        ? ` • Last synced ${formatIstDateTime(detailQuery.data.zoomLastSyncedAt)}`
                        : ""}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {detailQuery.data.zoomSyncError && (
                      <div className="rounded-xl border border-[#b3261e]/30 bg-[#b3261e]/10 p-3 text-xs text-[#b3261e] dark:text-[#fca5a5]">
                        Zoom sync issue: {detailQuery.data.zoomSyncError}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {!detailQuery.data.hasZoomMeeting ? (
                        <Button
                          variant="primary"
                          size="sm"
                          loading={actionBusy}
                          onClick={() => handleZoomAction(detailQuery.data.id, "create")}
                        >
                          <Video className="h-3.5 w-3.5" />
                          Create Zoom Meeting
                        </Button>
                      ) : (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            loading={actionBusy}
                            onClick={() => handleZoomAction(detailQuery.data.id, "sync")}
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Sync Zoom Status
                          </Button>
                          {detailQuery.data.sessionStatus !== "CANCELLED" && (
                            <Button
                              variant="gold"
                              size="sm"
                              loading={actionBusy}
                              onClick={() => handleStartAsHost(detailQuery.data)}
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              Launch Host Meeting
                            </Button>
                          )}
                        </>
                      )}
                    </div>

                    {hostLaunchUrl && (
                      <div className="rounded-xl border border-[var(--border-gold)] bg-[var(--brand-lavender)]/45 p-3 text-xs">
                        <div className="font-semibold text-[var(--text-heading)]">
                          Authorized Super Admin Host Link Ready (Confidential — Do Not Share)
                        </div>
                        <a
                          href={hostLaunchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 font-medium text-[#42144f] underline dark:text-[#f6e7ba]"
                        >
                          Open Zoom Host Window <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <div className="flex flex-wrap justify-between gap-2 pt-2">
                  <Button variant="outline" onClick={() => openEditModal(detailQuery.data)}>
                    <Edit3 className="h-4 w-4" />
                    Edit Schedule &amp; Details
                  </Button>
                  {detailQuery.data.sessionStatus !== "CANCELLED" && (
                    <Button variant="danger" onClick={() => setCancelDialogOpen(true)}>
                      <XCircle className="h-4 w-4" />
                      Cancel Session
                    </Button>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="participants" className="space-y-4">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/35 p-3 text-xs text-[var(--text-muted)]">
                  Access policy: <strong>{detailQuery.data.accessType.replaceAll("_", " ")}</strong>. Select active users
                  to include in the eligible invite list.
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <Input
                    value={participantSearch}
                    onChange={(e) => setParticipantSearch(e.target.value)}
                    placeholder="Search active students by name or mobile..."
                    className="pl-9"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Directory Results
                    </div>
                    <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-[var(--border-subtle)] p-2">
                      {userLookupQuery.isPending ? (
                        <p className="p-2 text-xs text-[var(--text-muted)]">Searching users...</p>
                      ) : (userLookupQuery.data?.items.length ?? 0) === 0 ? (
                        <p className="p-2 text-xs text-[var(--text-muted)]">No matching active users.</p>
                      ) : (
                        userLookupQuery.data!.items.map((u) => {
                          const checked = invitedUserIds.includes(u.id);
                          return (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() => toggleInvitedUser(u)}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-muted)] cursor-pointer"
                            >
                              <div>
                                <div className="font-medium text-[var(--text-heading)]">{u.name}</div>
                                <div className="text-[11px] text-[var(--text-muted)]">{u.phoneMasked}</div>
                              </div>
                              <StatusBadge status={checked ? "ACTIVE" : "DRAFT"} />
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Selected Invited Users ({invitedUserIds.length})
                    </div>
                    <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-[var(--border-subtle)] p-2">
                      {invitedUserIds.length === 0 ? (
                        <p className="p-2 text-xs text-[var(--text-muted)]">No invitees selected yet.</p>
                      ) : (
                        invitedUserIds.map((id) => {
                          const info = invitedUsersCache[id];
                          return (
                            <div
                              key={id}
                              className="flex items-center justify-between rounded-lg bg-[var(--bg-muted)]/50 px-2.5 py-2 text-xs"
                            >
                              <div>
                                <div className="font-medium text-[var(--text-heading)]">
                                  {info?.name || id.slice(0, 8)}
                                </div>
                                <div className="text-[11px] text-[var(--text-muted)]">
                                  {info?.phoneMasked || "Invited user"}
                                </div>
                              </div>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setInvitedUserIds((prev) => prev.filter((item) => item !== id))}
                              >
                                Remove
                              </Button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button variant="gold" loading={actionBusy} onClick={handleSaveParticipants}>
                    Save Participant List
                  </Button>
                </div>
              </TabsContent>

              <TabsContent value="registrations">
                {detailQuery.data.registrations.length === 0 ? (
                  <EmptyState
                    title="No registrations recorded yet"
                    message="Students who register from the mobile app will appear in this roster."
                  />
                ) : (
                  <TableWrapper>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Student</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Reminder</TableHead>
                          <TableHead>Registered At</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {detailQuery.data.registrations.map((reg) => (
                          <TableRow key={reg.id}>
                            <TableCell>
                              <div className="font-medium text-[var(--text-heading)]">{reg.name}</div>
                              <div className="text-xs text-[var(--text-muted)]">{reg.phoneMasked}</div>
                            </TableCell>
                            <TableCell>
                              <StatusBadge status={reg.status} />
                            </TableCell>
                            <TableCell className="text-xs">
                              {reg.reminderEnabled ? "Reminder On" : "Off"}
                            </TableCell>
                            <TableCell className="text-xs">{formatIstDateTime(reg.registeredAt)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableWrapper>
                )}
              </TabsContent>
            </Tabs>
          )}
        </DialogContent>
      </Dialog>

      {/* Cancel Session Confirmation Dialog */}
      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Live Session</DialogTitle>
            <DialogDescription>
              Provide an optional cancellation reason recorded in the audit log.
            </DialogDescription>
          </DialogHeader>
          <div>
            <Label htmlFor="cancel-reason">Cancellation Reason</Label>
            <Textarea
              id="cancel-reason"
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g., Rescheduled due to auspicious timing change"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelDialogOpen(false)}>
              Keep Scheduled
            </Button>
            <Button variant="danger" loading={actionBusy} onClick={handleCancelSession}>
              Confirm Cancellation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Zoom Diagnostics Dialog */}
      <Dialog open={diagnosticsOpen} onOpenChange={setDiagnosticsOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Zoom Integration Diagnostics</DialogTitle>
            <DialogDescription>
              Sanitized OAuth, host user, webhook secret, and sync status reported by the backend.
            </DialogDescription>
          </DialogHeader>
          {zoomDiagnosticsQuery.isPending ? (
            <PageSkeleton />
          ) : zoomDiagnosticsQuery.isError ? (
            <ErrorState message={zoomDiagnosticsQuery.error.message} onRetry={() => zoomDiagnosticsQuery.refetch()} />
          ) : (
            <pre className="max-h-96 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 p-4 text-xs text-[var(--text-primary)]">
              {JSON.stringify(zoomDiagnosticsQuery.data, null, 2)}
            </pre>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDiagnosticsOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
