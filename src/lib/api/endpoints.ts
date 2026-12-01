"use client";

import { apiRequest, buildQuery } from "./client";
import type {
  AdminBookingDetail,
  AdminBookingItem,
  AdminCategory,
  AdminCourseDetail,
  AdminCourseListItem,
  AdminLiveSession,
  AdminLiveSessionDetail,
  AdminPaymentsResponse,
  AdminSessionMe,
  AdminUserDetail,
  AdminUserListItem,
  AuditLogItem,
  ConsultationServiceItem,
  CourseEnrollmentItem,
  DashboardOverview,
  MuxPreviewMediaResponse,
  MuxUploadInitResponse,
  NotificationsOverviewResponse,
  PaginatedResponse,
  RemoteConfigOverview,
  RemoteConfigPayload,
  RepairActionDefinition,
  RolePermissionsMatrixResponse,
  SystemDiagnosticsResponse,
  ZoomConfigInspection,
} from "./types";

export const adminApi = {
  // Auth
  requestOtp: (phone: string) =>
    apiRequest<{ challengeId: string; expiresAt: string; resendAt: string; devOtp?: string }>(
      "/api/auth/request-otp",
      { method: "POST", body: { phone }, skipAuthRedirect: true },
    ),

  verifyOtp: (challengeId: string, code: string) =>
    apiRequest<AdminSessionMe>("/api/auth/verify-otp", {
      method: "POST",
      body: { challengeId, code },
      skipAuthRedirect: true,
    }),

  getSession: (signal?: AbortSignal) =>
    apiRequest<AdminSessionMe>("/api/auth/session", { signal, skipAuthRedirect: true }),

  logout: () =>
    apiRequest<{ success: boolean }>("/api/auth/logout", {
      method: "POST",
      skipAuthRedirect: true,
    }),

  requestStepUpOtp: () =>
    apiRequest<{ challengeId: string; expiresAt: string; resendAt: string; devOtp?: string }>(
      "/api/auth/step-up/request-otp",
      { method: "POST" },
    ),

  verifyStepUpOtp: (challengeId: string, code: string) =>
    apiRequest<{ reverified: boolean; lastReverifiedAt: string }>("/api/auth/step-up/verify-otp", {
      method: "POST",
      body: { challengeId, code },
    }),

  // Dashboard
  getDashboard: (signal?: AbortSignal) =>
    apiRequest<DashboardOverview>("/api/admin/dashboard", { signal }),

  // Users & Roles
  listUsers: (
    params: { page?: number; pageSize?: number; search?: string; role?: string; status?: string },
    signal?: AbortSignal,
  ) =>
    apiRequest<PaginatedResponse<AdminUserListItem>>(
      `/api/admin/users${buildQuery(params)}`,
      { signal },
    ),

  getUserDetail: (userId: string, signal?: AbortSignal) =>
    apiRequest<AdminUserDetail>(`/api/admin/users/${userId}`, { signal }),

  updateUserStatus: (userId: string, status: string, reason?: string) =>
    apiRequest<{ id: string; status: string; revokedSessionCount: number }>(
      `/api/admin/users/${userId}/status`,
      {
        method: "PATCH",
        confirm: true,
        body: { status, ...(reason ? { reason } : {}) },
      },
    ),

  revokeUserSessions: (userId: string) =>
    apiRequest<{ userId: string; revokedCount: number }>(
      `/api/admin/users/${userId}/revoke-sessions`,
      { method: "POST", confirm: true },
    ),

  updateUserRole: (userId: string, role: string, reason?: string) =>
    apiRequest<{ id: string; role: string; status: string }>(
      `/api/admin/users/${userId}/role`,
      {
        method: "PATCH",
        confirm: true,
        body: { role, ...(reason ? { reason } : {}) },
      },
    ),

  listAuthFailures: (params: { page?: number; pageSize?: number; userId?: string }, signal?: AbortSignal) =>
    apiRequest<PaginatedResponse<{ id: string; userId: string | null; phoneMasked: string; reason: string; requestId: string | null; createdAt: string }>>(
      `/api/admin/users/auth-failures${buildQuery(params)}`,
      { signal },
    ),

  getRolePermissionsMatrix: (signal?: AbortSignal) =>
    apiRequest<RolePermissionsMatrixResponse>("/api/admin/roles/permissions", { signal }),

  // Categories, Courses, Modules, Lessons, Mux, Enrollments
  listCategories: (signal?: AbortSignal) =>
    apiRequest<PaginatedResponse<AdminCategory>>("/api/admin/categories?page=1&pageSize=50", {
      signal,
    }),

  createCategory: (payload: {
    name: string;
    slug: string;
    description: string;
    displayOrder?: number;
    isActive?: boolean;
  }) => apiRequest<AdminCategory>("/api/admin/categories", { method: "POST", body: payload }),

  updateCategory: (
    id: string,
    payload: Partial<{ name: string; description: string; displayOrder: number; isActive: boolean }>,
  ) => apiRequest<AdminCategory>(`/api/admin/categories/${id}`, { method: "PATCH", body: payload }),

  listCourses: (
    params: {
      page?: number;
      pageSize?: number;
      search?: string;
      categoryId?: string;
      publicationStatus?: string;
      visibility?: string;
    },
    signal?: AbortSignal,
  ) =>
    apiRequest<PaginatedResponse<AdminCourseListItem>>(
      `/api/admin/courses${buildQuery(params)}`,
      { signal },
    ),

  getCourseDetail: (courseId: string, signal?: AbortSignal) =>
    apiRequest<AdminCourseDetail>(`/api/admin/courses/${courseId}`, { signal }),

  createCourse: (payload: Record<string, unknown>) =>
    apiRequest<AdminCourseListItem>("/api/admin/courses", { method: "POST", body: payload }),

  updateCourse: (courseId: string, payload: Record<string, unknown>) =>
    apiRequest<AdminCourseListItem>(`/api/admin/courses/${courseId}`, {
      method: "PATCH",
      body: payload,
    }),

  setCoursePublication: (courseId: string, publicationStatus: "DRAFT" | "PUBLISHED") =>
    apiRequest<AdminCourseListItem>(`/api/admin/courses/${courseId}/publication`, {
      method: "POST",
      body: { publicationStatus },
    }),

  archiveCourse: (courseId: string) =>
    apiRequest<AdminCourseListItem>(`/api/admin/courses/${courseId}/archive`, {
      method: "POST",
      confirm: true,
    }),

  createModule: (courseId: string, payload: { title: string; description?: string | null }) =>
    apiRequest(`/api/admin/courses/${courseId}/modules`, { method: "POST", body: payload }),

  updateModule: (
    courseId: string,
    moduleId: string,
    payload: { title?: string; description?: string | null; displayOrder?: number },
  ) =>
    apiRequest(`/api/admin/courses/${courseId}/modules/${moduleId}`, {
      method: "PATCH",
      body: payload,
    }),

  deleteModule: (courseId: string, moduleId: string) =>
    apiRequest(`/api/admin/courses/${courseId}/modules/${moduleId}`, { method: "DELETE" }),

  createLesson: (courseId: string, payload: Record<string, unknown>) =>
    apiRequest(`/api/admin/courses/${courseId}/lessons`, { method: "POST", body: payload }),

  updateLesson: (courseId: string, lessonId: string, payload: Record<string, unknown>) =>
    apiRequest(`/api/admin/courses/${courseId}/lessons/${lessonId}`, {
      method: "PATCH",
      body: payload,
    }),

  reorderLessons: (courseId: string, lessonIds: string[]) =>
    apiRequest(`/api/admin/courses/${courseId}/lessons/reorder`, {
      method: "PUT",
      body: { lessonIds },
    }),

  publishLesson: (courseId: string, lessonId: string) =>
    apiRequest(`/api/admin/courses/${courseId}/lessons/${lessonId}/publish`, { method: "POST" }),

  prepareMuxUpload: (courseId: string, lessonId: string, payload: Record<string, unknown>) =>
    apiRequest<MuxUploadInitResponse>(
      `/api/admin/courses/${courseId}/lessons/${lessonId}/mux-upload`,
      { method: "POST", body: payload },
    ),

  cancelMuxUpload: (courseId: string, lessonId: string) =>
    apiRequest(`/api/admin/courses/${courseId}/lessons/${lessonId}/mux-upload/cancel`, {
      method: "POST",
    }),

  refreshMuxStatus: (courseId: string, lessonId: string) =>
    apiRequest(`/api/admin/courses/${courseId}/lessons/${lessonId}/mux-refresh`, {
      method: "POST",
    }),

  archiveMuxVideo: (courseId: string, lessonId: string, deleteRemoteAsset = false) =>
    apiRequest(`/api/admin/courses/${courseId}/lessons/${lessonId}/mux-archive`, {
      method: "POST",
      confirm: true,
      body: { deleteRemoteAsset },
    }),

  previewMuxMedia: (courseId: string, lessonId: string) =>
    apiRequest<MuxPreviewMediaResponse>(
      `/api/admin/courses/${courseId}/lessons/${lessonId}/preview-media`,
    ),

  listCourseEnrollments: (courseId: string, page = 1, signal?: AbortSignal) =>
    apiRequest<PaginatedResponse<CourseEnrollmentItem>>(
      `/api/admin/courses/${courseId}/enrollments?page=${page}&pageSize=25`,
      { signal },
    ),

  grantCourseEnrollment: (courseId: string, userId: string, reason?: string) =>
    apiRequest<CourseEnrollmentItem>(`/api/admin/courses/${courseId}/enrollments`, {
      method: "POST",
      confirm: true,
      body: { userId, ...(reason ? { reason } : {}) },
    }),

  updateEnrollmentStatus: (
    enrollmentId: string,
    enrollmentStatus: "ACTIVE" | "REVOKED",
    reason?: string,
  ) =>
    apiRequest<CourseEnrollmentItem>(`/api/admin/enrollments/${enrollmentId}`, {
      method: "PATCH",
      confirm: true,
      body: { enrollmentStatus, ...(reason ? { reason } : {}) },
    }),

  // Live Classes & Zoom
  listLiveSessions: (
    params: { page?: number; pageSize?: number; filter?: string; search?: string },
    signal?: AbortSignal,
  ) =>
    apiRequest<
      PaginatedResponse<AdminLiveSession> & { zoomStatus: ZoomConfigInspection }
    >(`/api/admin/live-sessions${buildQuery(params)}`, { signal }),

  getLiveSessionDetail: (sessionId: string, signal?: AbortSignal) =>
    apiRequest<AdminLiveSessionDetail>(`/api/admin/live-sessions/${sessionId}`, { signal }),

  createLiveSession: (payload: Record<string, unknown>) =>
    apiRequest<AdminLiveSession>("/api/admin/live-sessions", { method: "POST", body: payload }),

  updateLiveSession: (sessionId: string, payload: Record<string, unknown>) =>
    apiRequest<AdminLiveSession>(`/api/admin/live-sessions/${sessionId}`, {
      method: "PATCH",
      body: payload,
    }),

  cancelLiveSession: (sessionId: string, reason?: string) =>
    apiRequest<AdminLiveSession>(`/api/admin/live-sessions/${sessionId}/cancel`, {
      method: "POST",
      body: reason ? { reason } : {},
    }),

  createLiveSessionZoomMeeting: (sessionId: string) =>
    apiRequest<AdminLiveSession>(`/api/admin/live-sessions/${sessionId}/zoom/create`, {
      method: "POST",
      body: {},
    }),

  syncLiveSessionZoomMeeting: (sessionId: string) =>
    apiRequest<AdminLiveSession>(`/api/admin/live-sessions/${sessionId}/zoom/sync`, {
      method: "POST",
      body: {},
    }),

  startLiveSessionAsHost: (sessionId: string) =>
    apiRequest<{ sessionId: string; zoomMeetingId: string; sessionStatus: string; startUrl: string }>(
      `/api/admin/live-sessions/${sessionId}/start`,
      { method: "POST", body: {} },
    ),

  configureLiveSessionParticipants: (
    sessionId: string,
    payload: { accessType?: string; courseId?: string | null; userIds: string[] },
  ) =>
    apiRequest<AdminLiveSessionDetail>(`/api/admin/live-sessions/${sessionId}/participants`, {
      method: "PUT",
      body: payload,
    }),

  listZoomMeetings: (params: { type?: string; pageSize?: number }, signal?: AbortSignal) =>
    apiRequest<{ items: Array<Record<string, unknown>>; nextPageToken?: string }>(
      `/api/admin/zoom/meetings${buildQuery(params)}`,
      { signal },
    ),

  // Consultations & Bookings
  listConsultations: (signal?: AbortSignal) =>
    apiRequest<{
      services: ConsultationServiceItem[];
      availabilityRules: Array<{
        id: string;
        serviceId: string | null;
        dayOfWeek: number;
        startTime: string;
        endTime: string;
        slotDurationMinutes: number;
        isActive: boolean;
        timezone: string;
      }>;
      availabilityOverrides: Array<{
        id: string;
        serviceId: string | null;
        overrideDate: string;
        isUnavailable: boolean;
        startTime: string | null;
        endTime: string | null;
        reason: string | null;
      }>;
    }>("/api/admin/consultations", { signal }),

  createConsultation: (payload: Record<string, unknown>) =>
    apiRequest<ConsultationServiceItem>("/api/admin/consultations", {
      method: "POST",
      body: payload,
    }),

  updateConsultation: (id: string, payload: Record<string, unknown>) =>
    apiRequest<ConsultationServiceItem>(`/api/admin/consultations/${id}`, {
      method: "PATCH",
      body: payload,
    }),

  listBookings: (
    params: {
      page?: number;
      pageSize?: number;
      status?: string;
      consultationServiceId?: string;
      search?: string;
      from?: string;
      to?: string;
    },
    signal?: AbortSignal,
  ) =>
    apiRequest<PaginatedResponse<AdminBookingItem>>(
      `/api/admin/bookings${buildQuery(params)}`,
      { signal },
    ),

  getBookingDetail: (bookingId: string, signal?: AbortSignal) =>
    apiRequest<AdminBookingDetail>(`/api/admin/bookings/${bookingId}`, { signal }),

  updateBookingStatus: (
    bookingId: string,
    status: "CONFIRMED" | "CANCELLED" | "COMPLETED",
    reason?: string,
  ) =>
    apiRequest(`/api/admin/bookings/${bookingId}/status`, {
      method: "PATCH",
      body: { status, ...(reason ? { reason } : {}) },
    }),

  rescheduleBooking: (bookingId: string, newStartAt: string, reason?: string) =>
    apiRequest(`/api/admin/bookings/${bookingId}/reschedule`, {
      method: "POST",
      body: { newStartAt, ...(reason ? { reason } : {}) },
    }),

  createBookingZoomMeeting: (bookingId: string) =>
    apiRequest(`/api/admin/bookings/${bookingId}/zoom/create`, { method: "POST", body: {} }),

  startBookingMeetingAsHost: (bookingId: string) =>
    apiRequest<{ bookingId: string; zoomMeetingId: string; startUrl: string }>(
      `/api/admin/bookings/${bookingId}/start`,
      { method: "POST", body: {} },
    ),

  getServiceAvailability: (serviceId: string, from: string, to: string) =>
    apiRequest<{ slots: Array<{ startAt: string; endAt: string }> }>(
      `/api/admin/consultations/${serviceId}/availability${buildQuery({ from, to })}`,
    ),

  // Payments
  listPayments: (
    params: { page?: number; pageSize?: number; status?: string; purpose?: string; search?: string },
    signal?: AbortSignal,
  ) =>
    apiRequest<AdminPaymentsResponse>(`/api/admin/payments${buildQuery(params)}`, { signal }),

  // Notifications
  getNotificationsOverview: (signal?: AbortSignal) =>
    apiRequest<NotificationsOverviewResponse>("/api/admin/notifications/overview", { signal }),

  // Remote Config & App Updates
  getRemoteConfigOverview: (signal?: AbortSignal) =>
    apiRequest<RemoteConfigOverview>("/api/admin/remote-config", { signal }),

  saveRemoteConfigDraft: (configPayload: RemoteConfigPayload, changeSummary: string) =>
    apiRequest("/api/admin/remote-config/drafts", {
      method: "POST",
      body: { configPayload, changeSummary },
    }),

  previewRemoteConfigVersion: (versionId: string) =>
    apiRequest<{
      candidateVersion: { id: string; versionNumber: number; status: string; changeSummary: string | null };
      activeVersionNumber: number;
      changedSections: string[];
      currentPayload: RemoteConfigPayload;
      candidatePayload: RemoteConfigPayload;
    }>(`/api/admin/remote-config/versions/${versionId}/preview`),

  publishRemoteConfigVersion: (versionId: string) =>
    apiRequest(`/api/admin/remote-config/versions/${versionId}/publish`, {
      method: "POST",
      confirm: true,
    }),

  restoreRemoteConfigVersion: (versionId: string) =>
    apiRequest(`/api/admin/remote-config/versions/${versionId}/restore`, {
      method: "POST",
      confirm: true,
    }),

  updateAppUpdates: (appUpdates: RemoteConfigPayload["appUpdates"], changeSummary: string) =>
    apiRequest("/api/admin/app-updates", {
      method: "PUT",
      confirm: true,
      body: { appUpdates, changeSummary },
    }),

  // Diagnostics, Troubleshooting & Audit Logs
  getDiagnostics: (signal?: AbortSignal) =>
    apiRequest<SystemDiagnosticsResponse>("/api/admin/troubleshooting/diagnostics", { signal }),

  diagnoseUser: (query: string) =>
    apiRequest<Record<string, unknown>>(
      `/api/admin/troubleshooting/users${buildQuery({ query })}`,
    ),

  diagnoseCourses: (signal?: AbortSignal) =>
    apiRequest<Record<string, unknown>>("/api/admin/troubleshooting/courses", { signal }),

  diagnoseBookings: (signal?: AbortSignal) =>
    apiRequest<Record<string, unknown>>("/api/admin/troubleshooting/bookings", { signal }),

  diagnoseMux: (signal?: AbortSignal) =>
    apiRequest<Record<string, unknown>>("/api/admin/troubleshooting/mux", { signal }),

  diagnoseZoom: (signal?: AbortSignal) =>
    apiRequest<Record<string, unknown>>("/api/admin/troubleshooting/zoom", { signal }),

  listRepairActions: (signal?: AbortSignal) =>
    apiRequest<{ actions: RepairActionDefinition[] }>("/api/admin/troubleshooting/actions", {
      signal,
    }),

  previewRepairAction: (
    actionKey: string,
    targetOrPayload?: string | { targetId?: string; incidentIds?: string[] },
  ) => {
    const body =
      typeof targetOrPayload === "string"
        ? { targetId: targetOrPayload }
        : targetOrPayload ?? {};
    return apiRequest<{
      action: RepairActionDefinition;
      impactPreview: { affectedCount: number; description: string; [k: string]: unknown };
    }>(`/api/admin/troubleshooting/actions/${actionKey}/preview`, {
      method: "POST",
      body,
    });
  },

  executeRepairAction: (
    actionKey: string,
    targetOrPayload?:
      | string
      | {
          targetId?: string;
          incidentIds?: string[];
          reason?: string;
          resolutionType?: "MANUAL_ACKNOWLEDGMENT" | "VERIFIED_TECHNICAL_RECOVERY";
        },
    idempotencyKey?: string,
  ) => {
    const payload =
      typeof targetOrPayload === "string"
        ? { targetId: targetOrPayload }
        : targetOrPayload ?? {};
    return apiRequest<{
      operationId: string;
      idempotentReplay: boolean;
      canRollback: boolean;
      executionResult: unknown;
    }>(`/api/admin/troubleshooting/actions/${actionKey}/execute`, {
      method: "POST",
      confirm: true,
      body: {
        ...payload,
        idempotencyKey: idempotencyKey || `web_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      },
    });
  },

  rollbackRepairOperation: (operationId: string) =>
    apiRequest(`/api/admin/troubleshooting/operations/${operationId}/rollback`, {
      method: "POST",
      confirm: true,
    }),

  listAuditLogs: (
    params: { page?: number; pageSize?: number; actionType?: string; targetResource?: string; result?: string },
    signal?: AbortSignal,
  ) =>
    apiRequest<PaginatedResponse<AuditLogItem>>(`/api/admin/audit-logs${buildQuery(params)}`, {
      signal,
    }),
};
