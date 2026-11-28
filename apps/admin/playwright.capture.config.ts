import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Same sources as the dev script: shared local defaults, then optional personal overrides.
// Values already present in the environment win.
for (const name of ['.env.development.local', '.env.development']) {
  const file = fileURLToPath(new URL('../../' + name, import.meta.url))
  if (existsSync(file)) process.loadEnvFile(file)
}

/**
 * Runs only `e2e/capture-pages.ts` against an already running local dev server. Kept apart from
 * `playwright.config.ts` so the screenshot pass never joins the E2E suite or starts its servers.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: 'capture-pages.ts',
  workers: 1,
  reporter: 'line',
  use: {
    baseURL: `http://127.0.0.1:${process.env.ADMIN_DEV_PORT?.trim() || 3418}`,
    viewport: { width: 1440, height: 900 },
    // Edge ships with Windows; set PLAYWRIGHT_CHANNEL=chrome (or leave unset elsewhere) to change.
    channel:
      process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
  },
})
