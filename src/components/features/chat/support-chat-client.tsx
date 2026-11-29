"use client";

import * as React from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest, buildQuery } from "@/lib/api/client";
import { useAdminUi } from "@/components/providers/app-providers";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/state-views";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatIstDateTime } from "@/lib/utils";

type Conversation = { id: string; studentName: string; studentPhoneMasked: string; status: string; assignedAdminId: string | null; assignedAdminName: string | null; adminUnreadCount: number; lastMessagePreview: string | null; lastMessageAt: string | null; isBlockedByStudent: boolean };
type Detail = Omit<Conversation, "studentName" | "studentPhoneMasked"> & { student: { name: string; phoneMasked: string; emailMasked: string | null; status: string } };
export type ChatMessage = { id: string; clientMessageId: string; senderRole: string; senderName: string; textContent: string | null; messageType: string; createdAt: string; deliveredAt: string | null; readAt: string | null };
type MessagePage = { items: ChatMessage[]; nextCursor: string | null; hasMore: boolean };
type Report = { id: string; conversationId: string; reporterName: string; reason: string; details: string | null; status: string; moderationNotes: string | null; createdAt: string; messageId: string | null };
type Page<T> = { items: T[]; total: number };
const statuses = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];
const reportStatuses = ["OPEN", "UNDER_REVIEW", "ACTION_TAKEN", "DISMISSED"];
const base = "/api/admin/chat";
const err = (error: unknown) => error instanceof Error ? error.message : "Request failed. Please retry.";
export function messageReceipt(message: ChatMessage) { return message.readAt ? "Read" : message.deliveredAt ? "Delivered" : "Sent"; }

export function SupportChatClient() {
  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [unread, setUnread] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const [selected, setSelected] = React.useState<string | null>(null);
  React.useEffect(() => { const timer = setTimeout(() => { setDebouncedSearch(search.trim()); setPage(1); }, 300); return () => clearTimeout(timer); }, [search]);
  const inbox = useQuery({ queryKey: ["chat", "inbox", debouncedSearch, status, unread, page], queryFn: ({ signal }) => apiRequest<Page<Conversation> & { totalUnreadConversations: number }>(`${base}/conversations${buildQuery({ search: debouncedSearch, status, unreadOnly: unread || undefined, page, pageSize: 20 })}`, { signal }), refetchInterval: (q) => q.state.error ? false : 5000, retry: false });
  return <div className="space-y-5">
    <div><h1 className="font-display text-3xl font-bold text-[var(--text-heading)]">Student Support Chat</h1><p className="mt-2 text-sm text-[var(--text-muted)]">Private, auditable student support. Updates refresh every 5 seconds while this page is active. Typing indicators are unavailable with polling.</p></div>
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(260px,340px)_minmax(0,1fr)]">
      <Card><CardContent className="space-y-3 p-4">
        <Input aria-label="Search conversations" placeholder="Search student name, phone or email" maxLength={100} value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select aria-label="Conversation status filter" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option>{statuses.map(s => <option key={s}>{s}</option>)}</Select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={unread} onChange={(e) => { setUnread(e.target.checked); setPage(1); }} />Unread only</label>
        <p className="text-xs text-[var(--text-muted)]">{inbox.data ? `${inbox.data.totalUnreadConversations} unread conversations` : "Loading inbox…"}</p>
        {inbox.isError && <ErrorState message={err(inbox.error)} onRetry={() => void inbox.refetch()} />}
        {inbox.data?.items.length === 0 && <p className="py-8 text-center text-sm">No matching conversations.</p>}
        <div className="max-h-[580px] space-y-2 overflow-y-auto">{inbox.data?.items.map(c => <button key={c.id} onClick={() => setSelected(c.id)} aria-pressed={selected === c.id} className={`w-full rounded-xl border p-3 text-left transition-colors ${selected === c.id ? "border-[#D8A83E] bg-[#D8A83E]/10" : "border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]"}`}>
          <div className="flex items-center justify-between gap-2"><span className="font-semibold">{c.studentName}</span>{c.adminUnreadCount > 0 && <span aria-label={`${c.adminUnreadCount} unread messages`} className="rounded-full bg-[#42144F] px-2 py-0.5 text-xs text-white">{c.adminUnreadCount}</span>}</div>
          <p className="my-1 line-clamp-2 break-words text-sm text-[var(--text-muted)]">{c.lastMessagePreview || "No messages yet"}</p><div className="flex flex-wrap items-center justify-between gap-2 text-[10px]"><StatusBadge status={c.status} /><span>{c.lastMessageAt ? formatIstDateTime(c.lastMessageAt) : ""}</span></div>
        </button>)}</div>
        <div className="flex items-center justify-between gap-2"><Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button><span className="text-xs">Page {page}</span><Button size="sm" variant="outline" disabled={!inbox.data || page * 20 >= inbox.data.total} onClick={() => setPage(p => p + 1)}>Next</Button></div>
      </CardContent></Card>
      {selected ? <ConversationPanel key={selected} id={selected} /> : <EmptyState title="Select a conversation" message="Choose a student to view message history and provide support." />}
    </div>
    <ReportsPanel onOpen={setSelected} />
  </div>;
}

function ConversationPanel({ id }: { id: string }) {
  const { toast, confirm } = useAdminUi();
  const client = useQueryClient();
  const [text, setText] = React.useState("");
  const [pending, setPending] = React.useState<{ text: string; clientMessageId: string } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [assignee, setAssignee] = React.useState("");
  const [reason, setReason] = React.useState("");
  const detail = useQuery({ queryKey: ["chat", "detail", id], queryFn: ({ signal }) => apiRequest<Detail>(`${base}/conversations/${id}`, { signal }), refetchInterval: (q) => q.state.error ? false : 5000, retry: false });
  const history = useInfiniteQuery({ queryKey: ["chat", "messages", id], initialPageParam: "", queryFn: ({ pageParam, signal }) => apiRequest<MessagePage>(`${base}/conversations/${id}/messages${buildQuery({ cursor: pageParam || undefined, limit: 30 })}`, { signal }), getNextPageParam: (last) => last.nextCursor || undefined, refetchInterval: (q) => q.state.error ? false : 5000, retry: false });
  const messages = Array.from(new Map((history.data?.pages.flatMap(p => p.items) || []).map(m => [m.id, m])).values()).sort((a,b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const refresh = () => client.invalidateQueries({ queryKey: ["chat"] });
  const send = async () => {
    const payload = pending ?? { text: text.trim(), clientMessageId: crypto.randomUUID() };
    if (!payload.text || busy) return;
    setPending(payload); setBusy(true); setFailed(false);
    try { await apiRequest(`${base}/conversations/${id}/messages`, { method: "POST", body: { ...payload, messageType: "TEXT" } }); setText(""); setPending(null); toast("Reply sent.", "success"); await refresh(); }
    catch (e) { setFailed(true); toast(err(e), "error"); } finally { setBusy(false); }
  };
  const update = async (body: Record<string, unknown>) => {
    if (!await confirm({ title: "Update support conversation?", description: "This change is recorded in the audit log.", confirmLabel: "Update conversation" })) return;
    setBusy(true); try { await apiRequest(`${base}/conversations/${id}/status`, { method: "PATCH", body: { ...body, reason: reason.trim() || undefined }, confirm: true }); toast("Conversation updated.", "success"); await refresh(); } catch(e) { toast(err(e), "error"); } finally { setBusy(false); }
  };
  const markRead = async () => { setBusy(true); try { await apiRequest(`${base}/conversations/${id}/read`, { method: "POST" }); await refresh(); toast("Conversation marked as read.", "success"); } catch(e) { toast(err(e), "error"); } finally { setBusy(false); } };
  return <Card className="min-w-0"><CardContent className="space-y-4 p-4 sm:p-5">
    {detail.isError && <ErrorState message={err(detail.error)} onRetry={() => void detail.refetch()} />}
    {!detail.data && !detail.isError && <p role="status">Loading conversation…</p>}
    {detail.data && <><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-semibold">{detail.data.student.name}</h2><p className="text-xs text-[var(--text-muted)]">{detail.data.student.phoneMasked} · {detail.data.student.emailMasked}</p><p className="mt-1 text-xs">Assigned to {detail.data.assignedAdminName || detail.data.assignedAdminId || "unassigned"}</p></div><Button size="sm" variant="outline" disabled={busy || !detail.data.adminUnreadCount || !history.data || history.isError} onClick={() => void markRead()}>Mark as read ({detail.data.adminUnreadCount})</Button></div>
    <div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="chat-status">Conversation status</Label><Select id="chat-status" value={detail.data.status} disabled={busy} onChange={e => void update({ status: e.target.value })}>{statuses.map(s => <option key={s}>{s}</option>)}</Select></div><div><Label htmlFor="chat-reason">Audit reason (optional)</Label><Input id="chat-reason" maxLength={300} value={reason} onChange={e => setReason(e.target.value)} /></div></div>
    <form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); void update({ assignedAdminId: assignee.trim() || null }); }}><div className="min-w-0 flex-1"><Label htmlFor="chat-assignee">Assign active Super Admin ID (empty to unassign)</Label><Input id="chat-assignee" placeholder="Super Admin UUID" value={assignee} onChange={e => setAssignee(e.target.value)} pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}" /></div><Button type="submit" variant="outline" disabled={busy}>Save assignment</Button></form>
    {detail.data.isBlockedByStudent && <p role="status" className="text-sm text-amber-700">The student has blocked this conversation. Replies are disabled.</p>}
    </>}
    {history.isError && <ErrorState message={err(history.error)} onRetry={() => void history.refetch()} />}
    <div aria-label="Message history" className="h-[420px] space-y-3 overflow-y-auto rounded-xl border border-[var(--border-subtle)] p-3">
      {history.hasNextPage && <Button size="sm" variant="outline" loading={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>Load older messages</Button>}
      {history.isPending && <p role="status">Loading messages…</p>}
      {!history.isPending && !messages.length && !history.isError && <p className="text-center text-sm">No messages yet.</p>}
      {messages.map(m => <article key={m.id} className={`max-w-[92%] rounded-xl p-3 sm:max-w-[80%] ${m.senderRole === "SUPPORT_ADMIN" ? "ml-auto bg-[#42144F] text-white" : "mr-auto bg-[var(--bg-surface)] border border-[var(--border-subtle)]"}`}><p className="mb-1 text-xs font-semibold">{m.senderName}</p><p className="whitespace-pre-wrap break-words text-sm">{m.textContent || "Attachment unavailable: secure storage is not configured."}</p><p className="mt-2 text-[10px] opacity-75">{formatIstDateTime(m.createdAt)}{m.senderRole === "SUPPORT_ADMIN" && ` · ${messageReceipt(m)}`}</p></article>)}
    </div>
    <form onSubmit={e => { e.preventDefault(); void send(); }} className="space-y-3"><Label htmlFor="chat-reply">Support reply</Label><Textarea id="chat-reply" maxLength={2000} value={text} disabled={busy || !!pending} onChange={e => setText(e.target.value)} placeholder="Write a professional, supportive reply…" /><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-[var(--text-muted)]">{text.length}/2000 · Attachments and voice disabled</span><Button type="submit" loading={busy} disabled={!detail.data || detail.isError || detail.data.isBlockedByStudent || detail.data.status === "CLOSED" || (!text.trim() && !pending)}>{failed ? "Retry failed reply" : "Send reply"}</Button></div>{failed && <p role="alert" className="text-sm text-red-700">Reply was not confirmed. Retry uses the same message ID to prevent duplicates.</p>}</form>
    {detail.data?.status === "CLOSED" && <p className="text-sm">Reopen the conversation before replying.</p>}
    <p className="text-xs text-[var(--text-muted)]">Keep communication professional and age appropriate. Do not request passwords, payment credentials or unnecessary personal information. Read and delivery labels reflect backend receipts.</p>
  </CardContent></Card>;
}

function ReportsPanel({ onOpen }: { onOpen: (id: string) => void }) {
  const [status, setStatus] = React.useState("OPEN");
  const [page, setPage] = React.useState(1);
  const reports = useQuery({ queryKey: ["chat", "reports", status, page], queryFn: ({ signal }) => apiRequest<Page<Report>>(`${base}/reports${buildQuery({ status, page, pageSize: 10 })}`, { signal }), retry: false });
  return <Card><CardContent className="space-y-4 p-5"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-display text-xl font-semibold">Reports &amp; moderation</h2><Select className="sm:max-w-56" aria-label="Report status filter" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="">All report statuses</option>{reportStatuses.map(s => <option key={s}>{s}</option>)}</Select></div>
    <p className="text-xs text-[var(--text-muted)]">Review student-submitted reports. Creating reports or blocking students through admin chat is not supported by the backend.</p>
    {reports.isPending && <p role="status">Loading reports…</p>}{reports.isError && <ErrorState message={err(reports.error)} onRetry={() => void reports.refetch()} />}{reports.data?.items.length === 0 && <p className="text-sm">No matching reports.</p>}
    {reports.data?.items.map(r => <ReportRow key={`${r.id}:${r.status}:${r.moderationNotes}`} report={r} onOpen={onOpen} />)}
    <div className="flex items-center gap-3"><Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous reports</Button><span className="text-xs">Page {page}</span><Button size="sm" variant="outline" disabled={!reports.data || page * 10 >= reports.data.total} onClick={() => setPage(p => p + 1)}>Next reports</Button></div>
  </CardContent></Card>;
}

function ReportRow({ report, onOpen }: { report: Report; onOpen: (id: string) => void }) {
  const { toast, confirm } = useAdminUi(); const client = useQueryClient();
  const [status, setStatus] = React.useState(report.status); const [notes, setNotes] = React.useState(report.moderationNotes || ""); const [busy, setBusy] = React.useState(false);
  const save = async () => { if (!await confirm({ title: "Save moderation review?", description: "Your review and notes are recorded in the audit log.", confirmLabel: "Save review" })) return; setBusy(true); try { await apiRequest(`${base}/reports/${report.id}`, { method: "PATCH", body: { status, moderationNotes: notes.trim() }, confirm: true }); toast("Review saved.", "success"); await client.invalidateQueries({ queryKey: ["chat"] }); } catch(e) { toast(err(e), "error"); } finally { setBusy(false); } };
  return <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] p-4"><div className="flex flex-wrap justify-between gap-2"><p className="font-semibold">{report.reason} · {report.reporterName}</p><Button size="sm" variant="outline" onClick={() => { onOpen(report.conversationId); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Open conversation</Button></div><p className="whitespace-pre-wrap break-words text-sm">{report.details || "No additional details."}</p><p className="text-xs text-[var(--text-muted)]">{formatIstDateTime(report.createdAt)}{report.messageId ? ` · Message ${report.messageId}` : ""}</p><div className="grid items-end gap-3 sm:grid-cols-[180px_1fr_auto]"><div><Label htmlFor={`report-${report.id}`}>Review status</Label><Select id={`report-${report.id}`} value={status} onChange={e => setStatus(e.target.value)}>{reportStatuses.map(s => <option key={s}>{s}</option>)}</Select></div><div><Label htmlFor={`notes-${report.id}`}>Moderation notes</Label><Input id={`notes-${report.id}`} maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)} /></div><Button loading={busy} onClick={() => void save()}>Save review</Button></div></div>;
}
