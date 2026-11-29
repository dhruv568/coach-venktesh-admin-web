"use client";
import { apiRequest, buildQuery } from "@/lib/api/client";
export const campaignCategories = ["GENERAL_ANNOUNCEMENT", "COURSE_UPDATE", "NEW_COURSE_ANNOUNCEMENT", "LIVE_SESSION_ANNOUNCEMENT", "LIVE_SESSION_REMINDER", "LIVE_SESSION_RESCHEDULED", "LIVE_SESSION_CANCELLED", "BOOKING_CONFIRMATION", "BOOKING_REMINDER", "BOOKING_RESCHEDULED", "BOOKING_CANCELLED", "SELECTED_USERS"] as const;
export const campaignAudiences = ["ALL_OPTED_IN", "COURSE_ENROLLED", "LIVE_SESSION_REGISTERED", "LIVE_SESSION_ELIGIBLE", "BOOKING_OWNER", "SELECTED_USERS"] as const;
export interface CampaignInput { category: string; audienceType: string; title: string; body: string; channelId: string; route?: string; scheduledFor?: string; entityType?: string; entityId?: string; userIds?: string[]; }
export interface Campaign { id: string; title: string; body: string; status: string; category: string; audienceType: string; targetUserCount: number; targetDeviceCount: number; acceptedCount: number; failedCount: number; scheduledFor: string | null; createdAt: string; lastErrorSummary?: string | null; }
export interface CampaignDetail extends Campaign { deliveries: { id: string; recipientName: string; recipientPhoneMasked: string; platform: string; status: string; providerAccepted: boolean; deliveryConfirmed: boolean }[]; jobs: { id: string; status: string; attemptCount?: number }[]; }
export interface CampaignPreview { targetUserCount: number; targetDeviceCount: number; entitySummary: string; firebaseReady: boolean; firebaseSummary: string; }
export const notificationApi = {
  preview: (body: CampaignInput) => apiRequest<CampaignPreview>("/api/admin/notifications/preview", { method: "POST", body }),
  create: (body: CampaignInput, idempotencyKey: string) => apiRequest<{ campaign: Campaign }>("/api/admin/notifications/campaigns", { method: "POST", body: { ...body, idempotencyKey }, confirm: true }),
  list: (params: { page: number; search?: string; status?: string }, signal?: AbortSignal) => apiRequest<{ items: Campaign[]; total: number }>(`/api/admin/notifications/campaigns${buildQuery({ ...params, pageSize: 20 })}`, { signal }),
  detail: (id: string, signal?: AbortSignal) => apiRequest<CampaignDetail>(`/api/admin/notifications/campaigns/${encodeURIComponent(id)}`, { signal }),
  action: (id: string, action: "cancel" | "retry") => apiRequest(`/api/admin/notifications/campaigns/${encodeURIComponent(id)}/${action}`, { method: "POST", confirm: true }),
};
