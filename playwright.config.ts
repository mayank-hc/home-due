import { defineConfig } from "@playwright/test";
import { randomBytes } from "node:crypto";
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:3109",
    viewport: { width: 390, height: 844 },
  },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3109",
    url: "http://127.0.0.1:3109",
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      PHOTO_STORAGE_KEY: "fixture-storage",
      INSURANCE_KEY_V1: randomBytes(32).toString("hex"),
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3110",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
