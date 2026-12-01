import { z } from "zod";

export const PhoneCountries = [
  { code: "IN", label: "India", dialCode: "+91", digits: 10, pattern: /^[6-9]\d{9}$/ },
  { code: "US", label: "United States / Canada", dialCode: "+1", digits: 10, pattern: /^[2-9]\d{9}$/ },
  { code: "GB", label: "United Kingdom", dialCode: "+44", digits: 10, pattern: /^7\d{9}$/ },
  { code: "AU", label: "Australia", dialCode: "+61", digits: 9, pattern: /^4\d{8}$/ },
] as const;

export const PhoneFormSchema = z.object({
  dialCode: z.string().min(2).max(5),
  nationalNumber: z
    .string()
    .trim()
    .regex(/^\d{9,10}$/, "Enter a valid 9–10 digit mobile number."),
});

export const OtpVerifySchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code."),
});

export const CourseFormSchema = z.object({
  categoryId: z.string().uuid("Select a category."),
  title: z.string().trim().min(2, "Title must be at least 2 characters.").max(200),
  slug: z
    .string()
    .trim()
    .min(2, "Slug is required.")
    .max(220)
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens only."),
  shortDescription: z.string().trim().min(2, "Short description is required.").max(500),
  fullDescription: z.string().trim().min(2, "Full description is required.").max(20000),
  thumbnailReference: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || v.startsWith("https://"), "Thumbnail must be an HTTPS URL.")
    .optional()
    .or(z.literal("")),
  instructorName: z.string().trim().min(2).max(100),
  priceInr: z.coerce.number().min(0, "Price cannot be negative.").max(1000000),
  difficultyLevel: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED", "ALL_LEVELS"]),
  visibility: z.enum(["PUBLIC", "UNLISTED", "ENROLLED_ONLY"]),
  isFeatured: z.boolean(),
});

export const LessonFormSchema = z.object({
  moduleId: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(2, "Lesson title is required.").max(200),
  description: z.string().trim().min(1, "Lesson description is required.").max(10000),
  durationSeconds: z.coerce.number().int().min(0).max(86400),
  isPreview: z.boolean(),
});

export const LiveSessionFormSchema = z.object({
  title: z.string().trim().min(2, "Session title is required.").max(200),
  description: z.string().trim().min(2, "Description is required.").max(10000),
  thumbnailReference: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || v.startsWith("https://"), "Thumbnail must be an HTTPS URL.")
    .optional()
    .or(z.literal("")),
  instructorName: z.string().trim().min(2).max(100),
  coachSubtitle: z.string().trim().max(160).optional().or(z.literal("")),
  joiningNote: z.string().trim().max(200).optional().or(z.literal("")),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date.").refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Select a valid calendar date."),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Select a valid time."),
  timezone: z.string().min(2).max(64).refine((value) => {
    try { new Intl.DateTimeFormat('en', { timeZone: value }); return true; } catch { return false; }
  }, "Select a valid timezone."),
  durationMinutes: z.coerce.number().int().min(5).max(480),
  capacity: z.coerce.number().int().min(1).max(100000),
  accessType: z.enum(["FREE", "ENROLLMENT_RESTRICTED", "PAID", "INVITE_ONLY"]),
  courseId: z.string().uuid().optional().nullable().or(z.literal("")),
  priceInr: z.coerce.number().min(0).max(1000000),
  published: z.boolean(),
  autoCreateZoom: z.boolean(),
}).refine((value) => value.accessType !== "PAID" || Math.round(value.priceInr * 100) > 0, {
  path: ["priceInr"], message: "Paid sessions require a price of at least INR 0.01.",
});

export const SemverRegex = /^\d+\.\d+\.\d+$/;
