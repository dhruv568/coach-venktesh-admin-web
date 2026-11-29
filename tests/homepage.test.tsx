import * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HomepageClient } from "@/components/features/homepage/homepage-client";
import { type Homepage, validateSection, validHttps } from "@/components/features/homepage/homepage-model";

const { request, confirm, toast } = vi.hoisted(() => ({ request: vi.fn(), confirm: vi.fn(), toast: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ apiRequest: request }));
vi.mock("@/lib/api/endpoints", () => ({ adminApi: { listCourses: vi.fn() } }));
vi.mock("@/components/providers/app-providers", () => ({ useAdminUi: () => ({ confirm, toast }) }));
const fixture: Homepage = { versionNumber: 7, publishedAt: null, banners: [], homeCategories: [], featuredCourseIds: [], featuredCourses: [], testimonials: [], socialLinks: { instagramUrl: "", youtubeUrl: "", facebookUrl: "", websiteUrl: "" } };
function mount() { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><HomepageClient /></QueryClientProvider>); }
async function editWebsite() {
  mount(); await screen.findByText("Homepage Management");
  fireEvent.click(screen.getByRole("button", { name: "Social links" }));
  fireEvent.change(screen.getByLabelText("Official website (HTTPS)"), { target: { value: "https://example.org/official" } });
}
describe("Homepage publication safeguards", () => {
  beforeEach(() => { vi.clearAllMocks(); request.mockResolvedValue(structuredClone(fixture)); confirm.mockResolvedValue(true); });
  it("publishes only the selected section through the authenticated BFF with confirmation", async () => {
    await editWebsite(); fireEvent.click(screen.getByRole("button", { name: "Publish section" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("/api/admin/homepage/social-links", expect.objectContaining({ method: "PUT", confirm: true, body: expect.objectContaining({ websiteUrl: "https://example.org/official" }) })));
    expect(confirm).toHaveBeenCalled();
  });
  it("does not mutate when publication confirmation is declined", async () => {
    confirm.mockResolvedValue(false); await editWebsite(); fireEvent.click(screen.getByRole("button", { name: "Publish section" }));
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(request.mock.calls.every(([, options]) => options?.method !== "PUT")).toBe(true);
  });
  it("rejects publication if the server version changed", async () => {
    await editWebsite(); request.mockResolvedValue({ ...fixture, versionNumber: 8 });
    fireEvent.click(screen.getByRole("button", { name: "Publish section" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining("Homepage changed"), "error"));
    expect(request.mock.calls.every(([, options]) => options?.method !== "PUT")).toBe(true);
  });
  it("rejects active testimonials without verified consent", () => {
    expect(validateSection("testimonials", { ...fixture, testimonials: [{ id: "test", studentName: "Approved display name", quote: "Authorized testimonial", rating: 5, active: true, order: 0, consentGiven: false }] })).toContain("consent");
  });
  it("rejects insecure references and embedded credentials", () => {
    for (const url of ["javascript:alert(1)", "http://example.org/a.jpg", "https://user:password@example.org/a.jpg", "not a URL"]) expect(validHttps(url)).toBe(false);
    expect(validHttps("https://example.org/a.jpg")).toBe(true);
  });
  it("rejects reversed banner publication dates", () => {
    expect(validateSection("banners", { ...fixture, banners: [{ id: "test", title: "Test", subtitle: "", ctaLabel: "View", ctaRoute: "/courses", active: true, order: 0, publishStartAt: "2026-12-02T00:00:00Z", publishEndAt: "2026-12-01T00:00:00Z" }] })).toContain("end must follow");
  });
});

