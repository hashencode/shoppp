/**
 * Captures the static admin routes against a running local dev server for visual review.
 * It is not a regression test: it only fails when a page cannot be opened at all.
 *
 *   bun run --cwd apps/admin qa:screenshots
 *   CAPTURE_LABEL=2026-11-30-A3/after CAPTURE_THEME=dark bun run --cwd apps/admin qa:screenshots
 *   CAPTURE_ROUTES=/settings/launch,/catalog/products bun run --cwd apps/admin qa:screenshots
 *
 * Start the app first with `bun run --cwd apps/admin dev`. Output goes to the git-ignored
 * `.artifacts/screenshots/<CAPTURE_LABEL or date-admin-pages>/<theme>/` at the repository root. The route
 * list comes from `routes.config.ts`, so new pages are picked up without editing this file.
 */
import { expect, test } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { templateRoutes } from '../src/routes/routes.config'

// Mirrors THEME_STORAGE_KEY in src/shared/contexts/theme-context.tsx, which cannot be imported
// here because that module needs a browser.
const THEME_STORAGE_KEY = 'admin-theme-mode'
const theme = process.env.CAPTURE_THEME === 'dark' ? 'dark' : 'light'
const label = process.env.CAPTURE_LABEL?.trim() || `${new Date().toISOString().slice(0, 10)}-admin-pages`
const requested = (process.env.CAPTURE_ROUTES ?? '')
  .split(',')
  .map((route) => route.trim())
  .filter(Boolean)

/** Routes that need an existing record (`:id`) cannot be opened blind; pass them explicitly. */
const discovered = templateRoutes
  .map(({ path }) => path)
  .filter((path) => path !== '*' && !path.includes(':') && !path.startsWith('/template'))
  .map((path) => (path.endsWith('/form') ? `${path}?mode=add` : path))
const routes = requested.length ? requested : discovered
const outputDirectory = resolve(
  fileURLToPath(new URL('../../../.artifacts/screenshots', import.meta.url)),
  label,
  theme
)
const fileName = (route: string) =>
  `${route.replace(/^\//, '').replace(/[/?=&:]+/g, '_') || 'root'}.png`

test(`capture ${routes.length} admin pages (${theme})`, async ({ page }) => {
  test.setTimeout(routes.length * 30_000 + 60_000)
  const email = process.env.LOCAL_ADMIN_EMAIL?.trim()
  const password = process.env.LOCAL_ADMIN_PASSWORD?.trim()
  expect(
    email && password,
    'LOCAL_ADMIN_EMAIL and LOCAL_ADMIN_PASSWORD (see .env.development)'
  ).toBeTruthy()
  mkdirSync(outputDirectory, { recursive: true })
  await page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key!, value!),
    [THEME_STORAGE_KEY, theme]
  )

  await page.goto('/login', { waitUntil: 'networkidle' })
  await page.fill('input[autocomplete="username"]', email!)
  await page.fill('input[autocomplete="current-password"]', password!)
  await page.click('button[type="submit"]')
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15_000 })

  const problems: string[] = []
  for (const route of routes) {
    try {
      await page.goto(route, { waitUntil: 'networkidle', timeout: 20_000 })
    } catch {
      problems.push(`${route}: did not finish loading within 20 seconds`)
    }
    // Let entrance transitions and lazily loaded page chunks settle before capturing.
    await page.waitForTimeout(800)
    if (new URL(page.url()).pathname.includes('/login'))
      problems.push(`${route}: redirected to login`)
    await page.screenshot({ path: resolve(outputDirectory, fileName(route)), fullPage: true })
  }
  console.log(`${routes.length} pages captured in ${outputDirectory}`)
  expect(problems, problems.join('\n')).toEqual([])
})
