"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Edit3,
  Eye,
  FolderPlus,
  Layers,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";
import { adminApi } from "@/lib/api/endpoints";
import type {
  AdminCourseDetail,
  AdminCourseListItem,
  AdminLesson,
  CourseEnrollmentItem,
} from "@/lib/api/types";
import { CourseEditorSchema as CourseFormSchema, LessonEditorSchema as LessonFormSchema, type CourseDiscoveryFields } from "./editor-schemas";
import { formatCurrencyMinor, formatDuration, formatIstDate, slugify } from "@/lib/utils";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MuxVideoStudio } from "./mux-video-studio";

type CourseFormValues = z.input<typeof CourseFormSchema>;
type LessonFormValues = z.input<typeof LessonFormSchema>;

export function CoursesClient() {
  const { toast, confirm } = useAdminUi();
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [selectedCourseId, setSelectedCourseId] = React.useState<string | null>(null);

  const [courseDialogOpen, setCourseDialogOpen] = React.useState(false);
  const courseSaveInFlight = React.useRef(false);
  const [editingCourse, setEditingCourse] = React.useState<AdminCourseDetail | null>(null);
  const [categoryDialogOpen, setCategoryDialogOpen] = React.useState(false);
  const [catName, setCatName] = React.useState("");
  const [catSlug, setCatSlug] = React.useState("");
  const [catDesc, setCatDesc] = React.useState("");
  const [catBusy, setCatBusy] = React.useState(false);

  const [lessonDialogOpen, setLessonDialogOpen] = React.useState(false);
  const [editingLesson, setEditingLesson] = React.useState<AdminLesson | null>(null);
  const [newModuleTitle, setNewModuleTitle] = React.useState("");
  const [moduleBusy, setModuleBusy] = React.useState(false);

  const [previewCourseOpen, setPreviewCourseOpen] = React.useState(false);
  const [grantUserId, setGrantUserId] = React.useState("");
  const [grantReason, setGrantReason] = React.useState("");
  const [enrollmentBusy, setEnrollmentBusy] = React.useState(false);
  const [enrollmentPages, setEnrollmentPages] = React.useState<Record<string, number>>({});

  React.useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [searchInput]);

  const categoriesQuery = useQuery({
    queryKey: ["admin", "categories"],
    queryFn: ({ signal }) => adminApi.listCategories(signal),
  });

  const coursesQuery = useQuery({
    queryKey: ["admin", "courses", { page, search: debouncedSearch, status: statusFilter, categoryId: categoryFilter }],
    queryFn: ({ signal }) =>
      adminApi.listCourses(
        {
          page,
          pageSize: 20,
          search: debouncedSearch || undefined,
          publicationStatus: statusFilter || undefined,
          categoryId: categoryFilter || undefined,
        },
        signal,
      ),
  });

  const muxDiagQuery = useQuery({
    queryKey: ["admin", "mux", "diag"],
    queryFn: ({ signal }) => adminApi.diagnoseMux(signal),
  });

  const effectiveCourseId = selectedCourseId || coursesQuery.data?.items[0]?.id || null;

  const courseDetailQuery = useQuery({
    queryKey: ["admin", "courses", "detail", effectiveCourseId],
    queryFn: ({ signal }) => adminApi.getCourseDetail(effectiveCourseId!, signal),
    enabled: Boolean(effectiveCourseId),
  });

  const enrollmentPage = effectiveCourseId ? enrollmentPages[effectiveCourseId] || 1 : 1;
  const enrollmentsQuery = useQuery({
    queryKey: ["admin", "courses", "enrollments", effectiveCourseId, enrollmentPage],
    queryFn: ({ signal }) => adminApi.listCourseEnrollments(effectiveCourseId!, enrollmentPage, signal),
    enabled: Boolean(effectiveCourseId),
  });

  const usersLookupQuery = useQuery({
    queryKey: ["admin", "users", "lookup-for-enrollment"],
    queryFn: ({ signal }) => adminApi.listUsers({ page: 1, pageSize: 50, status: "ACTIVE" }, signal),
  });

  const courseForm = useForm<CourseFormValues>({
    resolver: zodResolver(CourseFormSchema),
    defaultValues: {
      categoryId: "",
      title: "",
      slug: "",
      shortDescription: "",
      fullDescription: "",
      thumbnailReference: "",
      instructorName: "Dr. Venktesh",
      priceInr: 0,
      originalPriceInr: "", validityDays: "", validityLabel: "", deliveryMode: "", deliveryLabel: "", outcomesText: "", isNew: false,
      difficultyLevel: "BEGINNER",
      visibility: "PUBLIC",
      isFeatured: false,
    },
  });

  const lessonForm = useForm<LessonFormValues>({
    resolver: zodResolver(LessonFormSchema),
    defaultValues: {
      moduleId: "",
      title: "",
      description: "",
      durationSeconds: 300,
      isPreview: false,
      thumbnailReference: "",
    },
  });

  const courseIsNew = useWatch({ control: courseForm.control, name: "isNew" });
  const courseIsFeatured = useWatch({ control: courseForm.control, name: "isFeatured" });
  const lessonIsPreview = useWatch({ control: lessonForm.control, name: "isPreview" });

  const refreshAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin", "courses"] });
    await queryClient.invalidateQueries({ queryKey: ["admin", "categories"] });
    if (effectiveCourseId) {
      await queryClient.invalidateQueries({ queryKey: ["admin", "courses", "detail", effectiveCourseId] });
      await queryClient.invalidateQueries({ queryKey: ["admin", "courses", "enrollments", effectiveCourseId] });
    }
  };

  const openCreateCourse = () => {
    const firstCat = categoriesQuery.data?.items[0]?.id || "";
    setEditingCourse(null);
    courseForm.reset({
      categoryId: firstCat,
      title: "",
      slug: "",
      shortDescription: "",
      fullDescription: "",
      thumbnailReference: "",
      instructorName: "Dr. Venktesh",
      priceInr: 0,
      originalPriceInr: "", validityDays: "", validityLabel: "", deliveryMode: "", deliveryLabel: "", outcomesText: "", isNew: false,
      difficultyLevel: "BEGINNER",
      visibility: "PUBLIC",
      isFeatured: false,
    });
    setCourseDialogOpen(true);
  };

  const openEditCourse = (c: AdminCourseDetail & CourseDiscoveryFields) => {
    setEditingCourse(c);
    courseForm.reset({
      categoryId: c.categoryId,
      title: c.title,
      slug: c.slug,
      shortDescription: c.shortDescription,
      fullDescription: c.fullDescription,
      thumbnailReference: c.thumbnailReference || "",
      instructorName: c.instructorName,
      priceInr: c.priceMinor / 100,
      originalPriceInr: c.originalPriceMinor == null ? "" : String(c.originalPriceMinor / 100),
      validityDays: c.validityDays == null ? "" : String(c.validityDays),
      validityLabel: c.validityLabel || "", deliveryMode: c.deliveryMode || "",
      deliveryLabel: c.deliveryLabel || "", outcomesText: (c.outcomes || c.benefits || []).join("\n"), isNew: c.isNew || false,
      difficultyLevel: c.difficultyLevel,
      visibility: c.visibility,
      isFeatured: c.isFeatured,
    });
    setCourseDialogOpen(true);
  };

  const submitCourse = async (rawValues: CourseFormValues) => {
    const values = CourseFormSchema.parse(rawValues);
    const payload = {
      categoryId: values.categoryId,
      title: values.title,
      ...(editingCourse ? {} : { slug: values.slug }),
      shortDescription: values.shortDescription,
      fullDescription: values.fullDescription,
      thumbnailReference: values.thumbnailReference?.trim() || null,
      instructorName: values.instructorName,
      priceMinor: Math.round(values.priceInr * 100),
      originalPriceMinor: values.originalPriceInr === "" ? null : Math.round(Number(values.originalPriceInr) * 100),
      validityDays: values.validityDays === "" ? null : Number(values.validityDays),
      validityLabel: values.validityLabel || null, deliveryMode: values.deliveryMode || null,
      deliveryLabel: values.deliveryLabel || null, outcomes: values.outcomesText.split("\n").map((line) => line.trim()).filter(Boolean), isNew: values.isNew,
      difficultyLevel: values.difficultyLevel,
      visibility: values.visibility,
      isFeatured: values.isFeatured,
    };

    try {
      if (editingCourse) {
        await adminApi.updateCourse(editingCourse.id, payload);
        toast("Course updated.", "success");
      } else {
        const created = await adminApi.createCourse(payload);
        setSelectedCourseId(created.id);
        toast("Course created as DRAFT.", "success");
      }
      setCourseDialogOpen(false);
      await refreshAll();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save course.", "error");

    }
  };

  const handleTogglePublication = async (course: AdminCourseListItem) => {
    const next = course.publicationStatus === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
    try {
      await adminApi.setCoursePublication(course.id, next);
      toast(`Course ${next === "PUBLISHED" ? "published" : "unpublished to DRAFT"}.`, "success");
      await refreshAll();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed to update publication status.", "error");
    }
  };

  const handleArchiveCourse = async (course: AdminCourseListItem) => {
    const ok = await confirm({
      title: `Archive "${course.title}"?`,
      description:
        "Archiving removes the course from public discovery while preserving existing student enrollments and progress.",
      confirmLabel: "Archive Course",
      destructive: true,
    });
    if (!ok) return;
    try {
      await adminApi.archiveCourse(course.id);
      toast("Course archived safely.", "success");
      await refreshAll();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not archive course.", "error");
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatBusy(true);
    try {
      await adminApi.createCategory({
        name: catName.trim(),
        slug: catSlug.trim() || slugify(catName),
        description: catDesc.trim() || "Spiritual guidance category",
      });
      setCatName("");
      setCatSlug("");
      setCatDesc("");
      setCategoryDialogOpen(false);
      toast("Category created.", "success");
      await refreshAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to create category.", "error");
    } finally {
      setCatBusy(false);
    }
  };

  const handleAddModule = async () => {
    if (!effectiveCourseId || newModuleTitle.trim().length < 2) return;
    setModuleBusy(true);
    try {
      await adminApi.createModule(effectiveCourseId, { title: newModuleTitle.trim() });
      setNewModuleTitle("");
      toast("Module added.", "success");
      await refreshAll();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed to add module.", "error");
    } finally {
      setModuleBusy(false);
    }
  };

  const handleDeleteModule = async (moduleId: string, title: string) => {
    if (!effectiveCourseId) return;
    const ok = await confirm({
      title: `Delete Module "${title}"?`,
      description: "Lessons inside this module will stay in the course as unassigned lessons.",
      confirmLabel: "Delete Module",
      destructive: true,
    });
    if (!ok) return;
    try {
      await adminApi.deleteModule(effectiveCourseId, moduleId);
      toast("Module removed.", "info");
      await refreshAll();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not delete module.", "error");
    }
  };

  const openLessonModal = (lesson?: AdminLesson) => {
    if (lesson) {
      setEditingLesson(lesson);
      lessonForm.reset({
        moduleId: lesson.moduleId || "",
        title: lesson.title,
        description: lesson.description,
        durationSeconds: lesson.durationSeconds,
        isPreview: lesson.isPreview,
        thumbnailReference: (lesson as AdminLesson & { thumbnailReference?: string | null }).thumbnailReference || "",
      });
    } else {
      setEditingLesson(null);
      lessonForm.reset({
        moduleId: courseDetailQuery.data?.modules[0]?.id || "",
        title: "",
        description: "",
        durationSeconds: 300,
        isPreview: false,
      thumbnailReference: "",
      });
    }
    setLessonDialogOpen(true);
  };

  const submitLesson = async (rawValues: LessonFormValues) => {
    if (!effectiveCourseId) return;
    const values = LessonFormSchema.parse(rawValues);
    const payload = {
      moduleId: values.moduleId?.trim() ? values.moduleId.trim() : null,
      title: values.title,
      description: values.description,
      durationSeconds: values.durationSeconds,
      isPreview: values.isPreview,
      thumbnailReference: values.thumbnailReference || null,
    };
    try {
      if (editingLesson) {
        await adminApi.updateLesson(effectiveCourseId, editingLesson.id, payload);
        toast("Lesson updated.", "success");
      } else {
        await adminApi.createLesson(effectiveCourseId, { ...payload, publicationStatus: "DRAFT" });
        toast("Lesson created.", "success");
      }
      setLessonDialogOpen(false);
      await refreshAll();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save lesson.", "error");
    }
  };

  const handleMoveLesson = async (index: number, dir: -1 | 1) => {
    if (!courseDetailQuery.data) return;
    const lessons = courseDetailQuery.data.lessons;
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= lessons.length) return;
    const ids = lessons.map((l) => l.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIdx, 0, moved);
    try {
      await adminApi.reorderLessons(courseDetailQuery.data.id, ids);
      toast("Lesson order updated.", "info");
      await refreshAll();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not reorder lessons.", "error");
    }
  };

  const handleGrantEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveCourseId || !grantUserId) return;
    const ok = await confirm({
      title: "Grant Complimentary Enrollment?",
      description:
        "Grants active ADMIN_GRANT access to this course for the selected member. Recorded in the audit log.",
      confirmLabel: "Grant Access",
    });
    if (!ok) return;

    setEnrollmentBusy(true);
    try {
      await adminApi.grantCourseEnrollment(effectiveCourseId, grantUserId, grantReason.trim() || undefined);
      setGrantUserId("");
      setGrantReason("");
      toast("Course enrollment granted.", "success");
      await refreshAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not grant enrollment.", "error");
    } finally {
      setEnrollmentBusy(false);
    }
  };

  const handleToggleEnrollment = async (item: CourseEnrollmentItem) => {
    const next = item.enrollmentStatus === "ACTIVE" ? "REVOKED" : "ACTIVE";
    const ok = await confirm({
      title: next === "REVOKED" ? "Revoke Course Enrollment?" : "Restore Course Enrollment?",
      description:
        next === "REVOKED"
          ? `Revokes ${item.student.name}'s access to this course immediately.`
          : `Restores ${item.student.name}'s access to this course.`,
      confirmLabel: next === "REVOKED" ? "Revoke Access" : "Restore Access",
      destructive: next === "REVOKED",
    });
    if (!ok) return;

    try {
      await adminApi.updateEnrollmentStatus(item.id, next);
      toast(`Enrollment ${next.toLowerCase()}.`, "success");
      await refreshAll();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not update enrollment.", "error");
    }
  };

  const muxCfg = (muxDiagQuery.data as { configuration?: { status?: string; summary?: string } })?.configuration;
  const totalPages = coursesQuery.data ? Math.max(1, Math.ceil(coursesQuery.data.total / 20)) : 1;
  const detail = courseDetailQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-heading)] sm:text-3xl">
            Courses, Curriculum &amp; Video Studio
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Author courses, organize modules and lessons, upload protected videos, and manage
            student enrollments.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setCategoryDialogOpen(true)}>
            <FolderPlus className="h-4 w-4" />
            New Category
          </Button>
          <Button variant="gold" disabled={!categoriesQuery.data?.items.length} onClick={openCreateCourse}>
            <Plus className="h-4 w-4" />
            Create Course
          </Button>
        </div>
      </div>

      {/* Video Delivery Status Bar */}
      <Card className="border-[var(--border-gold)]">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-semibold text-[var(--text-heading)]">Video Streaming Service:</span>
            <StatusBadge status={muxCfg?.status || "Unavailable"} />
            <span className="text-xs text-[var(--text-muted)]">
              {muxCfg?.summary || "Checking video upload and playback readiness…"}
            </span>
          </div>
          <span className="text-xs text-[var(--text-muted)]">
            Categories: {categoriesQuery.data?.items.length ?? 0}
          </span>
        </CardContent>
      </Card>

      {/* Search & Filter */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[var(--text-muted)]" />
            <Input
              aria-label="Search courses"
              placeholder="Search courses by title or summary..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-10"
            />
          </div>
          <Select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Categories</option>
            {categoriesQuery.data?.items.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter by publication status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Statuses</option>
            <option value="PUBLISHED">PUBLISHED</option>
            <option value="DRAFT">DRAFT</option>
            <option value="ARCHIVED">ARCHIVED</option>
          </Select>
        </CardContent>
      </Card>

      {/* Master-Detail Workspace */}
      {coursesQuery.isLoading ? (
        <PageSkeleton />
      ) : coursesQuery.isError ? (
        <ErrorState
          message="Could not load courses."
          onRetry={() => void coursesQuery.refetch()}
        />
      ) : !coursesQuery.data?.items.length ? (
        <EmptyState
          title="No courses created yet"
          message="Create a category and first course to start uploading protected lesson videos."
          action={
            <Button variant="gold" disabled={!categoriesQuery.data?.items.length} onClick={openCreateCourse}>
              <Plus className="h-4 w-4" /> Create First Course
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-12">
          {/* Course List Column */}
          <div className="space-y-3 xl:col-span-4">
            {coursesQuery.data.items.map((c) => {
              const selected = c.id === effectiveCourseId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCourseId(c.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                    selected
                      ? "border-[#d8a83e] bg-[var(--bg-surface)] shadow-md ring-1 ring-[#d8a83e]/40"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 hover:border-[#d8a83e]/60"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-[var(--text-heading)] leading-snug">
                      {c.title}
                    </h3>
                    <StatusBadge status={c.publicationStatus} />
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-[var(--text-muted)]">
                    {c.shortDescription}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                    <span>
                      {c.category.name} · {c._count.lessons} lessons · {c._count.enrollments} enrolled
                    </span>
                    <span className="font-semibold text-[var(--text-heading)]">
                      {c.priceMinor === 0 ? "Free" : formatCurrencyMinor(c.priceMinor, c.currency)}
                    </span>
                  </div>
                </button>
              );
            })}

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs text-[var(--text-muted)]">
                <span>
                  Page {page} / {totalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Prev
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
            )}
          </div>

          {/* Selected Course Studio Column */}
          <div className="xl:col-span-8">
            {courseDetailQuery.isError ? (
              <ErrorState message={courseDetailQuery.error.message} onRetry={() => courseDetailQuery.refetch()} />
            ) : courseDetailQuery.isLoading || !detail ? (
              <PageSkeleton />
            ) : (
              <Card className="border-[var(--border-gold)]">
                <CardHeader className="border-b border-[var(--border-subtle)]">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={detail.publicationStatus} />
                        <span className="rounded-full bg-[var(--bg-muted)] px-2.5 py-0.5 text-[11px] font-medium">
                          {detail.visibility} · {detail.difficultyLevel}
                        </span>
                        {detail.isFeatured && (
                          <span className="rounded-full bg-[#f6e7ba] px-2.5 py-0.5 text-[11px] font-semibold text-[#24182a]">
                            Featured
                          </span>
                        )}
                      </div>
                      <CardTitle className="font-display text-2xl">{detail.title}</CardTitle>
                      <CardDescription>
                        {detail.instructorName} · {detail.category.name} · Duration{" "}
                        {formatDuration(detail.durationSeconds)} ·{" "}
                        {detail.priceMinor === 0
                          ? "Free"
                          : formatCurrencyMinor(detail.priceMinor, detail.currency)}
                      </CardDescription>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setPreviewCourseOpen(true)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => openEditCourse(detail)}>
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      {detail.publicationStatus !== "ARCHIVED" && (
                        <>
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => void handleTogglePublication(detail)}
                          >
                            {detail.publicationStatus === "PUBLISHED" ? "Unpublish" : "Publish"}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-[#b3261e] dark:text-[#fca5a5]"
                            onClick={() => void handleArchiveCourse(detail)}
                          >
                            <Archive className="h-3.5 w-3.5" />
                            Archive
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-4">
                  <Tabs defaultValue="curriculum">
                    <TabsList>
                      <TabsTrigger value="curriculum">
                        <Layers className="h-3.5 w-3.5" />
                        Modules, Lessons &amp; Video ({detail.lessons.length})
                      </TabsTrigger>
                      <TabsTrigger value="enrollments">
                        <BookOpen className="h-3.5 w-3.5" />
                        Enrollments ({enrollmentsQuery.data?.total ?? detail._count.enrollments})
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="curriculum" className="space-y-5">
                      {/* Modules Section */}
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-semibold text-[var(--text-heading)]">
                            Course Modules ({detail.modules.length})
                          </h4>
                          <div className="flex gap-2">
                            <Input
                              aria-label="New module title"
                              value={newModuleTitle}
                              onChange={(e) => setNewModuleTitle(e.target.value)}
                              placeholder="New module title..."
                              className="min-h-9 w-48 text-xs"
                            />
                            <Button
                              size="sm"
                              variant="outline"
                              loading={moduleBusy}
                              disabled={newModuleTitle.trim().length < 2}
                              onClick={() => void handleAddModule()}
                            >
                              Add Module
                            </Button>
                          </div>
                        </div>
                        {detail.modules.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {detail.modules.map((m) => (
                              <div
                                key={m.id}
                                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium"
                              >
                                <span>{m.title}</span>
                                <button
                                  type="button"
                                  aria-label={`Delete module ${m.title}`}
                                  onClick={() => void handleDeleteModule(m.id, m.title)}
                                  className="text-[var(--text-muted)] hover:text-[#b3261e] cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Lessons List & Video Management */}
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-semibold text-[var(--text-heading)]">
                          Lessons ({detail.lessons.length})
                        </h4>
                        <Button size="sm" variant="gold" onClick={() => openLessonModal()}>
                          <Plus className="h-3.5 w-3.5" />
                          Add Lesson
                        </Button>
                      </div>

                      {detail.lessons.length === 0 ? (
                        <EmptyState
                          title="No lessons added yet"
                          message="Add your first lesson, then upload its course video with protected playback."
                        />
                      ) : (
                        <div className="space-y-4">
                          {detail.lessons.map((lesson, idx) => {
                            const modName = detail.modules.find((m) => m.id === lesson.moduleId)?.title;
                            return (
                              <div
                                key={lesson.id}
                                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs"
                              >
                                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                                  <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-semibold text-[var(--text-heading)]">
                                        {idx + 1}. {lesson.title}
                                      </span>
                                      <StatusBadge status={lesson.publicationStatus} />
                                      {lesson.isPreview && (
                                        <span className="rounded-full border border-[#d8a83e]/50 px-2 py-0.5 text-[10px] font-semibold">
                                          Free Preview
                                        </span>
                                      )}
                                    </div>
                                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                                      {modName ? `Module: ${modName} · ` : ""}
                                      {lesson.description}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      aria-label="Move lesson up"
                                      disabled={idx === 0}
                                      onClick={() => void handleMoveLesson(idx, -1)}
                                    >
                                      <ArrowUp className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      aria-label="Move lesson down"
                                      disabled={idx === detail.lessons.length - 1}
                                      onClick={() => void handleMoveLesson(idx, 1)}
                                    >
                                      <ArrowDown className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => openLessonModal(lesson)}
                                    >
                                      Edit
                                    </Button>
                                  </div>
                                </div>

                                <MuxVideoStudio
                                  courseId={detail.id}
                                  lesson={lesson}
                                  onUpdated={refreshAll}
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </TabsContent>

                    <TabsContent value="enrollments" className="space-y-4">
                      <form
                        onSubmit={handleGrantEnrollment}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4 grid gap-3 sm:grid-cols-3"
                      >
                        <div>
                          <Label htmlFor="grant-user">Select Member</Label>
                          <Select
                            id="grant-user"
                            value={grantUserId}
                            onChange={(e) => setGrantUserId(e.target.value)}
                          >
                            <option value="">Choose an active member…</option>
                            {usersLookupQuery.data?.items.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.name} ({u.phoneMasked})
                              </option>
                            ))}
                          </Select>
                        </div>
                        <div>
                          <Label htmlFor="grant-reason">Grant Reason (optional)</Label>
                          <Input
                            id="grant-reason"
                            value={grantReason}
                            onChange={(e) => setGrantReason(e.target.value)}
                            placeholder="e.g. Scholarship / Workshop attendee"
                          />
                        </div>
                        <div className="flex items-end">
                          <Button
                            type="submit"
                            variant="gold"
                            className="w-full"
                            loading={enrollmentBusy}
                            disabled={!grantUserId}
                          >
                            <UserPlus className="h-4 w-4" />
                            Grant Course Access
                          </Button>
                        </div>
                      </form>

                      {enrollmentsQuery.isLoading ? (
                        <PageSkeleton />
                      ) : enrollmentsQuery.isError ? (
                        <ErrorState message={enrollmentsQuery.error.message} onRetry={() => enrollmentsQuery.refetch()} />
                      ) : !enrollmentsQuery.data?.items.length ? (
                        <EmptyState
                          title="No enrollments yet"
                          message="Student purchases, free enrollments, and admin grants appear here."
                        />
                      ) : (
                        <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)]">
                          {enrollmentsQuery.data.items.map((enr) => (
                            <div
                              key={enr.id}
                              className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-sm"
                            >
                              <div>
                                <p className="font-semibold text-[var(--text-heading)]">
                                  {enr.student.name}{" "}
                                  <span className="font-mono text-xs font-normal text-[var(--text-muted)]">
                                    {enr.student.phoneMasked}
                                  </span>
                                </p>
                                <p className="text-xs text-[var(--text-muted)]">
                                  Source: {enr.accessSource} · Enrolled {formatIstDate(enr.enrolledAt)}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <StatusBadge status={enr.enrollmentStatus} />
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void handleToggleEnrollment(enr)}
                                >
                                  {enr.enrollmentStatus === "ACTIVE" ? "Revoke" : "Restore"}
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      {enrollmentsQuery.data && enrollmentsQuery.data.total > enrollmentsQuery.data.pageSize && <div className="flex items-center justify-between gap-2 text-sm"><span>Page {enrollmentPage} of {Math.ceil(enrollmentsQuery.data.total / enrollmentsQuery.data.pageSize)}</span><div className="flex gap-2"><Button variant="outline" size="sm" disabled={enrollmentPage <= 1} onClick={() => setEnrollmentPages((pages) => ({...pages, [effectiveCourseId!]: enrollmentPage - 1}))}>Previous</Button><Button variant="outline" size="sm" disabled={enrollmentPage * enrollmentsQuery.data.pageSize >= enrollmentsQuery.data.total} onClick={() => setEnrollmentPages((pages) => ({...pages, [effectiveCourseId!]: enrollmentPage + 1}))}>Next</Button></div></div>}
                    </TabsContent>
                  </Tabs>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {categoriesQuery.isError && <ErrorState message="Could not load course categories. Retry before creating a course." onRetry={() => categoriesQuery.refetch()} />}
      {categoriesQuery.isSuccess && categoriesQuery.data.items.length === 0 && <p role="status">Create a category first to enable course creation.</p>}
      {/* Create / Edit Course Dialog */}
      <Dialog open={courseDialogOpen} onOpenChange={setCourseDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingCourse ? "Edit Course" : "Create New Course"}</DialogTitle>
            <DialogDescription>
              Configure course metadata, pricing, visibility, and thumbnail reference.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => {
            event.preventDefault();
            if (courseSaveInFlight.current) return;
            courseSaveInFlight.current = true;
            void courseForm.handleSubmit(submitCourse)(event).finally(() => { courseSaveInFlight.current = false; });
          }} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="c-cat">Category</Label>
                <Select id="c-cat" {...courseForm.register("categoryId")}>
                  {categoriesQuery.data?.items.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="c-instructor">Instructor Name</Label>
                <Input id="c-instructor" {...courseForm.register("instructorName")} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="c-title">Course Title</Label>
                <Input
                  id="c-title"
                  {...courseForm.register("title", {
                    onChange: (e) => {
                      if (!editingCourse) {
                        courseForm.setValue("slug", slugify(e.target.value));
                      }
                    },
                  })}
                />
                {courseForm.formState.errors.title && (
                  <p className="mt-1 text-xs text-[#b3261e]">
                    {courseForm.formState.errors.title.message}
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="c-slug">URL Slug</Label>
                <Input id="c-slug" disabled={Boolean(editingCourse)} {...courseForm.register("slug")} />
                {courseForm.formState.errors.slug && (
                  <p className="mt-1 text-xs text-[#b3261e]">
                    {courseForm.formState.errors.slug.message}
                  </p>
                )}
              </div>
            </div>
            <div>
              <Label htmlFor="c-short">Short Description</Label>
              <Input id="c-short" {...courseForm.register("shortDescription")} />
            </div>
            <div>
              <Label htmlFor="c-full">Full Description</Label>
              <Textarea id="c-full" rows={4} {...courseForm.register("fullDescription")} />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="c-price">Selling Price (INR)</Label>
                <Input id="c-price" type="number" min={0} step="0.01" {...courseForm.register("priceInr")} />
              </div>
              <div>
                <Label htmlFor="c-diff">Difficulty</Label>
                <Select id="c-diff" {...courseForm.register("difficultyLevel")}>
                  <option value="BEGINNER">Beginner</option>
                  <option value="INTERMEDIATE">Intermediate</option>
                  <option value="ADVANCED">Advanced</option>
                  <option value="ALL_LEVELS">All Levels</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="c-vis">Visibility</Label>
                <Select id="c-vis" {...courseForm.register("visibility")}>
                  <option value="PUBLIC">Public</option>
                  <option value="UNLISTED">Unlisted</option>
                  <option value="ENROLLED_ONLY">Enrolled Only</option>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label htmlFor="c-original">Original Price (INR, optional)</Label><Input id="c-original" type="number" min={0} step="0.01" {...courseForm.register("originalPriceInr")} /></div>
              <div><Label htmlFor="c-validity-days">Validity Days (optional)</Label><Input id="c-validity-days" type="number" min={1} max={36500} {...courseForm.register("validityDays")} /></div>
              <div><Label htmlFor="c-validity">Validity Label</Label><Input id="c-validity" maxLength={80} {...courseForm.register("validityLabel")} /></div>
              <div><Label htmlFor="c-delivery">Delivery Mode</Label><Select id="c-delivery" {...courseForm.register("deliveryMode")}><option value="">Not specified</option><option value="RECORDED">Recorded</option><option value="LIVE">Live</option><option value="HYBRID">Hybrid</option><option value="SELF_PACED">Self paced</option></Select></div>
              <div><Label htmlFor="c-delivery-label">Delivery Label</Label><Input id="c-delivery-label" maxLength={80} {...courseForm.register("deliveryLabel")} /></div>
              <div className="flex items-center justify-between gap-3"><Label htmlFor="c-new">New Course Indicator</Label><Switch id="c-new" checked={courseIsNew} onCheckedChange={(value) => courseForm.setValue("isNew", value)} /></div>
            </div>
            <div><Label htmlFor="c-outcomes">Learning Benefits and Outcomes (one per line, up to 25)</Label><Textarea id="c-outcomes" rows={4} {...courseForm.register("outcomesText")} /></div>
            {Object.entries(courseForm.formState.errors).map(([key, error]) => <p role="alert" className="text-xs text-[#b3261e]" key={key}>{key}: {error.message}</p>)}
            <div>
              <Label htmlFor="c-thumb">Thumbnail HTTPS URL (optional)</Label>
              <Input
                id="c-thumb"
                placeholder="https://..."
                {...courseForm.register("thumbnailReference")}
              />
              {courseForm.formState.errors.thumbnailReference && (
                <p className="mt-1 text-xs text-[#b3261e]">
                  {courseForm.formState.errors.thumbnailReference.message}
                </p>
              )}
            </div>
            <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3.5 py-2.5">
              <span className="text-sm font-medium">Featured on Home Discovery</span>
              <Switch
                checked={courseIsFeatured}
                onCheckedChange={(v) => courseForm.setValue("isFeatured", v)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCourseDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={courseForm.formState.isSubmitting}>
                {editingCourse ? "Save Changes" : "Create Course"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create / Edit Lesson Dialog */}
      <Dialog open={lessonDialogOpen} onOpenChange={setLessonDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingLesson ? "Edit Lesson" : "Add Lesson"}</DialogTitle>
            <DialogDescription>
              Lessons are created as DRAFT and can be published once their course video is ready.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={lessonForm.handleSubmit(submitLesson)} className="space-y-4">
            <div>
              <Label htmlFor="l-mod">Module (optional)</Label>
              <Select id="l-mod" {...lessonForm.register("moduleId")}>
                <option value="">Unassigned</option>
                {detail?.modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="l-title">Lesson Title</Label>
              <Input id="l-title" {...lessonForm.register("title")} />
            </div>
            <div>
              <Label htmlFor="l-desc">Lesson Description</Label>
              <Textarea id="l-desc" rows={3} {...lessonForm.register("description")} />
            </div>
            <div><Label htmlFor="l-thumb">Lesson Thumbnail HTTPS URL (optional)</Label><Input id="l-thumb" type="url" {...lessonForm.register("thumbnailReference")} /></div>
            {Object.entries(lessonForm.formState.errors).map(([key, error]) => <p role="alert" className="text-xs text-[#b3261e]" key={key}>{key}: {error.message}</p>)}
            <div>
              <Label htmlFor="l-dur">Estimated Duration (seconds)</Label>
              <Input id="l-dur" type="number" min={0} {...lessonForm.register("durationSeconds")} />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3.5 py-2.5">
              <span className="text-sm font-medium">Allow Free Preview</span>
              <Switch
                checked={lessonIsPreview}
                onCheckedChange={(v) => lessonForm.setValue("isPreview", v)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setLessonDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={lessonForm.formState.isSubmitting}>
                {editingLesson ? "Save Lesson" : "Create Lesson"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Category Dialog */}
      <Dialog open={categoryDialogOpen} onOpenChange={setCategoryDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create Course Category</DialogTitle>
            <DialogDescription>Organize spiritual courses into discoverable pillars.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateCategory} className="space-y-4">
            <div>
              <Label htmlFor="cat-name">Name</Label>
              <Input
                id="cat-name"
                required
                value={catName}
                onChange={(e) => {
                  setCatName(e.target.value);
                  setCatSlug(slugify(e.target.value));
                }}
              />
            </div>
            <div>
              <Label htmlFor="cat-slug">Slug</Label>
              <Input
                id="cat-slug"
                required
                value={catSlug}
                onChange={(e) => setCatSlug(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="cat-desc">Description</Label>
              <Textarea
                id="cat-desc"
                required
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCategoryDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={catBusy}>
                Create Category
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Mobile App Course Preview Modal */}
      <Dialog open={previewCourseOpen} onOpenChange={setPreviewCourseOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Mobile Course Preview</DialogTitle>
            <DialogDescription>
              How this course appears to seekers in the Coach Dr. Venktesh Flutter app.
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-4 rounded-2xl border border-[var(--border-gold)] bg-[#fff9ed] p-5 text-[#24182a]">
              {detail.thumbnailReference && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={detail.thumbnailReference}
                  alt={detail.title}
                  className="h-44 w-full rounded-xl object-cover"
                />
              )}
              <div className="flex items-center justify-between text-xs font-semibold text-[#42144f]">
                <span>{detail.category.name}</span>
                <span>{detail.difficultyLevel}</span>
              </div>
              <h3 className="font-display text-2xl font-bold text-[#42144f]">{detail.title}</h3>
              <p className="text-sm leading-relaxed">{detail.fullDescription}</p>
              <div className="rounded-xl bg-white p-3 text-xs space-y-1.5 border border-[#f5edf7]">
                <p className="font-semibold text-[#42144f]">
                  Published Curriculum ({detail.lessons.filter((l) => l.publicationStatus === "PUBLISHED").length}{" "}
                  / {detail.lessons.length} lessons live)
                </p>
                {detail.lessons.map((l, i) => (
                  <div key={l.id} className="flex justify-between">
                    <span>
                      {i + 1}. {l.title}{" "}
                      {l.publicationStatus !== "PUBLISHED" && (
                        <em className="text-[#9a6700]">({l.publicationStatus})</em>
                      )}
                    </span>
                    <span>{formatDuration(l.durationSeconds)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewCourseOpen(false)}>
              Close Preview
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
