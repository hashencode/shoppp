import React from 'react'
import { afterEach, describe, expect, it, rstest } from '@rstest/core'
import { page } from '@rstest/browser'
import { cleanup, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { getInstanceByDom } from 'echarts'
import type { ReportingQuery, TrafficQuery } from '@shoppp/contracts'
import {
  assertNativeBrowserAndCss,
  assertWithinViewport,
  installBrowserApi,
  renderI18nBrowser,
  switchBrowserLocale,
} from '../../test/i18n-browser-fixture'
import { DashboardReports } from './dashboard-page'
import { DashboardChart } from './dashboard-chart'
import { AnalysisPage } from '../templates/dashboard/analysis-page'
import { THEME_STORAGE_KEY } from '../../shared/contexts/theme-context'
import {
  revenueFixture,
  productsFixture,
  trafficFixture,
  emptyRevenueFixture,
  emptyTrafficFixture,
  emptyProductsFixture,
  noActivityDescription,
} from './dashboard-test-data'

void React
let transport: ReturnType<typeof installBrowserApi> | undefined
afterEach(() => {
  cleanup()
  rstest.unstubAllGlobals()
  transport?.restore()
  localStorage.clear()
})
const install = ({
  failTraffic = false,
  emptyRankings = false,
  noActivity = false,
  emptyFinancial = false,
  emptyTraffic = false,
} = {}) =>
  installBrowserApi((request) => {
    if (request.url === '/admin/reporting/defaults')
      return { data: { data: { defaultCurrency: 'USD' } } }
    if (request.url === '/admin/reporting/revenue')
      return {
        data: {
          data: (noActivity || emptyFinancial ? emptyRevenueFixture : revenueFixture)(
            request.params as ReportingQuery
          ),
        },
      }
    if (request.url === '/admin/reporting/products') {
      const report = (noActivity || emptyFinancial ? emptyProductsFixture : productsFixture)(
        request.params as ReportingQuery
      )
      return { data: { data: emptyRankings ? { ...report, products: [] } : report } }
    }
    if (request.url === '/admin/reporting/traffic')
      return failTraffic
        ? { data: {}, status: 503 }
        : {
            data: {
              data: {
                ...(noActivity || emptyTraffic ? emptyTrafficFixture : trafficFixture)(
                  request.params as TrafficQuery
                ),
                ...(emptyRankings ? { products: [] } : {}),
              },
            },
          }
    throw new Error(`Unexpected endpoint: ${request.url}`)
  })

describe('Commerce analytics in a real browser', () => {
  it('fits a metric trend when its card shrinks during the first render', async () => {
    renderI18nBrowser(
      <div style={{ width: 227 }}>
        <DashboardChart
          mini
          label="Metric trend"
          series={[
            { date: '2026-12-01', value: 5 },
            { date: '2026-12-02', value: 12 },
          ]}
        />
      </div>,
      ['reporting.read'],
      'en-US'
    )
    const plot = screen.getByRole('img', { name: 'Metric trend' })
    await waitFor(() => expect(plot.querySelector('svg path')).toBeTruthy())
    plot.parentElement!.style.width = '192px'
    await waitFor(() => expect(plot.querySelector('svg')?.getBoundingClientRect().width).toBe(192))
  })
  it('keeps consecutive daily bars separate and the full date range reachable in a narrow column', async () => {
    for (const [days, width] of [
      [7, 680],
      [30, 680],
      [30, 184],
      [367, 184],
    ] as const) {
      const series = Array.from({ length: days }, (_, index) => ({
        date: new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10),
        value: index + 1,
      }))
      renderI18nBrowser(
        <div style={{ width, maxWidth: '100%' }}>
          <DashboardChart series={series} label="Daily gross sales" currency="USD" />
        </div>,
        ['reporting.read'],
        'en-US'
      )
      const viewport = document.querySelector<HTMLElement>('[aria-label="Daily gross sales"]')!
      const bars = () =>
        Array.from(
          viewport.querySelectorAll<SVGPathElement>('svg path[fill]:not([fill="none"])'),
          (path) => path.getBoundingClientRect()
        )
      await waitFor(() => expect(bars()).toHaveLength(days))
      const columns = bars()
      expect(Math.max(...columns.map((column) => column.width))).toBeLessThanOrEqual(26.01)
      const gaps = columns.slice(1).map((column, index) => column.left - columns[index]!.right)
      expect(Math.min(...gaps)).toBeGreaterThan(0)
      const canvas = viewport.querySelector('svg')!.getBoundingClientRect()
      for (const tick of viewport.querySelectorAll('svg text')) {
        const box = tick.getBoundingClientRect()
        expect(box.left).toBeGreaterThanOrEqual(canvas.left - 1)
        expect(box.right).toBeLessThanOrEqual(canvas.right + 1)
      }
      if (days === 367) {
        expect(viewport.scrollWidth).toBeGreaterThan(viewport.clientWidth)
        viewport.scrollLeft = viewport.scrollWidth
        expect(bars().at(-1)!.right).toBeLessThanOrEqual(viewport.getBoundingClientRect().right + 1)
      } else {
        expect(viewport.scrollWidth).toBe(viewport.clientWidth)
      }
      cleanup()
    }
  })

  it('renders real charts, commits a complete date pair once, resizes and translates without refetching', async () => {
    transport = install()
    renderI18nBrowser(
      <MemoryRouter>
        <DashboardReports />
      </MemoryRouter>,
      ['reporting.read'],
      'en-US'
    )
    await expect.element(page.getByRole('button', { name: 'View underlying orders' })).toBeVisible()
    assertNativeBrowserAndCss()
    const chartElement = document.querySelector(
      '[aria-label="Daily gross sales"] .echarts-for-react'
    ) as HTMLElement
    const chart = getInstanceByDom(chartElement)!
    expect(chart).toBeTruthy()
    expect(chartElement.querySelector('svg')).toBeTruthy()
    expect((chart.getOption().series as { data: number[] }[])[0]!.data).toEqual([1000, 2500])
    assertWithinViewport(document.querySelector('.ant-picker-range')!)
    await page.getByPlaceholder('Start date').click()
    await page.getByPlaceholder('Start date').fill('2026-02-01')
    await page.getByPlaceholder('Start date').press('Enter')
    expect(transport.requests).toHaveLength(4)
    await page.getByPlaceholder('End date').fill('2026-02-07')
    await page.getByPlaceholder('End date').press('Enter')
    await page.getByPlaceholder('End date').press('Tab')
    await waitFor(() => expect(transport?.requests).toHaveLength(7))
    for (const request of transport.requests.slice(4)) {
      expect(request.params.startDate).toBe('2026-02-01')
      expect(request.params.endDate).toBe('2026-02-07')
    }
    await page.getByRole('tab', { name: 'Page views' }).click()
    await expect.element(page.getByText('Top products by page views')).toBeVisible()
    const pvElement = document.querySelector(
      '[aria-label="Daily page views"] .echarts-for-react'
    ) as HTMLElement
    const pvChart = getInstanceByDom(pvElement)!
    expect((pvChart.getOption().series as { data: number[] }[])[0]!.data).toEqual([5, 1])
    const width = pvElement.getBoundingClientRect().width
    pvElement.style.width = `${width / 2}px`
    window.dispatchEvent(new Event('resize'))
    await waitFor(() => expect(pvChart.getWidth()).toBeLessThan(width))
    await switchBrowserLocale()
    await expect.element(page.getByRole('tab', { name: '访问量' })).toBeVisible()
    if (window.innerWidth >= 1024)
      await expect.element(page.getByRole('button', { name: '今天', exact: true })).toBeVisible()
    expect(document.body.textContent).not.toContain('Today')
    expect(transport.requests).toHaveLength(7)
  })
  it('renders readable charts in light, dark and system themes', async () => {
    for (const mode of ['light', 'dark', 'system']) {
      localStorage.setItem(THEME_STORAGE_KEY, mode)
      transport = install()
      renderI18nBrowser(
        <MemoryRouter>
          <DashboardReports />
        </MemoryRouter>,
        ['reporting.read'],
        'en-US'
      )
      await expect
        .element(page.getByRole('button', { name: 'View underlying orders' }))
        .toBeVisible()
      const element = document.querySelector(
        '[aria-label="Daily gross sales"] .echarts-for-react'
      ) as HTMLElement
      await waitFor(() => {
        const chart = getInstanceByDom(element)
        expect(chart?.getWidth()).toBeGreaterThan(0)
        expect(chart?.getOption()?.textStyle).toMatchObject({ color: expect.any(String) })
      })
      assertWithinViewport(element)
      cleanup()
      transport.restore()
    }
  })
  it('uses the available report width when either product ranking is empty', async () => {
    transport = install({ emptyRankings: true })
    renderI18nBrowser(
      <MemoryRouter>
        <DashboardReports />
      </MemoryRouter>,
      ['reporting.read'],
      'en-US'
    )
    await expect.element(page.getByRole('button', { name: 'View underlying orders' })).toBeVisible()
    for (const label of ['Daily gross sales', 'Daily page views']) {
      if (label === 'Daily page views') await page.getByRole('tab', { name: 'Page views' }).click()
      const chartElement = document.querySelector(
        `[aria-label="${label}"] .echarts-for-react`
      ) as HTMLElement
      expect(document.querySelector('ol')).toBeNull()
      expect(document.querySelector('.ant-card-body h5')).toBeNull()
      assertWithinViewport(chartElement)
      const body = chartElement.closest('.ant-card-body') as HTMLElement
      const style = getComputedStyle(body)
      const availableWidth =
        body.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      await waitFor(() =>
        expect(getInstanceByDom(chartElement)!.getWidth()).toBeGreaterThan(availableWidth - 2)
      )
    }
  })
  it('keeps four localized zero metrics and date controls alongside empty guidance', async () => {
    transport = install({ noActivity: true })
    renderI18nBrowser(
      <MemoryRouter>
        <DashboardReports />
      </MemoryRouter>,
      ['reporting.read'],
      'en-US'
    )
    await expect.element(page.getByText(noActivityDescription)).toBeVisible()
    expect(document.querySelectorAll('[data-metric]')).toHaveLength(4)
    expect(
      Array.from(
        document.querySelectorAll('[data-testid="metric-value"]'),
        (element) => element.textContent
      )
    ).toEqual(['$0.00', '0', '0', '$0.00'])
    expect(document.querySelectorAll('.ant-empty')).toHaveLength(1)
    await expect.element(page.getByRole('combobox', { name: 'Currency' })).toBeVisible()
    await expect.element(page.getByRole('combobox', { name: 'Date preset' })).toBeVisible()
    assertWithinViewport(document.querySelector('.ant-picker-range')!)
    expect(document.querySelector('[aria-label="Daily gross sales"]')).toBeNull()
    await switchBrowserLocale()
    await expect
      .element(page.getByText('此期间没有销售或访问记录。可调整日期范围查看其他时段。'))
      .toBeVisible()
    expect(document.body.textContent).not.toContain('Today')
    expect(transport.requests).toHaveLength(4)
  })
  it('keeps genuine zero metrics beside activity from other sources', async () => {
    for (const emptyFinancial of [true, false]) {
      transport = install({ emptyFinancial, emptyTraffic: !emptyFinancial })
      renderI18nBrowser(
        <MemoryRouter>
          <DashboardReports />
        </MemoryRouter>,
        ['reporting.read'],
        'zh-CN'
      )
      await expect.element(page.getByRole('button', { name: '查看明细订单' })).toBeVisible()
      const emptyMetrics = emptyFinancial ? ['销售总额', '已支付订单', '平均订单金额'] : ['独立访客']
      for (const label of emptyMetrics) {
        const card = document.querySelector(`[data-metric="${label}"]`)!
        expect(card.querySelector('[data-testid="metric-value"]')?.textContent).toMatch(/0$/)
        expect(card.querySelector('.echarts-for-react')).toBeNull()
      }
      expect(document.querySelectorAll('.ant-empty')).toHaveLength(0)
      expect(document.body.textContent).not.toContain('此期间没有销售或访问记录')
      expect(transport.requests).toHaveLength(4)
      cleanup()
      transport.restore()
    }
  })
  it('keeps the original analysis template working', async () => {
    // The browser test transformer uses classic JSX for the template.
    rstest.stubGlobal('React', React)
    renderI18nBrowser(<AnalysisPage />, ['reporting.read'], 'en-US')
    await expect.element(page.getByRole('tab', { name: '销售额', exact: true })).toBeVisible()
    await page.getByRole('tab', { name: '访问量', exact: true }).click()
    await expect.element(page.getByRole('heading', { name: '门店访问量排名' })).toBeVisible()
    const chartElement = document.querySelector('.echarts-for-react') as HTMLElement
    expect(chartElement.querySelector('canvas,svg')).toBeTruthy()
    expect(getInstanceByDom(chartElement)?.getWidth()).toBeGreaterThan(0)
  })
  it('keeps real sales visible when traffic fails and exposes an actionable retry', async () => {
    transport = install({ failTraffic: true })
    renderI18nBrowser(
      <MemoryRouter>
        <DashboardReports />
      </MemoryRouter>,
      ['reporting.read'],
      'en-US'
    )
    await expect.element(page.getByRole('button', { name: 'View underlying orders' })).toBeVisible()
    await page.getByRole('tab', { name: 'Page views' }).click()
    const visitor = document.querySelector('[data-metric="Unique visitors"]')!
    expect(visitor.querySelector('[data-testid="metric-value"]')).toBeNull()
    expect(visitor.textContent).toContain('Unavailable')
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      'Could not load Page views.'
    )
    transport.restore()
    transport = install()
    await page.getByRole('button', { name: 'Retry' }).first().click()
    await expect.element(page.getByRole('link', { name: 'Product A' })).toBeVisible()
    expect(transport.requests).toHaveLength(1)
    expect(transport.requests[0]?.url).toBe('/admin/reporting/traffic')
  })
})
