import { z } from "zod";
import { CourseFormSchema, LessonFormSchema } from "@/lib/validation/schemas";

const httpsReference = z.string().trim().max(500).refine((value) => {
  if (!value) return true;
  try { const url = new URL(value); return url.protocol === "https:" && Boolean(url.hostname) && !url.username && !url.password; } catch { return false; }
}, "Use a valid HTTPS image URL without credentials.");
const optionalNumber = (min: number, max: number, integer = false) => z.string().trim().refine((value) => value === "" || (Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max && (!integer || Number.isInteger(Number(value)))), `Enter ${integer ? "a whole number" : "a number"} between ${min} and ${max}, or leave blank.`);

export const CourseEditorSchema = CourseFormSchema.extend({
  thumbnailReference: httpsReference,
  originalPriceInr: optionalNumber(0, 1000000),
  validityDays: optionalNumber(1, 36500, true),
  validityLabel: z.string().trim().max(80),
  deliveryLabel: z.string().trim().max(80),
  deliveryMode: z.enum(["", "RECORDED", "LIVE", "HYBRID", "SELF_PACED"]),
  isNew: z.boolean(),
  outcomesText: z.string().refine((value) => {
    const lines = value.split("\n").map((line) => line.trim()).filter(Boolean);
    return lines.length <= 25 && lines.every((line) => line.length <= 240);
  }, "Use at most 25 outcomes, each up to 240 characters."),
}).refine((value) => value.originalPriceInr === "" || Number(value.originalPriceInr) >= value.priceInr, { path: ["originalPriceInr"], message: "Original price cannot be below the selling price." });

export const LessonEditorSchema = LessonFormSchema.extend({
  moduleId: z.union([z.string().uuid(), z.literal(""), z.null()]).optional(),
  thumbnailReference: httpsReference,
});

export interface CourseDiscoveryFields {
  originalPriceMinor?: number | null;
  validityDays?: number | null;
  validityLabel?: string | null;
  deliveryLabel?: string | null;
  deliveryMode?: "RECORDED" | "LIVE" | "HYBRID" | "SELF_PACED" | null;
  outcomes?: string[];
  benefits?: string[];
  isNew?: boolean;
}
