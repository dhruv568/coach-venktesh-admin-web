import * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SupportChatClient, messageReceipt, type ChatMessage } from "@/components/features/chat/support-chat-client";

const { request, toast, confirm } = vi.hoisted(() => ({ request: vi.fn(), toast: vi.fn(), confirm: vi.fn().mockResolvedValue(true) }));
vi.mock("@/lib/api/client", async (importOriginal) => ({ ...await importOriginal<typeof import("@/lib/api/client")>(), apiRequest: request }));
vi.mock("@/components/providers/app-providers", () => ({ useAdminUi: () => ({ toast, confirm }) }));
const conversationId = "11111111-1111-4111-8111-111111111111";
const conversation = { id: conversationId, studentName: "Test Student", status: "OPEN", adminUnreadCount: 1, lastMessagePreview: "Please help", lastMessageAt: null, isBlockedByStudent: false, assignedAdminId: null };
const message: ChatMessage = { id: "m1", clientMessageId: "c1", senderRole: "SUPPORT_ADMIN", senderName: "Support", textContent: "Welcome", messageType: "TEXT", createdAt: "2026-11-29T12:00:00Z", readAt: null, deliveredAt: null };
function mount() { const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } }); return render(<QueryClientProvider client={client}><SupportChatClient /></QueryClientProvider>); }
beforeEach(() => {
  vi.clearAllMocks();
  request.mockImplementation(async (path: string) => {
    if (path.includes("/reports")) return { items: [], total: 0 };
    if (path.includes("/messages")) return { items: [message], nextCursor: null, hasMore: false };
    if (path === `/api/admin/chat/conversations/${conversationId}`) return { ...conversation, student: { name: "Test Student", phoneMasked: "***1234", emailMasked: null, status: "ACTIVE" } };
    return { items: [conversation], total: 1, totalUnreadConversations: 1 };
  });
});
describe("support chat", () => {
  it("uses authoritative receipts without fabricating delivery", () => {
    expect(messageReceipt(message)).toBe("Sent");
    expect(messageReceipt({ ...message, deliveredAt: "2026-11-29T12:00:01Z" })).toBe("Delivered");
    expect(messageReceipt({ ...message, readAt: "2026-11-29T12:00:02Z" })).toBe("Read");
  });
  it("loads messages through BFF and marks read only on explicit action", async () => {
    mount(); fireEvent.click(await screen.findByRole("button", { name: /Test Student/ }));
    await screen.findByText("Welcome");
    expect(request.mock.calls.some(([path]) => path.endsWith("/read"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /Mark as read/ }));
    await waitFor(() => expect(request).toHaveBeenCalledWith(`/api/admin/chat/conversations/${conversationId}/read`, { method: "POST" }));
    expect(request.mock.calls.every(([path]) => path.startsWith("/api/admin/chat/"))).toBe(true);
  });
  it("reuses the failed message id when retrying so a lost response cannot duplicate a reply", async () => {
    const implementation = request.getMockImplementation()!;
    let sends = 0;
    request.mockImplementation(async (path, options) => {
      if (options?.method === "POST" && path.endsWith("/messages")) { sends++; if (sends === 1) throw new Error("Connection interrupted"); return { message, idempotentReplay: true }; }
      return implementation(path, options);
    });
    mount(); fireEvent.click(await screen.findByRole("button", { name: /Test Student/ })); await screen.findByText("Welcome");
    fireEvent.change(screen.getByLabelText("Support reply"), { target: { value: "Happy to help." } });
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));
    fireEvent.click(await screen.findByRole("button", { name: "Retry failed reply" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Reply sent.", "success"));
    const sent = request.mock.calls.filter(([path, options]) => path.endsWith("/messages") && options?.method === "POST");
    expect(sent).toHaveLength(2);
    expect(sent[0][1].body).toEqual(sent[1][1].body);
    expect(sent[0][1].body).toMatchObject({ text: "Happy to help.", messageType: "TEXT" });
  });
});
