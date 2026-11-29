"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Eye,
  History,
  LayoutTemplate,
  Megaphone,
  Plus,
  Rocket,
  RotateCcw,
  Save,
  ShieldAlert,
  Sliders,
  Smartphone,
  Trash2,
} from "lucide-react";
import { adminApi } from "@/lib/api/endpoints";
import type {
  PromotionalSection,
  RemoteAnnouncement,
  RemoteBanner,
  RemoteConfigPayload,
} from "@/lib/api/types";
import { SemverRegex } from "@/lib/validation/schemas";
import { formatIstDateTime } from "@/lib/utils";
import { useAdminUi } from "@/components/providers/app-providers";
import { BrandEmblem } from "@/components/layout/brand-emblem";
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
import { ErrorState, PageSkeleton } from "@/components/ui/state-views";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

function compareSemver(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function validateRemotePayload(payload: RemoteConfigPayload): string | null {
  const routeRegex = /^\/[a-zA-Z0-9/_-]*$/;
  for (const b of payload.banners) {
    if (!b.title.trim()) return "Every banner requires a title.";
    if (!routeRegex.test(b.ctaRoute.trim())) {
      return `Banner "${b.title}" CTA route must start with / (e.g., /courses).`;
    }
    if (b.imageUrl && b.imageUrl.trim() && !b.imageUrl.trim().startsWith("https://")) {
      return `Banner "${b.title}" image URL must start with https://.`;
    }
  }
  for (const p of payload.sections.promotionalSections) {
    if (!p.title.trim()) return "Every promotional section requires a title.";
    if (!routeRegex.test(p.ctaRoute.trim())) {
      return `Promotional section "${p.title}" CTA route must start with /.`;
    }
  }
  for (const [platformName, cfg] of [
    ["Android", payload.appUpdates.android],
    ["iOS", payload.appUpdates.ios],
  ] as const) {
    if (!SemverRegex.test(cfg.recommendedVersion) || !SemverRegex.test(cfg.minimumSupportedVersion)) {
      return `${platformName} versions must use x.y.z semantic format.`;
    }
    if (compareSemver(cfg.recommendedVersion, cfg.minimumSupportedVersion) < 0) {
      return `${platformName} recommended version must be >= minimum supported version.`;
    }
    const url = cfg.storeUrl.trim();
    if (url) {
      if (platformName === "Android" && !url.startsWith("https://play.google.com/")) {
        return "Android store URL must be blank or an official https://play.google.com/... URL.";
      }
      if (platformName === "iOS" && !url.startsWith("https://apps.apple.com/")) {
        return "iOS store URL must be blank or an official https://apps.apple.com/... URL.";
      }
    }
  }
  return null;
}

export function CustomizationClient() {
  const { toast, confirm } = useAdminUi();
  const queryClient = useQueryClient();

  const [tab, setTab] = React.useState("welcome");
  const [editedDraft, setEditedDraft] = React.useState<RemoteConfigPayload | null>(null);
  const [editedSummary, setEditedSummary] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const [diffModal, setDiffModal] = React.useState<{
    candidateVersion: { id: string; versionNumber: number; status: string; changeSummary: string | null };
    activeVersionNumber: number;
    changedSections: string[];
    currentPayload: RemoteConfigPayload;
    candidatePayload: RemoteConfigPayload;
  } | null>(null);

  const overviewQuery = useQuery({
    queryKey: ["admin", "remote-config"],
    queryFn: ({ signal }) => adminApi.getRemoteConfigOverview(signal),
  });

  const serverDraft = overviewQuery.data
    ? overviewQuery.data.latestDraft?.configPayload ??
      overviewQuery.data.activePublished.configPayload ??
      overviewQuery.data.defaults
    : null;

  const draft = editedDraft ?? serverDraft;
  const changeSummary =
    editedSummary ?? overviewQuery.data?.latestDraft?.changeSummary ?? "";
  const isDirty = editedDraft !== null || editedSummary !== null;

  const updateDraft = (updater: (prev: RemoteConfigPayload) => RemoteConfigPayload) => {
    const base = editedDraft ?? serverDraft;
    if (!base) return;
    setEditedDraft(updater(base));
  };

  const invalidateConfig = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin", "remote-config"] });
  };

  const handleSaveDraft = async (): Promise<string | null> => {
    if (!draft) return null;
    const validationError = validateRemotePayload(draft);
    if (validationError) {
      toast(validationError, "error");
      return null;
    }

    setBusy(true);
    try {
      const saved = (await adminApi.saveRemoteConfigDraft(
        draft,
        changeSummary.trim() || "Updated mobile application customization via Web Super Admin",
      )) as { id?: string };
      setEditedDraft(null);
      setEditedSummary(null);
      toast("Remote configuration draft saved.");
      await invalidateConfig();
      return saved?.id ?? overviewQuery.data?.latestDraft?.id ?? null;
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save draft.", "error");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handlePreviewVersion = async (versionId: string) => {
    setBusy(true);
    try {
      const preview = await adminApi.previewRemoteConfigVersion(versionId);
      setDiffModal(preview);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to load version preview.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handlePublishDraft = async () => {
    if (!draft) return;
    const validationError = validateRemotePayload(draft);
    if (validationError) {
      toast(validationError, "error");
      return;
    }

    const ok = await confirm({
      title: "Publish Live Mobile Application Configuration",
      description:
        "Publishing updates the live Flutter mobile app configuration (banners, announcements, maintenance mode, and version checks). Continue?",
      confirmLabel: "Publish Live Configuration",
      destructive: draft.maintenance.enabled,
    });
    if (!ok) return;

    setBusy(true);
    try {
      let versionId = overviewQuery.data?.latestDraft?.id ?? null;
      if (isDirty || !versionId) {
        const saved = (await adminApi.saveRemoteConfigDraft(
          draft,
          changeSummary.trim() || "Published mobile app configuration from Web Portal",
        )) as { id?: string };
        versionId = saved?.id ?? versionId;
      }
      if (!versionId) {
        throw new Error("Unable to resolve draft version ID to publish.");
      }
      await adminApi.publishRemoteConfigVersion(versionId);
      setEditedDraft(null);
      setEditedSummary(null);
      toast("Remote configuration published live to the mobile app!");
      await invalidateConfig();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Publish failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handlePublishAppUpdatesOnly = async () => {
    if (!draft) return;
    const validationError = validateRemotePayload(draft);
    if (validationError) {
      toast(validationError, "error");
      return;
    }

    const ok = await confirm({
      title: "Publish App Update Policy",
      description:
        "Apply minimum/recommended version rules and store links immediately to mobile clients?",
      confirmLabel: "Update App Policy",
    });
    if (!ok) return;

    setBusy(true);
    try {
      await adminApi.updateAppUpdates(
        draft.appUpdates,
        changeSummary.trim() || "Updated Android/iOS version policy",
      );
      setEditedDraft(null);
      setEditedSummary(null);
      toast("Mobile app update policy published.");
      await invalidateConfig();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to publish app update policy.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreVersion = async (versionId: string, versionNumber: number) => {
    const ok = await confirm({
      title: `Restore Version v${versionNumber}`,
      description: `Rollback and publish/restore configuration from v${versionNumber}?`,
      confirmLabel: `Restore v${versionNumber}`,
      destructive: true,
    });
    if (!ok) return;

    setBusy(true);
    try {
      await adminApi.restoreRemoteConfigVersion(versionId);
      setEditedDraft(null);
      setEditedSummary(null);
      toast(`Restored configuration version v${versionNumber}.`);
      await invalidateConfig();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Version rollback failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  if (overviewQuery.isPending || !draft) {
    return <PageSkeleton />;
  }

  if (overviewQuery.isError) {
    return (
      <ErrorState
        title="Unable to load app customization"
        message={overviewQuery.error.message}
        onRetry={() => overviewQuery.refetch()}
      />
    );
  }

  const overview = overviewQuery.data;

  const addBanner = () => {
    const item: RemoteBanner = {
      id: `banner-${Date.now()}`,
      title: "New Celestial Offering",
      subtitle: "Explore healing guidance with Coach Dr. Venktesh",
      ctaLabel: "Explore",
      ctaRoute: "/courses",
      imageUrl: "",
      active: true,
      order: draft.banners.length + 1,
    };
    updateDraft((prev) => ({ ...prev, banners: [...prev.banners, item] }));
  };

  const addAnnouncement = () => {
    const item: RemoteAnnouncement = {
      id: `ann-${Date.now()}`,
      title: "Sacred Community Notice",
      body: "Share meditation insights or holiday schedule changes.",
      severity: "info",
      active: true,
    };
    updateDraft((prev) => ({ ...prev, announcements: [...prev.announcements, item] }));
  };

  const addPromoSection = () => {
    const item: PromotionalSection = {
      id: `promo-${Date.now()}`,
      title: "Featured Spiritual Program",
      subtitle: "Deepen your angelic alignment journey",
      ctaLabel: "Learn More",
      ctaRoute: "/courses",
      active: true,
    };
    updateDraft((prev) => ({
      ...prev,
      sections: {
        ...prev.sections,
        promotionalSections: [...prev.sections.promotionalSections, item],
      },
    }));
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-heading)] sm:text-3xl">
            Application Customization &amp; Remote Config
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Draft, preview, publish, and roll back live content, banners, feature flags, maintenance mode, and app updates.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setEditedDraft(structuredClone(overview.activePublished.configPayload));
              toast("Loaded currently active published configuration into editor.");
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to Active (v{overview.activePublished.versionNumber})
          </Button>
          {overview.latestDraft && (
            <Button
              size="sm"
              variant="outline"
              loading={busy}
              onClick={() => handlePreviewVersion(overview.latestDraft!.id)}
            >
              <Eye className="h-3.5 w-3.5" />
              Diff Preview
            </Button>
          )}
          <Button size="sm" variant="outline" loading={busy} onClick={handleSaveDraft}>
            <Save className="h-3.5 w-3.5" />
            Save Draft
          </Button>
          <Button size="sm" variant="gold" loading={busy} onClick={handlePublishDraft}>
            <Rocket className="h-3.5 w-3.5" />
            Publish Live
          </Button>
        </div>
      </div>

      {/* Active vs Draft Status & Change Summary Bar */}
      <Card className="border-[var(--border-gold)]/75">
        <CardContent className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1f6e43]/12 px-3 py-1 font-semibold text-[#1f6e43] dark:text-[#4ade80]">
              Live Published: v{overview.activePublished.versionNumber}
            </span>
            {overview.latestDraft && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#9a6700]/12 px-3 py-1 font-semibold text-[#9a6700] dark:text-[#facc15]">
                Latest Draft: v{overview.latestDraft.versionNumber}
              </span>
            )}
            {isDirty && (
              <span className="font-medium text-[#b3261e] dark:text-[#fca5a5]">
                • Unsaved edits in browser
              </span>
            )}
          </div>
          <div className="w-full lg:max-w-md">
            <Input
              value={changeSummary}
              onChange={(e) => setEditedSummary(e.target.value)}
              placeholder="Change summary (recorded in version history)..."
              className="min-h-9 py-1.5 text-xs"
              aria-label="Configuration change summary"
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left Editor Column */}
        <div className="xl:col-span-8">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="w-full justify-start">
              <TabsTrigger value="welcome">
                <LayoutTemplate className="h-3.5 w-3.5" />
                Welcome &amp; Home
              </TabsTrigger>
              <TabsTrigger value="banners">
                <Megaphone className="h-3.5 w-3.5" />
                Banners &amp; Notices
              </TabsTrigger>
              <TabsTrigger value="operations">
                <Sliders className="h-3.5 w-3.5" />
                Flags, Support &amp; Maintenance
              </TabsTrigger>
              <TabsTrigger value="updates">
                <Smartphone className="h-3.5 w-3.5" />
                App Updates
              </TabsTrigger>
              <TabsTrigger value="history">
                <History className="h-3.5 w-3.5" />
                History ({overview.history.length})
              </TabsTrigger>
            </TabsList>

            {/* Tab 1: Welcome & Home Sections */}
            <TabsContent value="welcome" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Welcome Sanctuary Message</CardTitle>
                  <CardDescription>Greeting shown on the mobile home screen.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <Label htmlFor="rc-welcome-title">Welcome Title</Label>
                    <Input
                      id="rc-welcome-title"
                      value={draft.welcomeMessage.title}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          welcomeMessage: { ...prev.welcomeMessage, title: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="rc-welcome-sub">Subtitle</Label>
                    <Input
                      id="rc-welcome-sub"
                      value={draft.welcomeMessage.subtitle}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          welcomeMessage: { ...prev.welcomeMessage, subtitle: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="rc-welcome-body">Welcome Message Body</Label>
                    <Textarea
                      id="rc-welcome-body"
                      rows={3}
                      value={draft.welcomeMessage.body}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          welcomeMessage: { ...prev.welcomeMessage, body: e.target.value },
                        }))
                      }
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Mobile Home Screen Sections</CardTitle>
                  <CardDescription>Control which core tabs/cards render for app users.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    {(
                      [
                        ["coursesVisible", "Courses Section"],
                        ["consultationsVisible", "Consultations Section"],
                        ["liveClassesVisible", "Live Classes Section"],
                      ] as const
                    ).map(([field, label]) => (
                      <div
                        key={field}
                        className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3 py-2.5"
                      >
                        <span className="text-xs font-semibold text-[var(--text-heading)]">{label}</span>
                        <Switch
                          checked={draft.sections[field]}
                          onCheckedChange={(checked) =>
                            updateDraft((prev) => ({
                              ...prev,
                              sections: { ...prev.sections, [field]: checked },
                            }))
                          }
                        />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-[var(--text-heading)]">
                        Promotional Cards ({draft.sections.promotionalSections.length})
                      </h4>
                      <Button type="button" size="sm" variant="outline" onClick={addPromoSection}>
                        <Plus className="h-3.5 w-3.5" />
                        Add Promo Card
                      </Button>
                    </div>
                    {draft.sections.promotionalSections.map((promo, index) => (
                      <div
                        key={promo.id}
                        className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/30 p-3.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[var(--text-muted)]">
                            Promo #{index + 1}
                          </span>
                          <div className="flex items-center gap-3">
                            <Switch
                              checked={promo.active}
                              onCheckedChange={(checked) =>
                                updateDraft((prev) => {
                                  const copy = [...prev.sections.promotionalSections];
                                  copy[index] = { ...promo, active: checked };
                                  return {
                                    ...prev,
                                    sections: { ...prev.sections, promotionalSections: copy },
                                  };
                                })
                              }
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  sections: {
                                    ...prev.sections,
                                    promotionalSections: prev.sections.promotionalSections.filter(
                                      (_, i) => i !== index,
                                    ),
                                  },
                                }))
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-[#b3261e]" />
                            </Button>
                          </div>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Input
                            value={promo.title}
                            placeholder="Title"
                            onChange={(e) =>
                              updateDraft((prev) => {
                                const copy = [...prev.sections.promotionalSections];
                                copy[index] = { ...promo, title: e.target.value };
                                return { ...prev, sections: { ...prev.sections, promotionalSections: copy } };
                              })
                            }
                          />
                          <Input
                            value={promo.subtitle}
                            placeholder="Subtitle"
                            onChange={(e) =>
                              updateDraft((prev) => {
                                const copy = [...prev.sections.promotionalSections];
                                copy[index] = { ...promo, subtitle: e.target.value };
                                return { ...prev, sections: { ...prev.sections, promotionalSections: copy } };
                              })
                            }
                          />
                          <Input
                            value={promo.ctaLabel}
                            placeholder="Button Label"
                            onChange={(e) =>
                              updateDraft((prev) => {
                                const copy = [...prev.sections.promotionalSections];
                                copy[index] = { ...promo, ctaLabel: e.target.value };
                                return { ...prev, sections: { ...prev.sections, promotionalSections: copy } };
                              })
                            }
                          />
                          <Input
                            value={promo.ctaRoute}
                            placeholder="/courses"
                            onChange={(e) =>
                              updateDraft((prev) => {
                                const copy = [...prev.sections.promotionalSections];
                                copy[index] = { ...promo, ctaRoute: e.target.value };
                                return { ...prev, sections: { ...prev.sections, promotionalSections: copy } };
                              })
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab 2: Banners & Announcements */}
            <TabsContent value="banners" className="space-y-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-base">Hero Banners ({draft.banners.length})</CardTitle>
                    <CardDescription>Carousel banners with internal app deep-links (e.g. /courses).</CardDescription>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={addBanner}>
                    <Plus className="h-3.5 w-3.5" />
                    Add Banner
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3">
                  {draft.banners.map((banner, index) => (
                    <div
                      key={banner.id}
                      className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/30 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-heading)]">
                          Banner #{index + 1}
                        </span>
                        <div className="flex items-center gap-3">
                          <Label className="mb-0 text-xs">Order</Label>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            value={banner.order}
                            onChange={(e) =>
                              updateDraft((prev) => {
                                const copy = [...prev.banners];
                                copy[index] = { ...banner, order: Number(e.target.value) || 0 };
                                return { ...prev, banners: copy };
                              })
                            }
                            className="min-h-8 w-16 px-2 py-1 text-xs"
                          />
                          <Switch
                            checked={banner.active}
                            onCheckedChange={(checked) =>
                              updateDraft((prev) => {
                                const copy = [...prev.banners];
                                copy[index] = { ...banner, active: checked };
                                return { ...prev, banners: copy };
                              })
                            }
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              updateDraft((prev) => ({
                                ...prev,
                                banners: prev.banners.filter((_, i) => i !== index),
                              }))
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5 text-[#b3261e]" />
                          </Button>
                        </div>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Input
                          value={banner.title}
                          placeholder="Banner title"
                          onChange={(e) =>
                            updateDraft((prev) => {
                              const copy = [...prev.banners];
                              copy[index] = { ...banner, title: e.target.value };
                              return { ...prev, banners: copy };
                            })
                          }
                        />
                        <Input
                          value={banner.subtitle}
                          placeholder="Subtitle"
                          onChange={(e) =>
                            updateDraft((prev) => {
                              const copy = [...prev.banners];
                              copy[index] = { ...banner, subtitle: e.target.value };
                              return { ...prev, banners: copy };
                            })
                          }
                        />
                        <Input
                          value={banner.ctaLabel}
                          placeholder="CTA Label"
                          onChange={(e) =>
                            updateDraft((prev) => {
                              const copy = [...prev.banners];
                              copy[index] = { ...banner, ctaLabel: e.target.value };
                              return { ...prev, banners: copy };
                            })
                          }
                        />
                        <Input
                          value={banner.ctaRoute}
                          placeholder="/courses"
                          onChange={(e) =>
                            updateDraft((prev) => {
                              const copy = [...prev.banners];
                              copy[index] = { ...banner, ctaRoute: e.target.value };
                              return { ...prev, banners: copy };
                            })
                          }
                        />
                        <Input
                          className="sm:col-span-2"
                          value={banner.imageUrl ?? ""}
                          placeholder="Optional HTTPS Banner Image URL"
                          onChange={(e) =>
                            updateDraft((prev) => {
                              const copy = [...prev.banners];
                              copy[index] = { ...banner, imageUrl: e.target.value };
                              return { ...prev, banners: copy };
                            })
                          }
                        />
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-base">In-App Announcements ({draft.announcements.length})</CardTitle>
                    <CardDescription>Displayed at the top of the mobile home feed.</CardDescription>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={addAnnouncement}>
                    <Plus className="h-3.5 w-3.5" />
                    Add Notice
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3">
                  {draft.announcements.map((ann, index) => (
                    <div
                      key={ann.id}
                      className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/30 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Select
                          value={ann.severity}
                          onChange={(e) =>
                            updateDraft((prev) => {
                              const copy = [...prev.announcements];
                              copy[index] = {
                                ...ann,
                                severity: e.target.value as RemoteAnnouncement["severity"],
                              };
                              return { ...prev, announcements: copy };
                            })
                          }
                          className="min-h-8 w-36 py-1 text-xs"
                        >
                          <option value="info">Info</option>
                          <option value="highlight">Highlight</option>
                          <option value="warning">Warning</option>
                        </Select>
                        <div className="flex items-center gap-3">
                          <Switch
                            checked={ann.active}
                            onCheckedChange={(checked) =>
                              updateDraft((prev) => {
                                const copy = [...prev.announcements];
                                copy[index] = { ...ann, active: checked };
                                return { ...prev, announcements: copy };
                              })
                            }
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              updateDraft((prev) => ({
                                ...prev,
                                announcements: prev.announcements.filter((_, i) => i !== index),
                              }))
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5 text-[#b3261e]" />
                          </Button>
                        </div>
                      </div>
                      <Input
                        value={ann.title}
                        placeholder="Announcement title"
                        onChange={(e) =>
                          updateDraft((prev) => {
                            const copy = [...prev.announcements];
                            copy[index] = { ...ann, title: e.target.value };
                            return { ...prev, announcements: copy };
                          })
                        }
                      />
                      <Textarea
                        rows={2}
                        value={ann.body}
                        placeholder="Message body"
                        onChange={(e) =>
                          updateDraft((prev) => {
                            const copy = [...prev.announcements];
                            copy[index] = { ...ann, body: e.target.value };
                            return { ...prev, announcements: copy };
                          })
                        }
                      />
                    </div>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab 3: Flags, Support & Maintenance */}
            <TabsContent value="operations" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Feature Flags</CardTitle>
                  <CardDescription>Toggle core modules globally in the mobile application.</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ["courses_enabled", "Courses Catalog"],
                      ["bookings_enabled", "1:1 Consultation Bookings"],
                      ["live_classes_enabled", "Live Classes & Zoom"],
                      ["notifications_enabled", "In-App Notifications"],
                    ] as const
                  ).map(([flag, label]) => (
                    <div
                      key={flag}
                      className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3.5 py-3"
                    >
                      <span className="text-sm font-medium text-[var(--text-heading)]">{label}</span>
                      <Switch
                        checked={draft.featureFlags[flag]}
                        onCheckedChange={(checked) =>
                          updateDraft((prev) => ({
                            ...prev,
                            featureFlags: { ...prev.featureFlags, [flag]: checked },
                          }))
                        }
                      />
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card className={draft.maintenance.enabled ? "border-[#b3261e]/50" : ""}>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <ShieldAlert className="h-4 w-4 text-[#b3261e]" />
                      Maintenance Mode
                    </CardTitle>
                    <CardDescription>
                      Places mobile clients into a read-only sanctuary maintenance screen.
                    </CardDescription>
                  </div>
                  <Switch
                    checked={draft.maintenance.enabled}
                    onCheckedChange={(checked) =>
                      updateDraft((prev) => ({
                        ...prev,
                        maintenance: { ...prev.maintenance, enabled: checked },
                        featureFlags: { ...prev.featureFlags, maintenance_mode: checked },
                      }))
                    }
                  />
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <Label htmlFor="maint-title">Maintenance Headline</Label>
                    <Input
                      id="maint-title"
                      value={draft.maintenance.title}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          maintenance: { ...prev.maintenance, title: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="maint-msg">Message Displayed to Users</Label>
                    <Textarea
                      id="maint-msg"
                      rows={2}
                      value={draft.maintenance.message}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          maintenance: { ...prev.maintenance, message: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="maint-eta">Estimated Return Time (Optional)</Label>
                    <Input
                      id="maint-eta"
                      type="datetime-local"
                      value={
                        draft.maintenance.estimatedReturnAt
                          ? draft.maintenance.estimatedReturnAt.slice(0, 16)
                          : ""
                      }
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          maintenance: {
                            ...prev.maintenance,
                            estimatedReturnAt: e.target.value
                              ? new Date(e.target.value).toISOString()
                              : null,
                          },
                        }))
                      }
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Support Contact Information</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="sup-email">Support Email</Label>
                    <Input
                      id="sup-email"
                      value={draft.supportContact.email}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          supportContact: { ...prev.supportContact, email: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="sup-phone">Support Phone</Label>
                    <Input
                      id="sup-phone"
                      value={draft.supportContact.phone}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          supportContact: { ...prev.supportContact, phone: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="sup-wa">WhatsApp Support</Label>
                    <Input
                      id="sup-wa"
                      value={draft.supportContact.whatsapp}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          supportContact: { ...prev.supportContact, whatsapp: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="sup-hours">Support Hours</Label>
                    <Input
                      id="sup-hours"
                      value={draft.supportContact.hours}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          supportContact: { ...prev.supportContact, hours: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="sup-help">Help Footer Copy</Label>
                    <Input
                      id="sup-help"
                      value={draft.supportContact.helpText}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          supportContact: { ...prev.supportContact, helpText: e.target.value },
                        }))
                      }
                    />
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab 4: App Updates */}
            <TabsContent value="updates" className="space-y-4">
              <Card>
                <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="text-base">Mobile Version &amp; Force Update Policy</CardTitle>
                    <CardDescription>
                      Official Store URLs only (`play.google.com` / `apps.apple.com`) with `x.y.z` semver.
                    </CardDescription>
                  </div>
                  <Button size="sm" variant="gold" loading={busy} onClick={handlePublishAppUpdatesOnly}>
                    Publish Update Policy Now
                  </Button>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div>
                    <Label htmlFor="upd-msg">Global Update Prompt Message</Label>
                    <Input
                      id="upd-msg"
                      value={draft.appUpdates.updateMessage}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          appUpdates: { ...prev.appUpdates, updateMessage: e.target.value },
                        }))
                      }
                    />
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    {(["android", "ios"] as const).map((platform) => {
                      const cfg = draft.appUpdates[platform];
                      return (
                        <div
                          key={platform}
                          className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/30 p-4"
                        >
                          <h4 className="font-semibold uppercase tracking-wide text-[var(--text-heading)]">
                            {platform === "android" ? "Android (Google Play)" : "iOS (App Store)"}
                          </h4>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <Label>Min Supported</Label>
                              <Input
                                value={cfg.minimumSupportedVersion}
                                placeholder="1.0.0"
                                onChange={(e) =>
                                  updateDraft((prev) => ({
                                    ...prev,
                                    appUpdates: {
                                      ...prev.appUpdates,
                                      [platform]: { ...cfg, minimumSupportedVersion: e.target.value },
                                    },
                                  }))
                                }
                              />
                            </div>
                            <div>
                              <Label>Recommended</Label>
                              <Input
                                value={cfg.recommendedVersion}
                                placeholder="1.0.0"
                                onChange={(e) =>
                                  updateDraft((prev) => ({
                                    ...prev,
                                    appUpdates: {
                                      ...prev.appUpdates,
                                      [platform]: { ...cfg, recommendedVersion: e.target.value },
                                    },
                                  }))
                                }
                              />
                            </div>
                          </div>
                          <div>
                            <Label>Update Mode</Label>
                            <Select
                              value={cfg.updateMode}
                              onChange={(e) =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  appUpdates: {
                                    ...prev.appUpdates,
                                    [platform]: {
                                      ...cfg,
                                      updateMode: e.target.value as "NONE" | "OPTIONAL" | "MANDATORY",
                                    },
                                  },
                                }))
                              }
                            >
                              <option value="NONE">None</option>
                              <option value="OPTIONAL">Optional Prompt</option>
                              <option value="MANDATORY">Mandatory Update Gate</option>
                            </Select>
                          </div>
                          <div>
                            <Label>Official Store URL</Label>
                            <Input
                              value={cfg.storeUrl}
                              placeholder={
                                platform === "android"
                                  ? "https://play.google.com/store/apps/details?id=..."
                                  : "https://apps.apple.com/app/id..."
                              }
                              onChange={(e) =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  appUpdates: {
                                    ...prev.appUpdates,
                                    [platform]: { ...cfg, storeUrl: e.target.value },
                                  },
                                }))
                              }
                            />
                          </div>
                          <div>
                            <Label>Release Notes</Label>
                            <Textarea
                              rows={2}
                              value={cfg.releaseNotes}
                              onChange={(e) =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  appUpdates: {
                                    ...prev.appUpdates,
                                    [platform]: { ...cfg, releaseNotes: e.target.value },
                                  },
                                }))
                              }
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab 5: Version History & Rollback */}
            <TabsContent value="history">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Configuration Version History</CardTitle>
                  <CardDescription>
                    Inspect previous releases, compare changes, or execute an authorized rollback.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {overview.history.map((v) => (
                    <div
                      key={v.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/30 p-3.5 sm:flex-row sm:items-center"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[var(--text-heading)]">
                            v{v.versionNumber}
                          </span>
                          <StatusBadge status={v.status} />
                          <span className="text-xs text-[var(--text-muted)]">
                            by {v.createdByName}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[var(--text-primary)]">
                          {v.changeSummary || "No summary recorded"}
                        </p>
                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          Created {formatIstDateTime(v.createdAt)}
                          {v.publishedAt ? ` • Published ${formatIstDateTime(v.publishedAt)}` : ""}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handlePreviewVersion(v.id)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Diff
                        </Button>
                        {v.status !== "PUBLISHED" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleRestoreVersion(v.id, v.versionNumber)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Rollback
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        {/* Right Live Mobile Preview Column */}
        <div className="xl:col-span-4">
          <Card className="sticky top-20 border-[var(--border-gold)]">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Smartphone className="h-4 w-4 text-[var(--brand-gold)]" />
                Live Mobile Home Preview
              </CardTitle>
              <CardDescription>Reflects current draft configuration before publishing.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-hidden rounded-[26px] border-2 border-[#42144f]/30 bg-[#fff9ed] text-[#24182a] shadow-inner">
                {/* Simulated Mobile Header */}
                <div className="brand-hero-gradient flex items-center gap-2.5 px-4 py-3 text-[#fff9ed]">
                  <BrandEmblem size={30} />
                  <div>
                    <div className="font-display text-sm font-semibold">Coach Dr. Venktesh</div>
                    <div className="text-[10px] text-[#f6e7ba]/80">Spiritual Angel Healer</div>
                  </div>
                </div>

                {draft.maintenance.enabled ? (
                  <div className="space-y-3 p-5 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#b3261e]/15 text-[#b3261e]">
                      <AlertTriangle className="h-6 w-6" />
                    </div>
                    <h4 className="font-display text-base font-bold text-[#42144f]">
                      {draft.maintenance.title || "Maintenance in Progress"}
                    </h4>
                    <p className="text-xs leading-relaxed text-[#4f4354]">
                      {draft.maintenance.message}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 p-4">
                    {/* Active Announcements */}
                    {draft.announcements
                      .filter((a) => a.active)
                      .map((a) => (
                        <div
                          key={a.id}
                          className="rounded-xl border border-[#d8a83e]/50 bg-[#f6e7ba]/45 p-2.5 text-xs"
                        >
                          <div className="font-bold text-[#42144f]">{a.title}</div>
                          <div className="mt-0.5 text-[11px] text-[#24182a]/80">{a.body}</div>
                        </div>
                      ))}

                    {/* Welcome Box */}
                    <div className="rounded-2xl border border-[#42144f]/15 bg-white p-3.5 shadow-xs">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#d8a83e]">
                        {draft.welcomeMessage.subtitle}
                      </div>
                      <div className="mt-0.5 font-display text-sm font-bold text-[#42144f]">
                        {draft.welcomeMessage.title}
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#4f4354]">
                        {draft.welcomeMessage.body}
                      </p>
                    </div>

                    {/* Active Banners */}
                    {draft.banners
                      .filter((b) => b.active)
                      .sort((a, b) => a.order - b.order)
                      .map((b) => (
                        <div
                          key={b.id}
                          className="rounded-2xl bg-[#42144f] p-3.5 text-[#fff9ed]"
                        >
                          <div className="text-xs font-bold">{b.title}</div>
                          <div className="mt-0.5 text-[11px] text-[#f5edf7]/80">{b.subtitle}</div>
                          <span className="mt-2 inline-block rounded-lg bg-[#d8a83e] px-2.5 py-1 text-[10px] font-bold text-[#24182a]">
                            {b.ctaLabel} → {b.ctaRoute}
                          </span>
                        </div>
                      ))}

                    {/* Visible Modules */}
                    <div className="grid grid-cols-3 gap-1.5 text-center text-[10px] font-semibold">
                      <div
                        className={`rounded-lg py-2 ${draft.sections.coursesVisible ? "bg-[#f5edf7] text-[#42144f]" : "bg-black/5 text-black/30 line-through"}`}
                      >
                        Courses
                      </div>
                      <div
                        className={`rounded-lg py-2 ${draft.sections.consultationsVisible ? "bg-[#f5edf7] text-[#42144f]" : "bg-black/5 text-black/30 line-through"}`}
                      >
                        Bookings
                      </div>
                      <div
                        className={`rounded-lg py-2 ${draft.sections.liveClassesVisible ? "bg-[#f5edf7] text-[#42144f]" : "bg-black/5 text-black/30 line-through"}`}
                      >
                        Live Classes
                      </div>
                    </div>

                    {/* Support Footer */}
                    <div className="rounded-xl border border-[#42144f]/10 bg-white/75 p-2.5 text-[10px] text-[#5e5263]">
                      <div className="font-semibold text-[#42144f]">Support</div>
                      <div>{draft.supportContact.email} • {draft.supportContact.hours}</div>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Version Diff Preview Modal */}
      <Dialog open={Boolean(diffModal)} onOpenChange={(open) => !open && setDiffModal(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              Configuration Diff — v{diffModal?.candidateVersion.versionNumber} vs Active v
              {diffModal?.activeVersionNumber}
            </DialogTitle>
            <DialogDescription>
              Changed sections:{" "}
              {diffModal?.changedSections.length
                ? diffModal.changedSections.join(", ")
                : "No structural changes"}
            </DialogDescription>
          </DialogHeader>
          {diffModal && (
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <div className="mb-1 text-xs font-semibold text-[var(--text-muted)]">
                  Active Published (v{diffModal.activeVersionNumber})
                </div>
                <pre className="max-h-80 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3 text-[11px]">
                  {JSON.stringify(diffModal.currentPayload, null, 2)}
                </pre>
              </div>
              <div>
                <div className="mb-1 text-xs font-semibold text-[var(--text-heading)]">
                  Candidate Version (v{diffModal.candidateVersion.versionNumber})
                </div>
                <pre className="max-h-80 overflow-auto rounded-xl border border-[var(--border-gold)] bg-[var(--bg-muted)]/40 p-3 text-[11px]">
                  {JSON.stringify(diffModal.candidatePayload, null, 2)}
                </pre>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDiffModal(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
