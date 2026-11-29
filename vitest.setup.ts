import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// Mock server-only so Vitest can test server BFF modules cleanly.
vi.mock("server-only", () => ({}));
