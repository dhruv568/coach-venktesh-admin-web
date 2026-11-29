"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api/client";
import { adminApi } from "@/lib/api/endpoints";
import { useAdminUi } from "@/components/providers/app-providers";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { ErrorState, PageSkeleton } from "@/components/ui/state-views";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { type Homepage, type Section, type Banner, sectionPayload, validateSection, validHttps } from "./homepage-model";

const sections: [Section, string][] = [["banners", "Banners"], ["categories", "Categories"], ["featured-courses", "Featured courses"], ["testimonials", "Testimonials"], ["social-links", "Social links"]];
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1 text-xs font-semibold"><span>{label}</span>{children}</label>;
}
function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />{label}</label>;
}
function ImagePreview({ src, ratio = 1.8 }: { src?: string | null; ratio?: number | null }) {
  if (!src || !validHttps(src)) return <p className="rounded-xl bg-[var(--bg-muted)] p-4 text-xs">Add a validated HTTPS image reference to preview.</p>;
  // Arbitrary approved HTTPS references are intentional; no Next image proxy or simulated upload.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="Content image preview" referrerPolicy="no-referrer" className="w-full rounded-xl object-cover" style={{ aspectRatio: ratio ?? 1.8 }} />;
}
function localDate(value?: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return "";
  const d = new Date(value); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function isoDate(value: string) { return value ? new Date(value).toISOString() : null; }
function move<T>(items: T[], index: number, direction: number): T[] {
  const result = [...items]; const next = index + direction;
  if (next < 0 || next >= result.length) return items;
  [result[index], result[next]] = [result[next], result[index]]; return result;
}

export function HomepageClient() {
  const { toast, confirm } = useAdminUi(); const cache = useQueryClient();
  const [section, setSection] = React.useState<Section>("banners");
  const [draft, setDraft] = React.useState<Homepage | null>(null);
  const [busy, setBusy] = React.useState(false); const [preview, setPreview] = React.useState(false);
  const [previewTime, setPreviewTime] = React.useState(0);
  const [search, setSearch] = React.useState(""); const [page, setPage] = React.useState(1);
  const overview = useQuery({ queryKey: ["admin", "homepage"], queryFn: ({ signal }) => apiRequest<Homepage>("/api/admin/homepage", { signal }), refetchOnWindowFocus: false });
  const courses = useQuery({ queryKey: ["admin", "homepage-courses", search, page], enabled: section === "featured-courses", queryFn: ({ signal }) => adminApi.listCourses({ page, pageSize: 20, search, publicationStatus: "PUBLISHED", visibility: "PUBLIC" }, signal) });
  const data = draft ?? overview.data;
  const update = (patch: Partial<Homepage>) => { if (data) setDraft({ ...data, ...patch }); };
  const updateBanner = (index: number, patch: Partial<Banner>) => { if (data) update({ banners: data.banners.map((b, i) => i === index ? { ...b, ...patch } : b) }); };
  const changeSection = async (next: Section) => {
    if (next === section) return;
    if (draft && !await confirm({ title: "Discard unsaved section edits?", description: "Switching sections discards your unpublished edits.", confirmLabel: "Discard edits", destructive: true })) return;
    setDraft(null); setSection(next);
  };
  const publish = async () => {
    if (!data) return;
    const error = validateSection(section, data); if (error) { toast(error, "error"); return; }
    if (!await confirm({ title: "Publish homepage section?", description: "This replaces the selected section in the live mobile homepage immediately. Review the preview and confirm all content and consent first.", confirmLabel: "Publish section" })) return;
    setBusy(true);
    try {
      // Refuse an obviously stale replacement; backend currently has no conditional-write contract.
      const current = await apiRequest<Homepage>("/api/admin/homepage");
      if (current.versionNumber !== data.versionNumber) throw new Error("Homepage changed since you opened it. Discard edits and reload before publishing to avoid overwriting another administrator.");
      await apiRequest(`/api/admin/homepage/${section}`, { method: "PUT", confirm: true, body: { ...sectionPayload(section, data), changeSummary: `Updated homepage ${section} from Super Admin website` } });
      setDraft(null); setPreview(false); await cache.invalidateQueries({ queryKey: ["admin", "homepage"] });
      await cache.invalidateQueries({ queryKey: ["admin", "remote-config"] }); toast("Homepage section published.");
    } catch (e) { toast(e instanceof Error ? e.message : "Publication failed.", "error"); } finally { setBusy(false); }
  };
  if (overview.isPending) return <PageSkeleton />;
  if (overview.isError || !data) return <ErrorState message={overview.error?.message ?? "Homepage unavailable"} onRetry={() => void overview.refetch()} />;
  const orderControls = (index: number, length: number, reorder: (direction: number) => void, remove: () => void) => <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={index === 0} onClick={() => reorder(-1)} aria-label={`Move item ${index + 1} up`}>Move up</Button><Button size="sm" variant="outline" disabled={index === length - 1} onClick={() => reorder(1)} aria-label={`Move item ${index + 1} down`}>Move down</Button><Button size="sm" variant="danger" onClick={remove}>Remove from draft</Button></div>;
  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="font-display text-3xl font-bold">Homepage Management</h1><p className="mt-1 text-sm text-[var(--text-muted)]">Published version {data.versionNumber}. Changes remain local until you publish a section.</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => { setPreviewTime(Date.now()); setPreview(true); }}>Preview</Button><Button disabled={!draft || busy} onClick={() => void publish()} loading={busy}>Publish section</Button></div></div>
    <p className="rounded-xl border border-[var(--border-gold)] p-3 text-sm">Use approved HTTPS image references. Uploads are unavailable until secure storage is configured. Publication dates use your browser’s local time.</p>
    <nav aria-label="Homepage sections" className="flex flex-wrap gap-2">{sections.map(([key, title]) => <Button key={key} variant={section === key ? "primary" : "outline"} disabled={busy} onClick={() => void changeSection(key)}>{title}</Button>)}</nav>
    {draft && <div className="flex flex-wrap items-center gap-3 text-sm"><span>Unpublished edits</span><Button size="sm" variant="outline" disabled={busy} onClick={async () => { if (await confirm({ title: "Discard edits?", description: "Reload the published homepage and discard local changes.", confirmLabel: "Discard", destructive: true })) { setDraft(null); void overview.refetch(); } }}>Discard and reload</Button></div>}
    <fieldset disabled={busy} className="min-w-0 space-y-4">
    {section === "banners" && <>
      <Button disabled={data.banners.length >= 20} onClick={() => update({ banners: [...data.banners, { id: crypto.randomUUID(), title: "", subtitle: "", description: "", ctaLabel: "Explore", ctaRoute: "/courses", actionType: "route", actionTarget: "/courses", active: false, order: data.banners.length, aspectRatio: 1.8 }] })}>Add banner</Button>
      {data.banners.map((b, i) => <Card key={b.id}><CardHeader><CardTitle>{b.title || "New banner"}</CardTitle></CardHeader><CardContent className="grid gap-4 lg:grid-cols-[1fr_260px]"><div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title"><Input maxLength={120} value={b.title} onChange={e => updateBanner(i, { title: e.target.value })} /></Field>
        <Field label="CTA label"><Input maxLength={60} value={b.ctaLabel} onChange={e => updateBanner(i, { ctaLabel: e.target.value })} /></Field>
        <Field label="Description"><Textarea maxLength={300} value={b.description ?? b.subtitle} onChange={e => updateBanner(i, { description: e.target.value, subtitle: e.target.value })} /></Field>
        <Field label="Image URL (HTTPS)"><Input type="url" maxLength={500} value={b.imageUrl ?? ""} onChange={e => updateBanner(i, { imageUrl: e.target.value })} /></Field>
        <Field label="Action type"><Select value={b.actionType ?? "route"} onChange={e => updateBanner(i, { actionType: e.target.value as Banner["actionType"] })}>{["route", "course", "booking", "live_session", "external_url"].map(v => <option key={v}>{v}</option>)}</Select></Field>
        <Field label="Action target (route, resource ID or HTTPS URL)"><Input maxLength={500} value={b.actionTarget ?? ""} onChange={e => updateBanner(i, { actionTarget: e.target.value })} /></Field>
        <Field label="Fallback app route"><Input maxLength={160} value={b.ctaRoute} onChange={e => updateBanner(i, { ctaRoute: e.target.value })} /></Field>
        <Field label="Aspect ratio (width ÷ height)"><Input type="number" min={0.2} max={5} step={0.01} value={b.aspectRatio ?? ""} onChange={e => updateBanner(i, { aspectRatio: e.target.value ? Number(e.target.value) : null })} /></Field>
        <Field label="Publication start"><Input type="datetime-local" value={localDate(b.publishStartAt)} onChange={e => updateBanner(i, { publishStartAt: isoDate(e.target.value) })} /></Field>
        <Field label="Publication end"><Input type="datetime-local" value={localDate(b.publishEndAt)} onChange={e => updateBanner(i, { publishEndAt: isoDate(e.target.value) })} /></Field>
        <Toggle label="Active" checked={b.active} onChange={active => updateBanner(i, { active })} />
        <div className="sm:col-span-2">{orderControls(i, data.banners.length, direction => update({ banners: move(data.banners, i, direction).map((v, order) => ({ ...v, order })) }), () => update({ banners: data.banners.filter((_, n) => n !== i).map((v, order) => ({ ...v, order })) }))}</div>
      </div><ImagePreview src={b.imageUrl} ratio={b.aspectRatio} /></CardContent></Card>)}
      {!data.banners.length && <p>No banners. Add a banner to prepare a draft.</p>}
    </>}
    {section === "categories" && data.homeCategories.map((c, i) => <Card key={c.id}><CardContent className="grid gap-3 pt-5 sm:grid-cols-2"><Field label="Label"><Input maxLength={60} value={c.title} onChange={e => update({ homeCategories: data.homeCategories.map((v, n) => n === i ? { ...v, title: e.target.value } : v) })} /></Field><Field label="Icon key"><Input maxLength={40} value={c.iconKey} onChange={e => update({ homeCategories: data.homeCategories.map((v, n) => n === i ? { ...v, iconKey: e.target.value } : v) })} /></Field><Field label="Subtitle"><Input maxLength={120} value={c.subtitle} onChange={e => update({ homeCategories: data.homeCategories.map((v, n) => n === i ? { ...v, subtitle: e.target.value } : v) })} /></Field><Field label="App route"><Input maxLength={160} value={c.route} onChange={e => update({ homeCategories: data.homeCategories.map((v, n) => n === i ? { ...v, route: e.target.value } : v) })} /></Field><Toggle label="Visible" checked={c.visible} onChange={visible => update({ homeCategories: data.homeCategories.map((v, n) => n === i ? { ...v, visible } : v) })} /><div className="sm:col-span-2">{orderControls(i, data.homeCategories.length, direction => update({ homeCategories: move(data.homeCategories, i, direction).map((v, order) => ({ ...v, order })) }), () => update({ homeCategories: data.homeCategories.filter((_, n) => n !== i) }))}</div></CardContent></Card>)}
    {section === "featured-courses" && <div className="grid gap-5 lg:grid-cols-2"><Card><CardHeader><CardTitle>Featured order</CardTitle></CardHeader><CardContent className="space-y-4">{!data.featuredCourseIds.length && <p>No courses selected.</p>}{data.featuredCourseIds.map((id, i) => <div key={id} className="space-y-2 rounded-xl border border-[var(--border-subtle)] p-3"><p>{i + 1}. {data.featuredCourses.find(c => c.id === id)?.title ?? courses.data?.items.find(c => c.id === id)?.title ?? id}</p>{orderControls(i, data.featuredCourseIds.length, direction => update({ featuredCourseIds: move(data.featuredCourseIds, i, direction) }), () => update({ featuredCourseIds: data.featuredCourseIds.filter(v => v !== id) }))}</div>)}</CardContent></Card><Card><CardHeader><CardTitle>Select published courses</CardTitle></CardHeader><CardContent className="space-y-3"><Input aria-label="Search published courses" placeholder="Search courses" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />{courses.isPending ? <p>Loading courses…</p> : courses.isError ? <ErrorState message={courses.error.message} onRetry={() => void courses.refetch()} /> : courses.data?.items.map(c => <div key={c.id} className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] py-2"><span>{c.title}</span><Button size="sm" disabled={data.featuredCourseIds.includes(c.id) || data.featuredCourseIds.length >= 50} onClick={() => update({ featuredCourseIds: [...data.featuredCourseIds, c.id], featuredCourses: [...data.featuredCourses.filter(v => v.id !== c.id), { id: c.id, title: c.title }] })}>Select</Button></div>)}<div className="flex items-center gap-2"><Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button><span>Page {page}</span><Button size="sm" variant="outline" disabled={!courses.data || page * 20 >= courses.data.total} onClick={() => setPage(page + 1)}>Next</Button></div><p className="text-xs text-[var(--text-muted)]">The backend also verifies that each course belongs to an active category.</p></CardContent></Card></div>}
    {section === "testimonials" && <><Button disabled={data.testimonials.length >= 50} onClick={() => update({ testimonials: [...data.testimonials, { id: crypto.randomUUID(), studentName: "", quote: "", rating: 5, active: false, order: data.testimonials.length, consentGiven: false }] })}>Add genuine testimonial</Button>{data.testimonials.map((t, i) => {
      const edit = (patch: Partial<typeof t>) => update({ testimonials: data.testimonials.map((v, n) => n === i ? { ...v, ...patch } : v) });
      return <Card key={t.id}><CardContent className="grid gap-3 pt-5 sm:grid-cols-2"><Field label="Student display name"><Input maxLength={80} value={t.studentName} onChange={e => edit({ studentName: e.target.value })} /></Field><Field label="Rating"><Select value={t.rating} onChange={e => edit({ rating: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map(v => <option key={v}>{v}</option>)}</Select></Field><Field label="Testimonial"><Textarea maxLength={600} value={t.quote} onChange={e => edit({ quote: e.target.value, testimonial: e.target.value })} /></Field><Field label="Approved photo URL (optional HTTPS)"><Input maxLength={500} value={t.avatarUrl ?? ""} onChange={e => edit({ avatarUrl: e.target.value, photoUrl: e.target.value })} /></Field><Toggle label="Student consent verified for text and any photo" checked={!!t.consentGiven} onChange={consentGiven => edit({ consentGiven, ...(!consentGiven ? { active: false } : {}) })} /><Toggle label="Published / active" checked={t.active} onChange={active => edit({ active })} /><div className="sm:col-span-2">{orderControls(i, data.testimonials.length, direction => update({ testimonials: move(data.testimonials, i, direction).map((v, order) => ({ ...v, order })) }), () => update({ testimonials: data.testimonials.filter((_, n) => n !== i) }))}</div></CardContent></Card>;
    })}</>}
    {section === "social-links" && <Card><CardContent className="grid gap-4 pt-5 sm:grid-cols-2">{([['instagramUrl', 'Instagram'], ['youtubeUrl', 'YouTube'], ['facebookUrl', 'Facebook'], ['websiteUrl', 'Official website']] as const).map(([key, label]) => <Field key={key} label={`${label} (HTTPS)`}><Input type="url" maxLength={300} value={data.socialLinks[key]} onChange={e => update({ socialLinks: { ...data.socialLinks, [key]: e.target.value } })} /></Field>)}</CardContent></Card>}
    </fieldset>
    <Dialog open={preview} onOpenChange={setPreview}><DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>Homepage draft preview</DialogTitle><DialogDescription>Preview only. Active banners outside their publication window are omitted. Only the selected section is published when you confirm.</DialogDescription></DialogHeader><div className="space-y-5 rounded-2xl bg-[#fff9ed] p-5 text-[#42144f]"><h2 className="font-display text-2xl">Coach Dr.Venktesh</h2>{data.banners.filter(b => b.active && (!b.publishStartAt || Date.parse(b.publishStartAt) <= previewTime) && (!b.publishEndAt || Date.parse(b.publishEndAt) >= previewTime)).map(b => <div key={b.id} className="space-y-2 rounded-xl border border-[#d8a83e] p-3"><ImagePreview src={b.imageUrl} ratio={b.aspectRatio} /><h3 className="font-bold">{b.title}</h3><p>{b.description ?? b.subtitle}</p><span className="inline-block rounded-lg bg-[#d8a83e] px-3 py-1">{b.ctaLabel}</span><p className="break-all text-xs">{b.actionType}: {b.actionTarget || b.ctaRoute}</p></div>)}<div className="flex flex-wrap gap-2">{data.homeCategories.filter(c => c.visible).map(c => <span key={c.id} className="rounded-lg bg-white p-3">{c.title} <small>({c.iconKey})</small></span>)}</div><h3 className="font-semibold">Featured courses</h3>{data.featuredCourseIds.map(id => <p key={id}>{data.featuredCourses.find(c => c.id === id)?.title ?? id}</p>)}{data.testimonials.filter(t => t.active && t.consentGiven).map(t => <blockquote key={t.id} className="rounded-xl bg-white p-4"><p>{t.quote}</p><footer className="mt-2 text-sm">{t.studentName} · {t.rating}/5</footer></blockquote>)}<div className="flex flex-wrap gap-3">{Object.entries(data.socialLinks).filter(([, url]) => validHttps(url)).map(([key, url]) => <a key={key} href={url} target="_blank" rel="noopener noreferrer" className="underline">{key.replace("Url", "")}</a>)}</div></div><Button loading={busy} disabled={!draft} onClick={() => void publish()}>Publish selected section</Button></DialogContent></Dialog>
  </div>;
}

