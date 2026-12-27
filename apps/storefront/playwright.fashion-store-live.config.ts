import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.STOREFRONT_FASHION_STORE_LIVE_PORT || 3428);
const externalBaseURL = process.env.STOREFRONT_FASHION_STORE_LIVE_BASE_URL;
const baseURL = externalBaseURL || `http://127.0.0.1:${port}`;

export default defineConfig({
  globalTeardown: "./e2e/support/restore-fashion-store-preview.ts",
  testDir: "./e2e",
  testMatch: [
    "fashion-store-live-commerce.spec.ts",
    "fashion-store-live-page-layout.spec.ts",
    "fashion-store-v2-acceptance.spec.ts",
  ],
  outputDir: "test-results/fashion-store-live",
  reporter: "list",
  workers: 1,
  use: {
    baseURL,
    contextOptions: { reducedMotion: "reduce" },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [{ name: "fashion-store-live-desktop", use: { ...devices["Desktop Chrome"] } }],
  webServer: externalBaseURL
    ? undefined
    : {
        command: `bun scripts/prepare-theme-preview-fixture.ts fashion-store && bun scripts/prepare-fashion-store-live-e2e.ts && NUXT_TYPECHECK=false STOREFRONT_BUILD_MODE=preview STOREFRONT_EXPERIENCE_FILE=fixtures/experience/.generated/fashion-store-live-e2e-input.json bun run dev -- --host 127.0.0.1 --port ${port}`,
        reuseExistingServer: false,
        timeout: 180_000,
        url: baseURL,
      },
});
