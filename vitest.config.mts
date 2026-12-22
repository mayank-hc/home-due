import { defineConfig } from "vitest/config";
export default defineConfig({
  // Each embedded PostgreSQL instance allocates its own WASM memory.
  test: { include: ["tests/**/*.test.ts"], testTimeout: 60000, maxWorkers: 1 },
});
