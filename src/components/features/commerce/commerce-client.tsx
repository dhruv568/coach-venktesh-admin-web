"use client";
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { PageSkeleton } from '@/components/ui/state-views';

type Product = { purchaseKind: string; id: string; provider: string; productId: string; courseId: string | null; liveSessionId: string | null; amountMinor: number; currency: string; active: boolean };
type Order = { id: string; titleSnapshot: string | null; userId: string; purpose: string; status: string; paymentStatus?: string; currency: string; amountMinor: number; receipt: { number: string } | null; transactions: { refunds: { status: string; amountMinor: number }[] }[] };
type Metrics = { coursePurchases: number; enrollments: number; enrolledStudents: number; bookings: number; pendingVerification: number; revenue: { purpose: string; currency: string; _sum: { amountMinor: number | null } }[]; sessions: { id: string; title: string; confirmed: number; reserved: number; available: number }[] };
export function CommerceClient() {
  const cache = useQueryClient();
  const [search, setSearch] = useState(''), [purpose, setPurpose] = useState(''), [status, setStatus] = useState('');
  const [page, setPage] = useState(1), [message, setMessage] = useState(''), [saving, setSaving] = useState(false);
  const [purchaseKind, setPurchaseKind] = useState('CONSUMABLE');
  const [provider, setProvider] = useState('google-play'), [productId, setProductId] = useState(''), [target, setTarget] = useState('courseId'), [targetId, setTargetId] = useState('');
  const [amount, setAmount] = useState(''), [currency, setCurrency] = useState('INR'), [active, setActive] = useState(false);
  const metrics = useQuery({ queryKey: ['commerce', 'metrics'], queryFn: () => apiRequest<Metrics>('/api/admin/commerce/metrics') });
  const products = useQuery({ queryKey: ['commerce', 'products'], queryFn: () => apiRequest<Product[]>('/api/admin/commerce/products') });
  const orders = useQuery({ queryKey: ['commerce', 'orders', search, purpose, status, page], queryFn: () => apiRequest<{ items: Order[]; total: number }>(`/api/admin/commerce/orders?${new URLSearchParams({ page: String(page), ...(search ? { search } : {}), ...(purpose ? { purpose } : {}), ...(status ? { status } : {}) })}`) });
  async function save(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setMessage('');
    try { await apiRequest('/api/admin/commerce/products', { method: 'POST', body: { purchaseKind, provider, productId, [target]: targetId, amountMinor: Number(amount), currency, active } }); await cache.invalidateQueries({ queryKey: ['commerce'] }); setMessage('Billing product saved. Store verification must be configured separately before checkout is available.'); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Could not save product'); }
    finally { setSaving(false); }
  }
  if (metrics.isLoading) return <PageSkeleton />;
  return <div className="space-y-6">
    <div><h1 className="text-2xl font-semibold">Commerce</h1><p>Verified purchases, seat availability and store product configuration.</p></div>
    {(metrics.isError || products.isError || orders.isError) && <p role="alert">Could not load commerce data. <button onClick={() => cache.invalidateQueries({ queryKey: ['commerce'] })}>Retry</button></p>}
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{metrics.data && Object.entries({ 'Course purchases': metrics.data.coursePurchases, 'Enrolled students': metrics.data.enrolledStudents, 'Live registrations': metrics.data.bookings, 'Pending verification': metrics.data.pendingVerification }).map(([label, value]) => <Card key={label}><CardHeader><CardTitle>{label}</CardTitle></CardHeader><CardContent className="text-3xl">{value}</CardContent></Card>)}</div>
    <Card><CardHeader><CardTitle>Verified revenue by category</CardTitle></CardHeader><CardContent>{metrics.data?.revenue.length === 0 && <p>No verified revenue.</p>}{metrics.data?.revenue.map(r => <p key={`${r.purpose}-${r.currency}`}>{r.purpose}: {r.currency} {((r._sum.amountMinor ?? 0) / 100).toFixed(2)}</p>)}<p className="text-sm">Only verified, fulfilled purchases. Pending and reconciliation items are excluded. Currencies are reported separately.</p></CardContent></Card>
    <Card><CardHeader><CardTitle>Live class seats</CardTitle></CardHeader><CardContent>{metrics.data?.sessions.map(s => <p key={s.id}>{s.title}: {s.available} available · {s.reserved} reserved · {s.confirmed} confirmed</p>)}</CardContent></Card>
    <Card><CardHeader><CardTitle>Store product configuration</CardTitle></CardHeader><CardContent>
      <p className="mb-4">Google Play and Apple App Store billing remain disabled for direct Android APK distribution (which uses Razorpay checkout directly from course and live-class prices). Configure store SKUs here only when activating Play Store or App Store distribution.</p>
      <form onSubmit={save} className="grid gap-3 md:grid-cols-2">
        <label>Purchase kind<Select value={purchaseKind} onChange={e => setPurchaseKind(e.target.value)}><option value="CONSUMABLE">Time-limited access / live seat</option><option value="NON_CONSUMABLE">Permanent course access</option></Select></label>
        <label>Platform<Select value={provider} onChange={e => setProvider(e.target.value)}><option value="google-play">Google Play</option><option value="apple">Apple</option></Select></label>
        <label>Store product identifier<Input required value={productId} onChange={e => setProductId(e.target.value)} /></label>
        <label>Purchase type<Select value={target} onChange={e => setTarget(e.target.value)}><option value="courseId">Course</option><option value="liveSessionId">Live class</option></Select></label>
        <label>Course or class ID<Input required value={targetId} onChange={e => setTargetId(e.target.value)} /></label>
        <label>Price in minor units<Input required type="number" min="1" step="1" value={amount} onChange={e => setAmount(e.target.value)} /></label>
        <label>Currency<Input required pattern="[A-Z]{3}" value={currency} onChange={e => setCurrency(e.target.value)} /></label>
        <label><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} /> Offer enabled</label>
        <Button disabled={saving} type="submit">{saving ? 'Saving…' : 'Save product'}</Button>
      </form><p role="status">{message}</p>
      <div className="mt-4 space-y-2">{products.data?.map(p => <button key={p.id} className="block text-left underline" onClick={() => { setPurchaseKind(p.purchaseKind); setProvider(p.provider); setProductId(p.productId); setTarget(p.courseId ? 'courseId' : 'liveSessionId'); setTargetId(p.courseId ?? p.liveSessionId ?? ''); setAmount(String(p.amountMinor)); setCurrency(p.currency); setActive(p.active); }}>{p.provider} · {p.productId} · {p.active ? 'Enabled' : 'Disabled'}</button>)}</div>
    </CardContent></Card>
    <Card><CardHeader><CardTitle>Purchase ledger</CardTitle></CardHeader><CardContent>
      <div className="mb-4 flex flex-wrap gap-3"><Input aria-label="Search purchases" placeholder="Title, receipt or payment reference" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /><Select aria-label="Purchase category" value={purpose} onChange={e => { setPurpose(e.target.value); setPage(1); }}><option value="">All categories</option>{['COURSE', 'LIVE_SESSION', 'BOOKING'].map(v => <option key={v}>{v}</option>)}</Select><Select aria-label="Payment status" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option>{['PENDING', 'CAPTURED', 'FAILED', 'RECONCILIATION_REQUIRED'].map(v => <option key={v}>{v}</option>)}</Select></div>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['Purchase', 'Customer ID', 'Amount', 'Status / refunds', 'Receipt'].map(v => <th className="p-2" key={v}>{v}</th>)}</tr></thead><tbody>{orders.data?.items.map(o => <tr key={o.id} className="border-t"><td className="p-2">{o.titleSnapshot ?? o.purpose}</td><td className="p-2">{o.userId}</td><td className="p-2">{o.currency} {(o.amountMinor/100).toFixed(2)}</td><td className="p-2">{o.paymentStatus ?? o.status}{o.transactions.flatMap(t => t.refunds).map((r, i) => <p key={i}>Refund: {r.status} ({(r.amountMinor/100).toFixed(2)})</p>)}</td><td className="p-2">{o.receipt && <a className="underline" href={`/api/admin/commerce/orders/${o.id}/receipt.pdf`}>Download {o.receipt.number}</a>}</td></tr>)}</tbody></table></div>
      {orders.data?.items.length === 0 && <p>No matching purchases.</p>}
      <div className="mt-4 flex gap-3"><Button disabled={page === 1} onClick={() => setPage(page-1)}>Previous</Button><span>Page {page}</span><Button disabled={page*25 >= (orders.data?.total ?? 0)} onClick={() => setPage(page+1)}>Next</Button></div>
    </CardContent></Card>
  </div>;
}

export function CommerceDashboardMetrics() {
  const query = useQuery({ queryKey: ['commerce', 'metrics'], queryFn: () => apiRequest<Metrics>('/api/admin/commerce/metrics') });
  if (!query.data) return query.isError ? <p role="status">Commerce metrics unavailable.</p> : null;
  const m = query.data;
  const seats = m.sessions.reduce((sum, s) => ({ available: sum.available + s.available, confirmed: sum.confirmed + s.confirmed, reserved: sum.reserved + s.reserved }), { available: 0, confirmed: 0, reserved: 0 });
  return <Card><CardHeader><CardTitle>Commerce overview</CardTitle></CardHeader><CardContent className="space-y-2"><p>{m.coursePurchases} course purchases · {m.enrolledStudents} enrolled students · {m.bookings} live registrations</p><p>{seats.available} available seats · {seats.confirmed} confirmed · {seats.reserved} reserved</p><p>{m.pendingVerification} purchases awaiting verification</p>{m.revenue.map(r => <p key={`${r.purpose}-${r.currency}`}>Verified {r.purpose}: {r.currency} {((r._sum.amountMinor ?? 0) / 100).toFixed(2)}</p>)}<a className="underline" href="/commerce">View commerce ledger</a></CardContent></Card>;
}
