"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar as CalendarIcon,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  List,
  Plus,
  Search,
  Sparkles,
  Video,
} from "lucide-react";
import { adminApi } from "@/lib/api/endpoints";
import type { ConsultationServiceItem } from "@/lib/api/types";
import { formatCurrencyMinor, formatIstDate, formatIstDateTime, slugify } from "@/lib/utils";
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

function toIstDateKey(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function getMonthRangeIst(year: number, monthIndex: number) {
  const startMonth = String(monthIndex + 1).padStart(2, "0");
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  const from = `${year}-${startMonth}-01T00:00:00+05:30`;
  const to = `${year}-${startMonth}-${String(lastDay).padStart(2, "0")}T23:59:59+05:30`;
  return { from: new Date(from).toISOString(), to: new Date(to).toISOString(), lastDay };
}

export function BookingsClient() {
  const { toast, confirm } = useAdminUi();
  const queryClient = useQueryClient();

  const [mainTab, setMainTab] = React.useState("bookings");
  const [viewMode, setViewMode] = React.useState<"list" | "calendar">("list");

  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [serviceFilter, setServiceFilter] = React.useState("");
  const [fromDate, setFromDate] = React.useState("");
  const [toDate, setToDate] = React.useState("");
  const [page, setPage] = React.useState(1);

  const now = new Date();
  const [calendarYear, setCalendarYear] = React.useState(now.getFullYear());
  const [calendarMonth, setCalendarMonth] = React.useState(now.getMonth());

  const [selectedBookingId, setSelectedBookingId] = React.useState<string | null>(null);
  const [hostStartUrl, setHostStartUrl] = React.useState<string | null>(null);
  const [statusReason, setStatusReason] = React.useState("");
  const [actionBusy, setActionBusy] = React.useState(false);

  // Reschedule state
  const [rescheduleOpen, setRescheduleOpen] = React.useState(false);
  const [rescheduleDate, setRescheduleDate] = React.useState("");
  const [selectedSlot, setSelectedSlot] = React.useState<string>("");
  const [rescheduleReason, setRescheduleReason] = React.useState("");

  // Consultation Service modal state
  const [serviceModalOpen, setServiceModalOpen] = React.useState(false);
  const [editingService, setEditingService] = React.useState<ConsultationServiceItem | null>(null);
  const [svcTitle, setSvcTitle] = React.useState("");
  const [svcSlug, setSvcSlug] = React.useState("");
  const [svcDesc, setSvcDesc] = React.useState("");
  const [svcDuration, setSvcDuration] = React.useState("45");
  const [svcPriceInr, setSvcPriceInr] = React.useState("0");
  const [svcType, setSvcType] = React.useState<"INDIVIDUAL_SESSION" | "GROUP_CONSULTATION">("INDIVIDUAL_SESSION");
  const [svcActive, setSvcActive] = React.useState(true);

  React.useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [searchInput]);

  const monthRange = React.useMemo(
    () => getMonthRangeIst(calendarYear, calendarMonth),
    [calendarYear, calendarMonth],
  );

  const consultationsQuery = useQuery({
    queryKey: ["admin", "consultations"],
    queryFn: ({ signal }) => adminApi.listConsultations(signal),
  });

  const listParams = React.useMemo(() => {
    if (viewMode === "calendar") {
      return {
        page: 1,
        pageSize: 50,
        status: statusFilter || undefined,
        consultationServiceId: serviceFilter || undefined,
        search: debouncedSearch || undefined,
        from: monthRange.from,
        to: monthRange.to,
      };
    }
    return {
      page,
      pageSize: 20,
      status: statusFilter || undefined,
      consultationServiceId: serviceFilter || undefined,
      search: debouncedSearch || undefined,
      from: fromDate ? new Date(`${fromDate}T00:00:00+05:30`).toISOString() : undefined,
      to: toDate ? new Date(`${toDate}T23:59:59+05:30`).toISOString() : undefined,
    };
  }, [viewMode, page, statusFilter, serviceFilter, debouncedSearch, fromDate, toDate, monthRange]);

  const bookingsQuery = useQuery({
    queryKey: ["admin", "bookings", listParams],
    queryFn: ({ signal }) => adminApi.listBookings(listParams, signal),
  });

  const detailQuery = useQuery({
    queryKey: ["admin", "bookings", "detail", selectedBookingId],
    queryFn: ({ signal }) => adminApi.getBookingDetail(selectedBookingId!, signal),
    enabled: Boolean(selectedBookingId),
  });

  const availabilityQuery = useQuery({
    queryKey: ["admin", "bookings", "availability", detailQuery.data?.service.id, rescheduleDate],
    queryFn: () => {
      const from = new Date(`${rescheduleDate}T00:00:00+05:30`).toISOString();
      const to = new Date(`${rescheduleDate}T23:59:59+05:30`).toISOString();
      return adminApi.getServiceAvailability(detailQuery.data!.service.id, from, to);
    },
    enabled: Boolean(rescheduleOpen && detailQuery.data?.service.id && rescheduleDate),
  });

  const invalidateBookings = async (bookingId?: string | null) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "bookings"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] }),
      ...(bookingId
        ? [queryClient.invalidateQueries({ queryKey: ["admin", "bookings", "detail", bookingId] })]
        : []),
    ]);
  };

  const handleStatusChange = async (
    bookingId: string,
    status: "CONFIRMED" | "COMPLETED" | "CANCELLED",
  ) => {
    if (status === "CANCELLED") {
      const ok = await confirm({
        title: "Cancel Consultation Booking",
        description: "Are you sure you want to mark this consultation booking as CANCELLED?",
        confirmLabel: "Cancel Booking",
        destructive: true,
      });
      if (!ok) return;
    }

    setActionBusy(true);
    try {
      await adminApi.updateBookingStatus(bookingId, status, statusReason.trim() || undefined);
      toast(`Booking status updated to ${status}.`);
      setStatusReason("");
      await invalidateBookings(bookingId);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update booking status.", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateBookingZoom = async (bookingId: string) => {
    setActionBusy(true);
    try {
      await adminApi.createBookingZoomMeeting(bookingId);
      toast("Zoom consultation room provisioned.");
      await invalidateBookings(bookingId);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to provision Zoom meeting.", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const handleStartBookingHost = async (bookingId: string) => {
    const ok = await confirm({
      title: "Launch Consultation Host Meeting",
      description:
        "Start this 1:1 / group consultation as Super Admin host? Host links are confidential and never shown to clients.",
      confirmLabel: "Open Host Link",
    });
    if (!ok) return;

    setActionBusy(true);
    try {
      const res = await adminApi.startBookingMeetingAsHost(bookingId);
      setHostStartUrl(res.startUrl);
      toast("Zoom host consultation window opened.");
      window.open(res.startUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to generate host start URL.", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmReschedule = async () => {
    if (!detailQuery.data || !selectedSlot) return;
    const ok = await confirm({
      title: "Confirm Booking Reschedule",
      description: `Move consultation with ${detailQuery.data.client.name} to ${formatIstDateTime(selectedSlot)}?`,
      confirmLabel: "Reschedule Booking",
    });
    if (!ok) return;

    setActionBusy(true);
    try {
      await adminApi.rescheduleBooking(
        detailQuery.data.id,
        selectedSlot,
        rescheduleReason.trim() || undefined,
      );
      toast("Consultation rescheduled cleanly.");
      setRescheduleOpen(false);
      setSelectedSlot("");
      setRescheduleReason("");
      await invalidateBookings(detailQuery.data.id);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Reschedule failed.", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const openCreateService = () => {
    setEditingService(null);
    setSvcTitle("");
    setSvcSlug("");
    setSvcDesc("");
    setSvcDuration("45");
    setSvcPriceInr("0");
    setSvcType("INDIVIDUAL_SESSION");
    setSvcActive(true);
    setServiceModalOpen(true);
  };

  const openEditService = (svc: ConsultationServiceItem) => {
    setEditingService(svc);
    setSvcTitle(svc.title);
    setSvcSlug(svc.slug);
    setSvcDesc(svc.description);
    setSvcDuration(String(svc.durationMinutes));
    setSvcPriceInr(String(svc.priceMinor / 100));
    setSvcType(svc.bookingType);
    setSvcActive(svc.isActive);
    setServiceModalOpen(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!svcTitle.trim() || !svcDesc.trim()) {
      toast("Consultation title and description are required.", "error");
      return;
    }
    setActionBusy(true);
    try {
      const payload = {
        title: svcTitle.trim(),
        ...(editingService ? {} : { slug: (svcSlug.trim() || slugify(svcTitle)).toLowerCase() }),
        description: svcDesc.trim(),
        durationMinutes: Math.max(15, Number(svcDuration) || 45),
        priceMinor: Math.max(0, Math.round((Number(svcPriceInr) || 0) * 100)),
        bookingType: svcType,
        isActive: svcActive,
      };
      if (editingService) {
        await adminApi.updateConsultation(editingService.id, payload);
        toast("Consultation service updated.");
      } else {
        await adminApi.createConsultation(payload);
        toast("Consultation service created.");
      }
      setServiceModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["admin", "consultations"] });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save consultation service.", "error");
    } finally {
      setActionBusy(false);
    }
  };

  // Calendar grid helper
  const calendarCells = React.useMemo(() => {
    const firstWeekday = new Date(calendarYear, calendarMonth, 1).getDay();
    const cells: Array<{ day: number | null; dateKey: string | null }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null, dateKey: null });
    }
    for (let d = 1; d <= monthRange.lastDay; d++) {
      const m = String(calendarMonth + 1).padStart(2, "0");
      const dayStr = String(d).padStart(2, "0");
      cells.push({ day: d, dateKey: `${calendarYear}-${m}-${dayStr}` });
    }
    return cells;
  }, [calendarYear, calendarMonth, monthRange.lastDay]);

  const bookingItems = bookingsQuery.data?.items;
  const bookingsByDay = React.useMemo(() => {
    const grouped: Record<string, NonNullable<typeof bookingItems>> = {};
    for (const item of bookingItems ?? []) {
      const key = toIstDateKey(item.startAt);
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(item);
    }
    return grouped;
  }, [bookingItems]);

  const totalPages = bookingsQuery.data
    ? Math.max(1, Math.ceil(bookingsQuery.data.total / bookingsQuery.data.pageSize))
    : 1;

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-heading)] sm:text-3xl">
            Bookings &amp; Spiritual Consultations
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Coordinate 1:1 angel healing consultations, reschedule verified slots, and oversee Zoom links.
          </p>
        </div>
        <Button variant="gold" onClick={openCreateService}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Consultation Service
        </Button>
      </div>

      <Tabs value={mainTab} onValueChange={setMainTab}>
        <TabsList>
          <TabsTrigger value="bookings">
            <CalendarClock className="h-3.5 w-3.5" />
            Bookings ({bookingsQuery.data?.total ?? "—"})
          </TabsTrigger>
          <TabsTrigger value="consultations">
            <Sparkles className="h-3.5 w-3.5" />
            Consultation Offerings &amp; Availability
          </TabsTrigger>
        </TabsList>

        <TabsContent value="bookings" className="space-y-4">
          {/* Search, filters & view toggle */}
          <Card>
            <CardContent className="space-y-3 py-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                    <Input
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Search client or service..."
                      className="pl-9"
                      aria-label="Search bookings"
                    />
                  </div>
                  <Select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Filter booking status"
                  >
                    <option value="">All Statuses</option>
                    <option value="CONFIRMED">Confirmed</option>
                    <option value="PENDING_PAYMENT">Pending Payment</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                    <option value="EXPIRED">Expired</option>
                  </Select>
                  <Select
                    value={serviceFilter}
                    onChange={(e) => {
                      setServiceFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Filter consultation service"
                  >
                    <option value="">All Consultation Services</option>
                    {consultationsQuery.data?.services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </Select>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant={viewMode === "list" ? "primary" : "outline"}
                      className="flex-1"
                      onClick={() => setViewMode("list")}
                    >
                      <List className="h-3.5 w-3.5" />
                      List
                    </Button>
                    <Button
                      size="sm"
                      variant={viewMode === "calendar" ? "primary" : "outline"}
                      className="flex-1"
                      onClick={() => setViewMode("calendar")}
                    >
                      <CalendarIcon className="h-3.5 w-3.5" />
                      Calendar
                    </Button>
                  </div>
                </div>
              </div>

              {viewMode === "list" && (
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-[var(--text-muted)]">From:</span>
                    <Input
                      type="date"
                      value={fromDate}
                      onChange={(e) => {
                        setFromDate(e.target.value);
                        setPage(1);
                      }}
                      className="min-h-9 w-40 py-1 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[var(--text-muted)]">To:</span>
                    <Input
                      type="date"
                      value={toDate}
                      onChange={(e) => {
                        setToDate(e.target.value);
                        setPage(1);
                      }}
                      className="min-h-9 w-40 py-1 text-xs"
                    />
                  </div>
                  {(fromDate || toDate || statusFilter || serviceFilter || searchInput) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setSearchInput("");
                        setStatusFilter("");
                        setServiceFilter("");
                        setFromDate("");
                        setToDate("");
                        setPage(1);
                      }}
                    >
                      Reset Filters
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {bookingsQuery.isPending ? (
            <PageSkeleton />
          ) : bookingsQuery.isError ? (
            <ErrorState
              title="Unable to load bookings"
              message={bookingsQuery.error.message}
              onRetry={() => bookingsQuery.refetch()}
            />
          ) : viewMode === "calendar" ? (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>
                    {new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(
                      new Date(calendarYear, calendarMonth, 1),
                    )}
                  </CardTitle>
                  <CardDescription>IST appointment calendar view — click any booking pill to inspect or reschedule.</CardDescription>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label="Previous month"
                    onClick={() => {
                      if (calendarMonth === 0) {
                        setCalendarYear((y) => y - 1);
                        setCalendarMonth(11);
                      } else {
                        setCalendarMonth((m) => m - 1);
                      }
                    }}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label="Next month"
                    onClick={() => {
                      if (calendarMonth === 11) {
                        setCalendarYear((y) => y + 1);
                        setCalendarMonth(0);
                      } else {
                        setCalendarMonth((m) => m + 1);
                      }
                    }}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                    <div key={d} className="py-1">
                      {d}
                    </div>
                  ))}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-7">
                  {calendarCells.map((cell, idx) => {
                    const dayBookings = cell.dateKey ? bookingsByDay[cell.dateKey] ?? [] : [];
                    return (
                      <div
                        key={cell.dateKey ?? `empty-${idx}`}
                        className="min-h-24 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/25 p-2"
                      >
                        {cell.day && (
                          <>
                            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[var(--text-heading)]">
                              <span>{cell.day}</span>
                              {dayBookings.length > 0 && (
                                <span className="rounded-full bg-[var(--brand-gold)]/25 px-1.5 py-0.5 text-[10px]">
                                  {dayBookings.length}
                                </span>
                              )}
                            </div>
                            <div className="space-y-1">
                              {dayBookings.slice(0, 3).map((b) => (
                                <button
                                  key={b.id}
                                  type="button"
                                  onClick={() => {
                                    setHostStartUrl(null);
                                    setSelectedBookingId(b.id);
                                  }}
                                  className="block w-full truncate rounded-md border border-[var(--border-gold)]/50 bg-[var(--bg-surface)] px-1.5 py-1 text-left text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--brand-gold)] cursor-pointer"
                                  title={`${b.client.name} — ${b.service.title}`}
                                >
                                  {b.client.name}
                                </button>
                              ))}
                              {dayBookings.length > 3 && (
                                <div className="text-[10px] text-[var(--text-muted)]">
                                  +{dayBookings.length - 3} more
                                </div>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          ) : bookingsQuery.data.items.length === 0 ? (
            <EmptyState
              title="No consultation bookings found"
              message="Try clearing filters or verify upcoming consultations from the mobile booking flow."
            />
          ) : (
            <div className="space-y-4">
              <TableWrapper>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Client</TableHead>
                      <TableHead>Consultation</TableHead>
                      <TableHead>Schedule (IST)</TableHead>
                      <TableHead>Status &amp; Payment</TableHead>
                      <TableHead>Zoom Room</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {bookingsQuery.data.items.map((booking) => (
                      <TableRow key={booking.id}>
                        <TableCell>
                          <div className="font-semibold text-[var(--text-heading)]">
                            {booking.client.name}
                          </div>
                          <div className="text-xs text-[var(--text-muted)]">{booking.client.phoneMasked}</div>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-[var(--text-primary)]">
                            {booking.service.title}
                          </div>
                          <div className="text-xs text-[var(--text-muted)]">
                            {booking.service.durationMinutes} min •{" "}
                            {formatCurrencyMinor(booking.priceMinorSnapshot, booking.currency)}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs">
                          <div className="font-medium text-[var(--text-primary)]">
                            {formatIstDateTime(booking.startAt)}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            Created {formatIstDate(booking.createdAt)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <StatusBadge status={booking.status} />
                            <StatusBadge status={booking.paymentStatus} />
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">
                          {booking.hasZoomMeeting ? (
                            <div>
                              <span className="font-mono font-medium">{booking.zoomMeetingId}</span>
                              <div className="text-[11px] text-[var(--text-muted)]">
                                {booking.zoomMeetingStatus || "Linked"}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[var(--text-muted)]">Not linked</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setHostStartUrl(null);
                                setSelectedBookingId(booking.id);
                              }}
                            >
                              Manage
                            </Button>
                            {booking.hasZoomMeeting && booking.status === "CONFIRMED" && (
                              <Button
                                size="sm"
                                variant="gold"
                                loading={actionBusy}
                                onClick={() => handleStartBookingHost(booking.id)}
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

              <div className="flex flex-col items-center justify-between gap-2 text-xs text-[var(--text-muted)] sm:flex-row">
                <span>
                  Page {bookingsQuery.data.page} of {totalPages} ({bookingsQuery.data.total} total)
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

        <TabsContent value="consultations" className="space-y-4">
          {consultationsQuery.isPending ? (
            <PageSkeleton />
          ) : consultationsQuery.isError ? (
            <ErrorState message={consultationsQuery.error.message} onRetry={() => consultationsQuery.refetch()} />
          ) : (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                {consultationsQuery.data.services.map((svc) => (
                  <Card key={svc.id}>
                    <CardHeader className="flex flex-row items-start justify-between gap-2">
                      <div>
                        <CardTitle>{svc.title}</CardTitle>
                        <CardDescription>
                          {svc.durationMinutes} minutes • {formatCurrencyMinor(svc.priceMinor, svc.currency)} •{" "}
                          {svc.bookingType.replaceAll("_", " ")}
                        </CardDescription>
                      </div>
                      <StatusBadge status={svc.isActive ? "ACTIVE" : "DRAFT"} />
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <p className="text-sm text-[var(--text-primary)]">{svc.description}</p>
                      <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                        <span>Total bookings: {svc._count?.bookings ?? 0}</span>
                        <Button size="sm" variant="outline" onClick={() => openEditService(svc)}>
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit Offering
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Weekly Availability Rules</CardTitle>
                  <CardDescription>
                    Configured weekly consultation windows used for mobile booking and admin rescheduling. Availability rule and override editing is not supported by the current admin API; these records are read-only.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {consultationsQuery.data.availabilityRules.length === 0 && <p className="text-sm text-[var(--text-muted)]">No weekly availability rules configured.</p>}
                    {consultationsQuery.data.availabilityRules.map((rule) => {
                      const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
                      return (
                        <div
                          key={rule.id}
                          className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/35 px-3 py-2 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-[var(--text-heading)]">
                              {days[rule.dayOfWeek] ?? `Day ${rule.dayOfWeek}`} • {rule.startTime}–{rule.endTime}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {rule.slotDurationMinutes} min slots • {rule.timezone}
                            </div>
                          </div>
                          <StatusBadge status={rule.isActive ? "ACTIVE" : "SUSPENDED"} />
                        </div>
                      );
                    })}
                  </div>
                  <h3 className="mt-5 mb-2 font-semibold">Date Overrides (read-only)</h3>
                  {consultationsQuery.data.availabilityOverrides.length === 0 ? <p className="text-sm text-[var(--text-muted)]">No date overrides configured.</p> : <div className="grid gap-2 sm:grid-cols-2">{consultationsQuery.data.availabilityOverrides.map((override) => <div key={override.id} className="rounded-xl border border-[var(--border-subtle)] p-3 text-sm"><p>{formatIstDateTime(override.overrideDate)} · {override.isUnavailable ? "Unavailable" : `${override.startTime || "—"}–${override.endTime || "—"}`}</p><p className="text-xs text-[var(--text-muted)]">{override.reason || "No reason provided"}</p></div>)}</div>}
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Booking Detail Modal */}
      <Dialog
        open={Boolean(selectedBookingId)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedBookingId(null);
            setHostStartUrl(null);
            setRescheduleOpen(false);
          }
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Consultation Booking Details</DialogTitle>
            <DialogDescription>
              Inspect client notes, manage Zoom room access, reschedule slots, or update appointment status.
            </DialogDescription>
          </DialogHeader>

          {detailQuery.isPending ? (
            <PageSkeleton />
          ) : detailQuery.isError ? (
            <ErrorState message={detailQuery.error.message} onRetry={() => detailQuery.refetch()} />
          ) : (
            <div className="space-y-5">
              <div className="grid gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/35 p-4 sm:grid-cols-2">
                <div>
                  <div className="text-xs text-[var(--text-muted)]">Client</div>
                  <div className="font-semibold text-[var(--text-heading)]">{detailQuery.data.client.name}</div>
                  <div className="text-xs text-[var(--text-muted)]">{detailQuery.data.client.phoneMasked}</div>
                </div>
                <div>
                  <div className="text-xs text-[var(--text-muted)]">Consultation Offering</div>
                  <div className="font-semibold text-[var(--text-heading)]">{detailQuery.data.service.title}</div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {detailQuery.data.service.durationMinutes} min •{" "}
                    {formatCurrencyMinor(detailQuery.data.priceMinorSnapshot, detailQuery.data.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[var(--text-muted)]">Scheduled Slot</div>
                  <div className="text-sm font-semibold text-[var(--text-primary)]">
                    {formatIstDateTime(detailQuery.data.startAt)}
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    Ends {formatIstDateTime(detailQuery.data.endAt)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[var(--text-muted)]">Booking &amp; Payment Status</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <StatusBadge status={detailQuery.data.status} />
                    <StatusBadge status={detailQuery.data.paymentStatus} />
                  </div>
                </div>
                {detailQuery.data.clientNotes && (
                  <div className="sm:col-span-2">
                    <div className="text-xs text-[var(--text-muted)]">Client Intention / Notes</div>
                    <p className="mt-1 text-sm text-[var(--text-primary)]">{detailQuery.data.clientNotes}</p>
                  </div>
                )}
                {detailQuery.data.cancellationReason && (
                  <div className="sm:col-span-2 rounded-lg bg-[#b3261e]/10 p-2.5 text-xs text-[#b3261e] dark:text-[#fca5a5]">
                    Cancellation Reason: {detailQuery.data.cancellationReason}
                  </div>
                )}
              </div>

              {/* Zoom Meeting Box */}
              <Card className="border-[var(--border-gold)]/70">
                <CardHeader>
                  <CardTitle className="text-base">Consultation Zoom Room</CardTitle>
                  <CardDescription>
                    Meeting ID:{" "}
                    <span className="font-mono">{detailQuery.data.zoomMeetingId || "Not provisioned yet"}</span>
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {!detailQuery.data.hasZoomMeeting ? (
                      <Button
                        size="sm"
                        variant="primary"
                        loading={actionBusy}
                        onClick={() => handleCreateBookingZoom(detailQuery.data.id)}
                      >
                        <Video className="h-3.5 w-3.5" />
                        Create Zoom Consultation Room
                      </Button>
                    ) : (
                      <>
                        {detailQuery.data.zoomJoinUrl && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              navigator.clipboard?.writeText(detailQuery.data.zoomJoinUrl!);
                              toast("Client Zoom join link copied.");
                            }}
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Copy Client Join URL
                          </Button>
                        )}
                        {detailQuery.data.status === "CONFIRMED" && (
                          <Button
                            size="sm"
                            variant="gold"
                            loading={actionBusy}
                            onClick={() => handleStartBookingHost(detailQuery.data.id)}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Start Consultation as Host
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                  {hostStartUrl && (
                    <div className="rounded-xl border border-[var(--border-gold)] bg-[var(--brand-lavender)]/45 p-3 text-xs">
                      <div className="font-semibold text-[var(--text-heading)]">
                        Authorized Super Admin Host Link (Never share with clients)
                      </div>
                      <a
                        href={hostStartUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 underline"
                      >
                        Launch Zoom Host Window <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Reschedule Section */}
              <div className="rounded-xl border border-[var(--border-subtle)] p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-[var(--text-heading)]">Reschedule Appointment</h4>
                    <p className="text-xs text-[var(--text-muted)]">
                      Inspect open backend availability slots for this consultation service.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={detailQuery.data.status === "CANCELLED" || detailQuery.data.status === "COMPLETED"}
                    onClick={() => {
                      if (!rescheduleDate) {
                        setRescheduleDate(new Date(Date.now() + 86400_000).toISOString().slice(0, 10));
                      }
                      setRescheduleOpen((prev) => !prev);
                    }}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {rescheduleOpen ? "Hide Slots" : "Choose New Slot"}
                  </Button>
                </div>

                {rescheduleOpen && (
                  <div className="mt-4 space-y-3 border-t border-[var(--border-subtle)] pt-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="resched-date">Target Date (IST)</Label>
                        <Input
                          id="resched-date"
                          type="date"
                          value={rescheduleDate}
                          onChange={(e) => {
                            setRescheduleDate(e.target.value);
                            setSelectedSlot("");
                          }}
                        />
                      </div>
                      <div>
                        <Label htmlFor="resched-reason">Reason (Optional)</Label>
                        <Input
                          id="resched-reason"
                          value={rescheduleReason}
                          onChange={(e) => setRescheduleReason(e.target.value)}
                          placeholder="Mutually agreed rescheduling"
                        />
                      </div>
                    </div>

                    {availabilityQuery.isPending ? (
                      <p className="text-xs text-[var(--text-muted)]">Loading open slots...</p>
                    ) : availabilityQuery.isError ? (
                      <p className="text-xs text-[#b3261e]">{availabilityQuery.error.message}</p>
                    ) : availabilityQuery.data.slots.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">
                        No open consultation slots available on {rescheduleDate}.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {availabilityQuery.data.slots.map((slot) => (
                          <Button
                            key={slot.startAt}
                            type="button"
                            size="sm"
                            variant={selectedSlot === slot.startAt ? "primary" : "outline"}
                            onClick={() => setSelectedSlot(slot.startAt)}
                          >
                            {formatIstDateTime(slot.startAt).replace(" IST", "")}
                          </Button>
                        ))}
                      </div>
                    )}

                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant="gold"
                        disabled={!selectedSlot}
                        loading={actionBusy}
                        onClick={handleConfirmReschedule}
                      >
                        Apply Reschedule
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Payment Orders linked */}
              {detailQuery.data.paymentOrders.length > 0 && (
                <div>
                  <h4 className="mb-2 text-sm font-semibold text-[var(--text-heading)]">
                    Linked Payment Orders
                  </h4>
                  <div className="space-y-2">
                    {detailQuery.data.paymentOrders.map((po) => (
                      <div
                        key={po.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-mono">{po.providerOrderId || po.id}</span> •{" "}
                          {formatCurrencyMinor(po.amountMinor, po.currency)}
                        </div>
                        <StatusBadge status={po.status} />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Status transitions */}
              <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] p-4">
                <Label htmlFor="booking-status-reason">Audit Reason / Admin Note (Optional)</Label>
                <Input
                  id="booking-status-reason"
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder="Optional reason for audit trail..."
                />
                <div className="flex flex-wrap justify-end gap-2">
                  {detailQuery.data.status !== "CONFIRMED" && detailQuery.data.status !== "COMPLETED" && (
                    <Button
                      size="sm"
                      variant="primary"
                      loading={actionBusy}
                      onClick={() => handleStatusChange(detailQuery.data.id, "CONFIRMED")}
                    >
                      Confirm Booking
                    </Button>
                  )}
                  {detailQuery.data.status === "CONFIRMED" && (
                    <Button
                      size="sm"
                      variant="gold"
                      loading={actionBusy}
                      onClick={() => handleStatusChange(detailQuery.data.id, "COMPLETED")}
                    >
                      Mark Completed
                    </Button>
                  )}
                  {detailQuery.data.status !== "CANCELLED" && detailQuery.data.status !== "COMPLETED" && (
                    <Button
                      size="sm"
                      variant="danger"
                      loading={actionBusy}
                      onClick={() => handleStatusChange(detailQuery.data.id, "CANCELLED")}
                    >
                      Cancel Booking
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Create / Edit Consultation Service Dialog */}
      <Dialog open={serviceModalOpen} onOpenChange={setServiceModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingService ? "Edit Consultation Offering" : "New Consultation Offering"}
            </DialogTitle>
            <DialogDescription>
              Configure duration, pricing (INR), and visibility for spiritual consultations.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveService} className="space-y-4">
            <div>
              <Label htmlFor="svc-title">Service Title</Label>
              <Input
                id="svc-title"
                value={svcTitle}
                onChange={(e) => {
                  setSvcTitle(e.target.value);
                  if (!editingService) setSvcSlug(slugify(e.target.value));
                }}
                placeholder="1:1 Angelic Healing & Aura Reading"
                required
              />
            </div>
            {!editingService && (
              <div>
                <Label htmlFor="svc-slug">URL Slug</Label>
                <Input
                  id="svc-slug"
                  value={svcSlug}
                  onChange={(e) => setSvcSlug(e.target.value)}
                  required
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="svc-duration">Duration (Minutes)</Label>
                <Input
                  id="svc-duration"
                  type="number"
                  min={15}
                  max={240}
                  value={svcDuration}
                  onChange={(e) => setSvcDuration(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="svc-price">Price (INR)</Label>
                <Input
                  id="svc-price"
                  type="number"
                  min={0}
                  value={svcPriceInr}
                  onChange={(e) => setSvcPriceInr(e.target.value)}
                />
              </div>
            </div>
            <div>
              <Label htmlFor="svc-type">Session Format</Label>
              <Select
                id="svc-type"
                value={svcType}
                onChange={(e) => setSvcType(e.target.value as "INDIVIDUAL_SESSION" | "GROUP_CONSULTATION")}
              >
                <option value="INDIVIDUAL_SESSION">1:1 Individual Consultation</option>
                <option value="GROUP_CONSULTATION">Group Consultation</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="svc-desc">Description</Label>
              <Textarea
                id="svc-desc"
                rows={3}
                value={svcDesc}
                onChange={(e) => setSvcDesc(e.target.value)}
                required
              />
            </div>
            <div className="flex items-center gap-3">
              <Switch id="svc-active" checked={svcActive} onCheckedChange={setSvcActive} />
              <Label htmlFor="svc-active" className="mb-0 cursor-pointer">
                Active for booking requests
              </Label>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setServiceModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="gold" loading={actionBusy}>
                {editingService ? "Save Offering" : "Create Offering"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
