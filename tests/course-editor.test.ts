import { describe, expect, it } from "vitest";
import { CourseEditorSchema, LessonEditorSchema } from "@/components/features/courses/editor-schemas";

const course = {
  categoryId: "c6f2baba-2c89-4bac-8184-2be9ea11e000", title: "A course", slug: "a-course",
  shortDescription: "Short description", fullDescription: "Full description", thumbnailReference: "",
  instructorName: "Coach", priceInr: 99.75, difficultyLevel: "BEGINNER", visibility: "PUBLIC", isFeatured: false,
  originalPriceInr: "100", validityDays: "30", validityLabel: "30 days", deliveryLabel: "Recorded lessons",
  deliveryMode: "RECORDED", isNew: true, outcomesText: "Build skills\nPractice techniques",
};

describe("course editor backend constraints", () => {
  it("preserves fractional selling prices and discovery fields", () => {
    const parsed = CourseEditorSchema.parse(course);
    expect(parsed.priceInr).toBe(99.75);
    expect(parsed.isNew).toBe(true);
    expect(parsed.deliveryMode).toBe("RECORDED");
  });
  it("rejects an original price below the selling price", () => {
    expect(CourseEditorSchema.safeParse({ ...course, originalPriceInr: "90" }).success).toBe(false);
  });
  it("requires integer validity within the backend range", () => {
    for (const validityDays of ["0", "1.5", "36501", "NaN"]) expect(CourseEditorSchema.safeParse({ ...course, validityDays }).success).toBe(false);
    expect(CourseEditorSchema.safeParse({ ...course, validityDays: "", originalPriceInr: "" }).success).toBe(true);
  });
  it("rejects malformed or credential-bearing image references", () => {
    for (const thumbnailReference of ["http://example.com/a.png", "https://", "https://user:secret@example.com/a.png"])
      expect(CourseEditorSchema.safeParse({ ...course, thumbnailReference }).success).toBe(false);
  });
  it("enforces outcome count and length", () => {
    expect(CourseEditorSchema.safeParse({ ...course, outcomesText: Array(26).fill("Outcome").join("\n") }).success).toBe(false);
    expect(CourseEditorSchema.safeParse({ ...course, outcomesText: "a".repeat(241) }).success).toBe(false);
  });
  it("allows unassigned lessons and HTTPS thumbnails", () => {
    expect(LessonEditorSchema.safeParse({ moduleId: "", title: "Lesson", description: "Description", durationSeconds: 300, isPreview: true, thumbnailReference: "https://example.com/lesson.png" }).success).toBe(true);
  });
});
