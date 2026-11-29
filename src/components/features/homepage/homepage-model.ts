export interface Banner {
  id: string; title: string; subtitle: string; description?: string; ctaLabel: string; ctaRoute: string;
  imageUrl?: string | null; active: boolean; order: number;
  actionType?: "route" | "course" | "booking" | "live_session" | "external_url";
  actionTarget?: string | null; aspectRatio?: number | null; publishStartAt?: string | null; publishEndAt?: string | null;
}
export interface Category { id: string; title: string; subtitle: string; route: string; iconKey: string; order: number; visible: boolean }
export interface Testimonial { id: string; studentName: string; quote: string; testimonial?: string; rating: number; avatarUrl?: string | null; photoUrl?: string | null; active: boolean; order: number; consentGiven?: boolean }
export interface SocialLinks { instagramUrl: string; youtubeUrl: string; facebookUrl: string; websiteUrl: string }
export interface Homepage {
  versionNumber: number; publishedAt: string | null; banners: Banner[]; homeCategories: Category[];
  featuredCourseIds: string[]; featuredCourses: { id: string; title: string }[]; testimonials: Testimonial[]; socialLinks: SocialLinks;
}
export type Section = "banners" | "categories" | "featured-courses" | "testimonials" | "social-links";
export function validHttps(value: string): boolean {
  try { const url = new URL(value); return url.protocol === "https:" && !!url.hostname && !url.username && !url.password; } catch { return false; }
}
export function validateSection(section: Section, data: Homepage): string | null {
  if (section === "banners") {
    if (data.banners.length > 20) return "A maximum of 20 banners is supported.";
    for (const b of data.banners) {
      if (!b.title.trim()) return "Every banner requires a title.";
      if (b.imageUrl && !validHttps(b.imageUrl)) return "Banner images must use a valid HTTPS URL without credentials.";
      if (b.actionType === "external_url" && !validHttps(b.actionTarget ?? "")) return "External actions require a valid HTTPS URL.";
      if (b.publishStartAt && !Number.isFinite(Date.parse(b.publishStartAt)) || b.publishEndAt && !Number.isFinite(Date.parse(b.publishEndAt))) return "Publication dates must be valid.";
      if (b.publishStartAt && b.publishEndAt && Date.parse(b.publishStartAt) > Date.parse(b.publishEndAt)) return "Publication end must follow the start.";
      if (b.aspectRatio != null && (!Number.isFinite(b.aspectRatio) || b.aspectRatio < 0.2 || b.aspectRatio > 5)) return "Aspect ratio must be between 0.2 and 5.";
    }
  }
  if (section === "categories" && data.homeCategories.some(c => !c.title.trim() || !/^[a-z0-9_-]+$/.test(c.iconKey))) return "Categories require a title and lowercase icon key.";
  if (section === "testimonials") for (const t of data.testimonials) {
    if (!t.studentName.trim() || !t.quote.trim()) return "Testimonials require a student display name and genuine testimonial text.";
    if (t.active && !t.consentGiven) return "Verify student consent before publishing a testimonial.";
    if (t.avatarUrl && !validHttps(t.avatarUrl)) return "Approved student photos must use a valid HTTPS URL.";
    if (!Number.isInteger(t.rating) || t.rating < 1 || t.rating > 5) return "Ratings must be whole numbers between 1 and 5.";
  }
  if (section === "social-links" && Object.values(data.socialLinks).some(v => v && !validHttps(v))) return "Social links must be blank or valid HTTPS URLs without credentials.";
  return null;
}
export function sectionPayload(section: Section, data: Homepage): object {
  switch (section) {
    case "banners": return { banners: data.banners };
    case "categories": return { homeCategories: data.homeCategories };
    case "featured-courses": return { featuredCourseIds: data.featuredCourseIds };
    case "testimonials": return { testimonials: data.testimonials };
    case "social-links": return data.socialLinks;
  }
}
