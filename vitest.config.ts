import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: ["packages/*", "apps/*"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      exclude: ["**/*.config.*", "**/dist/**", "**/*.test.*", "**/e2e/**"],
      thresholds: { statements: 75, branches: 65, functions: 72, lines: 75 },
    },
  },
});
