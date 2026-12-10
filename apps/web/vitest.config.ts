import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    name: "web",
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    // jsdom workers are slow to boot on synced/slow disks; limit parallelism to avoid start timeouts.
    maxWorkers: 2,
    // Vitest requires projects with different worker limits to run in separate groups.
    sequence: { groupOrder: 1 },
    testTimeout: 20_000,
  },
});
