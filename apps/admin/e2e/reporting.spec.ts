import type { ReportExport, ReportOrderRow, ReportingQuery } from '@shoppp/contracts'
import { expect, test, type Page } from '@playwright/test'
import {
  productsFixture,
  revenueFixture,
  trafficFixture,
} from '../src/pages/dashboard/dashboard-test-data'
import { mockAdminSession } from './support'

const readReportingQuery = (url: string): ReportingQuery => {
  const searchParams = new URL(url).searchParams
  return {
    currency: searchParams.get('currency') ?? '',
    endDate: searchParams.get('endDate') ?? '',
    startDate: searchParams.get('startDate') ?? '',
    timeZone: searchParams.get('timeZone') ?? '',
  }
}

async function mockDashboardSources(page: Page) {
  await page.route('**/admin/reporting/defaults', (route) =>
    route.fulfill({ json: { data: { defaultCurrency: 'USD' } } })
  )
  await page.route('**/admin/reporting/products**', (route) =>
    route.fulfill({ json: { data: productsFixture(readReportingQuery(route.request().url())) } })
  )
  await page.route('**/admin/reporting/traffic**', (route) => {
    const { startDate, endDate, timeZone } = readReportingQuery(route.request().url())
    return route.fulfill({ json: { data: trafficFixture({ startDate, endDate, timeZone }) } })
  })
}

test('operator reconciles the labeled dashboard, drills down, and confirms a scoped export', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (!window.localStorage.getItem('shoppp.admin.locale')) {
      window.localStorage.setItem('shoppp.admin.locale', 'en-US')
    }
  })
  await mockAdminSession(page)
  await mockDashboardSources(page)
  const row: ReportOrderRow = {
    createdAt: '2026-07-30T00:00:00.000Z',
    currency: 'USD',
    email: 'shopper@example.test',
    fulfillmentStatus: 'unfulfilled',
    grossContribution: 2_500,
    netContribution: 2_000,
    orderStatus: 'confirmed',
    paymentStatus: 'partially_refunded',
    publicReference: 'ORD-REPORT01',
    refundContribution: 500,
  }
  const readyExport: ReportExport = {
    createdAt: '2026-07-30T01:00:00.000Z',
    currency: 'USD',
    endDate: '2026-07-30',
    expiresAt: '2026-07-31T01:00:00.000Z',
    id: 'rex_e2e_001',
    rowCount: 1,
    startDate: '2026-07-01',
    status: 'ready',
    timeZone: 'UTC',
  }
  let exportBody: unknown
  let idempotencyKey = ''
  let releaseQueriedReport!: () => void
  let releaseStaleReport!: () => void
  const queriedReportGate = new Promise<void>((resolve) => {
    releaseQueriedReport = resolve
  })
  const staleReportGate = new Promise<void>((resolve) => {
    releaseStaleReport = resolve
  })
  const revenueRequests: ReportingQuery[] = []
  const orderRequests: ReportingQuery[] = []
  const chooseCurrency = async (value: string) => {
    const currency = page.getByRole('combobox', { name: 'Currency' })
    await currency.fill(value)
    await page
      .locator('.ant-select-dropdown:visible .ant-select-item-option-content')
      .filter({ hasText: value })
      .click()
  }

  await page.route('**/admin/reporting/revenue**', async (route) => {
    const query = readReportingQuery(route.request().url())
    revenueRequests.push(query)
    if (query.currency === 'EUR') await queriedReportGate
    if (query.currency === 'GBP') await staleReportGate
    await route.fulfill({
      contentType: 'application/json',
      json: {
        data: revenueFixture(query),
      },
    })
  })
  await page.route('**/admin/reporting/orders**', async (route) => {
    orderRequests.push(readReportingQuery(route.request().url()))
    await route.fulfill({
      contentType: 'application/json',
      json: { data: [row], meta: { page: 1, pageSize: 20, total: 1 } },
    })
  })
  await page.route('**/admin/reporting/exports', async (route) => {
    exportBody = await route.request().postDataJSON()
    idempotencyKey = route.request().headers()['idempotency-key'] ?? ''
    await route.fulfill({
      contentType: 'application/json',
      json: { data: readyExport },
      status: 202,
    })
  })

  await page.goto('/dashboard')
  const gross = page.locator('[data-metric="Gross sales"]')
  await expect(page.getByRole('heading', { name: 'Home', level: 1 })).toBeVisible()
  await expect(gross.getByTestId('metric-value')).toHaveText('$35.00')
  expect(revenueRequests).toHaveLength(1)
  const defaultScope = revenueRequests[0]!
  expect(defaultScope.currency).toBe('USD')

  await chooseCurrency('EUR')
  await expect.poll(() => revenueRequests.length).toBe(2)
  expect(revenueRequests[1]).toEqual({ ...defaultScope, currency: 'EUR' })
  await expect(gross.locator('.ant-skeleton')).toBeVisible()
  releaseQueriedReport()
  await expect(gross.getByTestId('metric-value')).toHaveText('€35.00')

  await page.getByRole('button', { name: 'View underlying orders' }).click()
  await expect(page).toHaveURL(/\/reports\/orders\?/)
  await expect(page.getByText('ORD-REPORT01')).toBeVisible()
  expect(orderRequests.length).toBeGreaterThan(0)
  for (const request of orderRequests) expect(request).toEqual(revenueRequests[1])
  await expect(page.getByText('shopper@example.test')).toBeVisible()
  await page.getByRole('button', { name: 'Export CSV' }).click()
  await page.getByRole('textbox', { name: 'Export reason' }).fill('Finance close reconciliation')
  await page.getByRole('button', { name: 'Confirm export' }).click()

  await expect(page.getByText('Download export (1 rows)')).toBeVisible()
  expect(exportBody).toMatchObject({
    confirm: true,
    currency: 'EUR',
    reason: 'Finance close reconciliation',
  })
  expect(idempotencyKey).toMatch(/^report-export-/)

  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Home', level: 1 })).toBeVisible()
  await expect(gross.getByTestId('metric-value')).toHaveText('€35.00')
  expect(revenueRequests.at(-1)).toEqual({ ...defaultScope, currency: 'EUR' })
  const beforeCurrencyChanges = revenueRequests.length
  await chooseCurrency('GBP')
  await expect(gross.locator('.ant-skeleton')).toBeVisible()
  await chooseCurrency('USD')
  await expect(gross.getByTestId('metric-value')).toHaveText('$35.00')
  expect(revenueRequests.at(-1)).toEqual(defaultScope)
  const staleResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/admin/reporting/revenue') &&
      new URL(response.url()).searchParams.get('currency') === 'GBP'
  )
  releaseStaleReport()
  await staleResponse
  await expect(gross.getByTestId('metric-value')).toHaveText('$35.00')
  expect(revenueRequests).toHaveLength(beforeCurrencyChanges + 2)
})

test('keeps the chart beside the product ranking when it arrives after sales', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript(() => localStorage.setItem('shoppp.admin.locale', 'en-US'))
  await mockAdminSession(page)
  await mockDashboardSources(page)
  let releaseRanking!: () => void
  const rankingGate = new Promise<void>((resolve) => {
    releaseRanking = resolve
  })
  await page.route('**/admin/reporting/products**', async (route) => {
    await rankingGate
    await route.fallback()
  })
  await page.route('**/admin/reporting/revenue**', (route) =>
    route.fulfill({ json: { data: revenueFixture(readReportingQuery(route.request().url())) } })
  )
  await page.goto('/dashboard', { waitUntil: 'domcontentloaded' })
  const chart = page.getByRole('img', { name: 'Daily gross sales' })
  await expect(chart.locator('svg')).toBeVisible()
  const initialWidth = await chart.evaluate((element) => element.clientWidth)
  releaseRanking()
  await expect(page.getByRole('heading', { name: 'Top products by sales' })).toBeVisible()
  await expect
    .poll(() => chart.evaluate((element) => element.clientWidth))
    .toBeLessThan(initialWidth)
  await expect
    .poll(() =>
      chart.evaluate((element) => {
        const svg = element.querySelector('svg')
        return svg ? Math.abs(svg.getBoundingClientRect().width - element.clientWidth) : Infinity
      })
    )
    .toBeLessThan(2)
})

test('dashboard keeps Chinese filters readable at a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => window.localStorage.setItem('shoppp.admin.locale', 'zh-CN'))
  await mockAdminSession(page)
  await mockDashboardSources(page)
  await page.route('**/admin/reporting/revenue**', (route) =>
    route.fulfill({ json: { data: revenueFixture(readReportingQuery(route.request().url())) } })
  )

  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { name: '首页', level: 1 })).toBeVisible()
  await expect(page.locator('[data-metric="销售总额"]').getByTestId('metric-value')).toHaveText(
    'US$35.00'
  )
  await expect(page.getByRole('combobox', { name: '币种' })).toBeVisible()
  const preset = page.getByRole('combobox', { name: '日期预设' })
  await preset.scrollIntoViewIfNeeded()
  await expect(preset).toBeInViewport()
  for (const name of ['销售额', '访问量']) {
    await expect(page.getByRole('tab', { name, exact: true })).toBeInViewport({ ratio: 1 })
  }
  for (const field of [page.getByPlaceholder('开始日期'), page.getByPlaceholder('结束日期')]) {
    await expect(field).toBeInViewport({ ratio: 1 })
    expect(await field.evaluate((input) => input.scrollWidth <= input.clientWidth)).toBe(true)
  }
  await page.getByPlaceholder('开始日期').click()
  const calendar = page.locator('.ant-picker-dropdown:visible')
  await expect(calendar).toBeVisible()
  await expect
    .poll(() =>
      calendar.evaluate((element) => {
        const bounds = element.getBoundingClientRect()
        return bounds.left >= 0 && bounds.right <= innerWidth
      })
    )
    .toBe(true)
  await page.keyboard.press('Escape')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
