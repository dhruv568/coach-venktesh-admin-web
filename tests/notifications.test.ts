import { beforeEach, describe, expect, it, vi } from "vitest";
const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ apiRequest: request, buildQuery: (p: Record<string, unknown>) => "?" + new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined).map(([k,v]) => [k,String(v)])) }));
import { notificationApi } from "@/components/features/notifications/notification-api";
const input = { category: "SELECTED_USERS", audienceType: "SELECTED_USERS", userIds: ["11111111-1111-4111-8111-111111111111"], title: "Test announcement", body: "Authorized fixture only", channelId: "announcements", scheduledFor: "2099-01-01T00:00:00.000Z" };
describe("Notification backend contracts (mocked; no dispatch)", () => {
 beforeEach(() => { request.mockReset(); });
 it("audience preview never invokes campaign creation", async () => { await notificationApi.preview(input); expect(request).toHaveBeenCalledTimes(1); expect(request).toHaveBeenCalledWith("/api/admin/notifications/preview", { method: "POST", body: input }); });
 it("carries confirmation, targeting, schedule and stable idempotency on submission", async () => { await notificationApi.create(input, "stable-key-123"); await notificationApi.create(input, "stable-key-123"); expect(request).toHaveBeenNthCalledWith(2, "/api/admin/notifications/campaigns", { method: "POST", confirm: true, body: { ...input, idempotencyKey: "stable-key-123" } }); });
 it.each(["cancel", "retry"] as const)("requires confirmation for %s", async action => { await notificationApi.action("campaign-id", action); expect(request).toHaveBeenCalledWith(`/api/admin/notifications/campaigns/campaign-id/${action}`, { method: "POST", confirm: true }); });
 it("propagates provider failures instead of simulating success", async () => { request.mockRejectedValue(new Error("Firebase unavailable")); await expect(notificationApi.create(input, "stable-key-123")).rejects.toThrow("Firebase unavailable"); });
});
