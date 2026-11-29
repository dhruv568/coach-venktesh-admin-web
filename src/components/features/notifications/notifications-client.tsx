"use client";
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/endpoints";
import { useAdminUi } from "@/components/providers/app-providers";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { ErrorState, PageSkeleton } from "@/components/ui/state-views";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { formatIstDateTime } from "@/lib/utils";
import { campaignCategories, campaignAudiences, notificationApi, type CampaignInput, type CampaignPreview } from "./notification-api";
const label = (value: string) => value.replaceAll("_", " ");
export function NotificationsClient() {
  const { toast, confirm } = useAdminUi();
  const cache = useQueryClient();
  const [form, setForm] = React.useState<CampaignInput>({ category: "GENERAL_ANNOUNCEMENT", audienceType: "ALL_OPTED_IN", title: "", body: "", channelId: "announcements", route: "/home" });
  const [schedule, setSchedule] = React.useState("");
  const [userIds, setUserIds] = React.useState("");
  const [lookup, setLookup] = React.useState("");
  const [preview, setPreview] = React.useState<{ data: CampaignPreview; payload: CampaignInput; key: string } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [selected, setSelected] = React.useState<string | null>(null);
  const overview = useQuery({ queryKey: ["admin", "notifications", "overview"], queryFn: ({ signal }) => adminApi.getNotificationsOverview(signal) });
  const history = useQuery({ queryKey: ["admin", "notifications", "campaigns", page, search, status], queryFn: ({ signal }) => notificationApi.list({ page, search, status }, signal) });
  const detail = useQuery({ queryKey: ["admin", "notifications", selected], queryFn: ({ signal }) => notificationApi.detail(selected!, signal), enabled: !!selected });
  const users = useQuery({ queryKey: ["admin", "notification-users", lookup], queryFn: ({ signal }) => adminApi.listUsers({ page: 1, pageSize: 10, search: lookup, status: "ACTIVE" }, signal), enabled: form.audienceType === "SELECTED_USERS" && lookup.length >= 2 });
  const update = (patch: Partial<CampaignInput>) => { setForm({ ...form, ...patch }); setPreview(null); };
  const refresh = () => cache.invalidateQueries({ queryKey: ["admin", "notifications"] });
  async function prepare(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setPreview(null);
    try {
      const entityType = form.audienceType === "COURSE_ENROLLED" ? "COURSE" : form.audienceType.startsWith("LIVE_SESSION") ? "LIVE_SESSION" : form.audienceType === "BOOKING_OWNER" ? "BOOKING" : undefined;
      const payload: CampaignInput = { ...form, title: form.title.trim(), body: form.body.trim(), entityType, entityId: entityType ? form.entityId : undefined, userIds: form.audienceType === "SELECTED_USERS" ? [...new Set(userIds.split(/[\s,]+/).filter(Boolean))] : undefined, scheduledFor: schedule ? new Date(schedule).toISOString() : undefined };
      if (schedule && new Date(schedule).getTime() <= Date.now()) throw new Error("Choose a future schedule time.");
      const data = await notificationApi.preview(payload);
      setPreview({ data, payload, key: crypto.randomUUID() });
    } catch (e) { toast(e instanceof Error ? e.message : "Preview failed", "error"); } finally { setBusy(false); }
  }
  async function send() {
    if (!preview || busy) return;
    if (!await confirm({ title: preview.payload.scheduledFor ? "Schedule notification?" : "Send notification?", description: `This will notify ${preview.data.targetUserCount} users across ${preview.data.targetDeviceCount} eligible devices. Review the audience and message before confirming.`, confirmLabel: "Confirm campaign" })) return;
    setBusy(true);
    try { await notificationApi.create(preview.payload, preview.key); setPreview(null); toast("Campaign accepted by the backend. Check history for dispatch status."); await refresh(); }
    catch (e) { toast(e instanceof Error ? e.message : "Campaign failed", "error"); } finally { setBusy(false); }
  }
  async function act(id: string, action: "cancel" | "retry") {
    if (!await confirm({ title: `${action === "cancel" ? "Cancel" : "Retry"} campaign?`, description: action === "retry" ? "Only eligible failed or pending deliveries will be retried. This may send real notifications." : "Pending campaign jobs will be cancelled.", destructive: action === "cancel" })) return;
    setBusy(true); try { await notificationApi.action(id, action); toast("Campaign updated."); await refresh(); } catch (e) { toast(e instanceof Error ? e.message : "Action failed", "error"); } finally { setBusy(false); }
  }
  if (overview.isPending) return <PageSkeleton />;
  if (overview.isError) return <ErrorState message={overview.error.message} onRetry={() => overview.refetch()} />;
  return <div className="space-y-6">
    <div><h1 className="font-display text-3xl font-bold">Firebase Notification Centre</h1><p className="mt-2 text-sm">Preview audiences, schedule announcements and inspect actual campaign results.</p></div>
    <Card><CardContent className="space-y-2 pt-5"><StatusBadge status={overview.data.firebase.status} /><p>{overview.data.firebase.summary}</p>{!overview.data.deliverySupported && overview.data.deliveryBlockerReason && overview.data.deliveryBlockerReason !== overview.data.firebase.summary && <p role="status">{overview.data.deliveryBlockerReason}</p>}<p className="text-sm">Provider acceptance is not confirmed device delivery. Keep notification copy appropriate for a public lock screen.</p></CardContent></Card>
    <Card><CardHeader><CardTitle>Compose campaign</CardTitle></CardHeader><CardContent><form onSubmit={prepare} className="grid gap-4 md:grid-cols-2">
      <div><Label htmlFor="category">Category</Label><Select id="category" value={form.category} onChange={e => update({ category: e.target.value })}>{campaignCategories.map(v => <option key={v}>{v}</option>)}</Select></div>
      <div><Label htmlFor="audience">Audience</Label><Select id="audience" value={form.audienceType} onChange={e => update({ audienceType: e.target.value, entityId: "" })}>{campaignAudiences.map(v => <option key={v}>{v}</option>)}</Select></div>
      {!["ALL_OPTED_IN", "SELECTED_USERS"].includes(form.audienceType) && <div className="md:col-span-2"><Label htmlFor="entity">Target {form.audienceType === "COURSE_ENROLLED" ? "course" : form.audienceType === "BOOKING_OWNER" ? "booking" : "live session"} UUID</Label><Input id="entity" required value={form.entityId || ""} onChange={e => update({ entityId: e.target.value })} /></div>}
      {form.audienceType === "SELECTED_USERS" && <div className="space-y-2 md:col-span-2"><Label htmlFor="user-lookup">Find active users</Label><Input id="user-lookup" value={lookup} onChange={e => setLookup(e.target.value)} placeholder="Search at least two characters" />{users.isError && <p role="alert">{users.error.message}</p>}{users.data?.items.map(u => <Button key={u.id} type="button" variant="outline" onClick={() => { setUserIds(prev => [...new Set([...prev.split(/[\s,]+/).filter(Boolean), u.id])].join(", ")); setPreview(null); }}>{u.name} · {u.phoneMasked}</Button>)}<Label htmlFor="user-ids">Selected user UUIDs (comma separated, maximum 500)</Label><Textarea id="user-ids" required value={userIds} onChange={e => { setUserIds(e.target.value); setPreview(null); }} /></div>}
      <div className="md:col-span-2"><Label htmlFor="title">Title</Label><Input id="title" required minLength={2} maxLength={120} value={form.title} onChange={e => update({ title: e.target.value })} /></div>
      <div className="md:col-span-2"><Label htmlFor="body">Message</Label><Textarea id="body" required minLength={2} maxLength={500} value={form.body} onChange={e => update({ body: e.target.value })} /></div>
      <div><Label htmlFor="channel">Channel</Label><Select id="channel" value={form.channelId} onChange={e => update({ channelId: e.target.value })}>{["announcements", "courses", "live_classes", "bookings"].map(v => <option key={v}>{v}</option>)}</Select></div>
      <div><Label htmlFor="route">Internal app route</Label><Input id="route" pattern="/[a-zA-Z0-9\\/_-]*" maxLength={200} value={form.route} onChange={e => update({ route: e.target.value })} /></div>
      <div><Label htmlFor="schedule">Schedule (your browser time zone; blank sends immediately)</Label><Input id="schedule" type="datetime-local" value={schedule} onChange={e => { setSchedule(e.target.value); setPreview(null); }} /></div>
      <div className="flex items-end"><Button type="submit" loading={busy}>Preview actual audience</Button></div>
    </form>{preview && <div className="mt-5 space-y-3 rounded-xl border p-4" role="status"><h3 className="font-semibold">{preview.payload.title}</h3><p className="whitespace-pre-wrap">{preview.payload.body}</p><p>{preview.data.entitySummary}</p><p>{preview.data.targetUserCount} users · {preview.data.targetDeviceCount} devices</p><p>{preview.data.firebaseSummary}</p><Button disabled={busy || !preview.data.firebaseReady || preview.data.targetDeviceCount === 0} onClick={send}>{preview.payload.scheduledFor ? "Schedule campaign" : "Send campaign"}</Button></div>}</CardContent></Card>
    <Card><CardHeader><CardTitle>Campaign history</CardTitle></CardHeader><CardContent className="space-y-4"><div className="flex flex-col gap-3 sm:flex-row"><Input aria-label="Search campaigns" placeholder="Search campaigns" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /><Select aria-label="Campaign status" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option>{["SCHEDULED", "QUEUED", "DISPATCHING", "COMPLETED", "PARTIALLY_FAILED", "FAILED", "CANCELLED"].map(v => <option key={v}>{v}</option>)}</Select><Button variant="outline" onClick={refresh}>Refresh</Button></div>
      {history.isPending ? <p>Loading campaigns…</p> : history.isError ? <ErrorState message={history.error.message} onRetry={() => history.refetch()} /> : <><div className="space-y-3">{history.data.items.length === 0 && <p>No campaigns match these filters.</p>}{history.data.items.map(c => <article key={c.id} className="flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row"><div><h3 className="font-semibold">{c.title}</h3><StatusBadge status={c.status} /><p className="text-sm">{label(c.audienceType)} · {c.targetUserCount} users · {c.acceptedCount} provider accepted · {c.failedCount} failed</p><p className="text-sm">{formatIstDateTime(c.scheduledFor || c.createdAt)}</p></div><div className="flex flex-wrap items-center gap-2"><Button variant="outline" onClick={() => setSelected(c.id)}>Details</Button>{["SCHEDULED", "QUEUED"].includes(c.status) && <Button disabled={busy} variant="outline" onClick={() => act(c.id, "cancel")}>Cancel</Button>}{["FAILED", "PARTIALLY_FAILED"].includes(c.status) && <Button disabled={busy} onClick={() => act(c.id, "retry")}>Retry eligible</Button>}</div></article>)}</div><div className="flex items-center gap-3"><Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button><span>Page {page} · {history.data.total} campaigns</span><Button variant="outline" disabled={page * 20 >= history.data.total} onClick={() => setPage(page + 1)}>Next</Button></div></>}
    </CardContent></Card>
    <Card><CardHeader><CardTitle>Automatic notification hooks and reminders</CardTitle></CardHeader><CardContent className="space-y-4"><p className="text-sm">{overview.data.audienceStats.totalActiveUsers} active users · {overview.data.audienceStats.optInUsers} opted in</p><h3 className="font-semibold">Recent hook events</h3>{overview.data.hookEvents.length === 0 && <p>No hook events.</p>}{overview.data.hookEvents.map(event => <div key={event.id} className="rounded-lg border p-3"><p>{event.title}</p><p className="text-sm">{event.hookType} · {formatIstDateTime(event.createdAt)}</p><StatusBadge status={event.status} /></div>)}<h3 className="font-semibold">Scheduled student reminders</h3>{overview.data.scheduledReminders.length === 0 && <p>No scheduled student reminders.</p>}{overview.data.scheduledReminders.map(reminder => <div key={reminder.id} className="rounded-lg border p-3"><p>{reminder.recipient.name} · {reminder.recipient.phoneMasked}</p><p className="text-sm">{reminder.entityType} · {formatIstDateTime(reminder.scheduledFor)}</p><StatusBadge status={reminder.status} /></div>)}</CardContent></Card>
    <Dialog open={!!selected} onOpenChange={open => !open && setSelected(null)}><DialogContent className="max-h-[85dvh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>Campaign details</DialogTitle><DialogDescription>Backend results; provider acceptance does not confirm device receipt.</DialogDescription></DialogHeader>{detail.isPending ? <p>Loading…</p> : detail.isError ? <ErrorState message={detail.error.message} onRetry={() => detail.refetch()} /> : detail.data && <div className="space-y-3"><h3>{detail.data.title}</h3><p className="whitespace-pre-wrap">{detail.data.body}</p><StatusBadge status={detail.data.status} />{detail.data.lastErrorSummary && <p role="alert">{detail.data.lastErrorSummary}</p>}<h4 className="font-semibold">Recent jobs</h4>{detail.data.jobs.map(j => <p key={j.id}>{j.status} · attempts {j.attemptCount ?? "unavailable"}</p>)}<h4 className="font-semibold">Latest recipient results (up to 100)</h4>{detail.data.deliveries.map(d => <div key={d.id} className="rounded-lg border p-3"><p>{d.recipientName} · {d.recipientPhoneMasked} · {d.platform}</p><p>{d.status} · Provider accepted: {d.providerAccepted ? "yes" : "no"} · Device receipt: {d.deliveryConfirmed ? "confirmed" : "unconfirmed"}</p></div>)}</div>}</DialogContent></Dialog>
  </div>;
}
