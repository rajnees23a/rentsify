import { defineConfig } from "vitest/config";
import path from "path";

// Config for the pure-function/business-logic unit test layer only
// (see tests/README.md for the full test-pyramid plan). These tests import
// plain TypeScript modules under src/lib and never touch a real database,
// a real Supabase project, or real Razorpay credentials -- see
// tests/README.md "Test environment safety" for why that separation
// matters and what still needs a real (non-production) environment.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
