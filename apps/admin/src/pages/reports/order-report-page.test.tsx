import React from 'react'
import type { AdminPermission, ReportExport, ReportOrderRow } from '@shoppp/contracts'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from '@rstest/core'
import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { ThemeProvider } from '../../shared/contexts/theme-context'
import { useI18n } from '../../shared/contexts/i18n-context'
import { AuthTestProvider } from '../../test/auth-context-fixture'
import { renderInLocale } from '../../test/render-in-locale'
import { OrderReportPage } from './order-report-page'

void React

if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: () => ({
      matches: false,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  })
}
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

const order: ReportOrderRow = {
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
  id: 'rex_test_001',
  rowCount: 1,
  startDate: '2026-07-01',
  status: 'ready',
  timeZone: 'UTC',
}

let exportBody: unknown
let exportIdempotencyKey: string | null
let orderQueries: Record<string, string>[] = []
const server = setupServer(
  http.get('*/admin/reporting/orders', ({ request }) => {
    orderQueries.push(Object.fromEntries(new URL(request.url).searchParams))
    return HttpResponse.json({ data: [order], meta: { page: 1, pageSize: 20, total: 1 } })
  }),
  http.post('*/admin/reporting/exports', async ({ request }) => {
    exportBody = await request.json()
    exportIdempotencyKey = request.headers.get('Idempotency-Key')
    return HttpResponse.json({ data: readyExport }, { status: 202 })
  })
)

const LocaleSwitch = () => {
  const { locale, setLocale } = useI18n()
  return (
    <button onClick={() => setLocale(locale === 'en-US' ? 'zh-CN' : 'en-US')}>
      Switch language
    </button>
  )
}

const renderPage = (permissions: readonly AdminPermission[]) =>
  renderInLocale(
    <AuthTestProvider role="reporting_operator" permissions={permissions}>
      <ThemeProvider>
        <LocaleSwitch />
        <OrderReportPage />
      </ThemeProvider>
    </AuthTestProvider>
  )

const openTimeZone = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Search settings' }))
  return screen.findByRole('combobox', { name: 'Report time zone' })
}

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  exportBody = undefined
  exportIdempotencyKey = null
  orderQueries = []
  window.history.replaceState(null, '', '/')
  server.resetHandlers()
})
afterAll(() => server.close())

describe('OrderReportPage', () => {
  it('keeps UTC timestamps across the local date boundary and language changes without reloading', async () => {
    server.use(
      http.get('*/admin/reporting/orders', ({ request }) => {
        orderQueries.push(Object.fromEntries(new URL(request.url).searchParams))
        return HttpResponse.json({
          data: [
            { ...order, createdAt: '2026-09-03T00:00:00.000Z' },
            { ...order, publicReference: 'ORD-BOUNDARY', createdAt: '2026-09-03T23:30:00.000Z' },
          ],
          meta: { page: 1, pageSize: 20, total: 2 },
        })
      })
    )
    renderPage(['reporting.read'])
    await screen.findByText('ORD-BOUNDARY')
    expect(screen.getByText('2026-09-03 00:00')).toBeTruthy()
    expect(screen.getByText('2026-09-03 23:30')).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Created (UTC)' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Switch language' }))
    expect(screen.getByRole('columnheader', { name: '创建时间（UTC）' })).toBeTruthy()
    expect(screen.getByText('2026-09-03 00:00')).toBeTruthy()
    expect(screen.getByText('2026-09-03 23:30')).toBeTruthy()
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 0))
    })
    expect(orderQueries).toHaveLength(1)
  })

  it('shows reconcilable rows while hiding export from a read-only operator', async () => {
    renderPage(['reporting.read'])
    await waitFor(() => expect(screen.getByText('ORD-REPORT01')).toBeTruthy())
    const listCard = screen.getByText('ORD-REPORT01').closest('.ant-card')
    expect(screen.getByRole('combobox', { name: 'Report currency' }).closest('.ant-card')).toBe(
      listCard
    )
    expect(listCard?.querySelector('.ant-card-body')?.children).toHaveLength(2)
    expect(screen.getByText('shopper@example.test')).toBeTruthy()
    expect(screen.getByText('$25.00')).toBeTruthy()
    expect(screen.getByText('$5.00')).toBeTruthy()
    expect(screen.getByText('$20.00')).toBeTruthy()
    expect(screen.queryByText(/Reporting basis:/)).toBeNull()
    expect(screen.getByRole('combobox', { name: 'Report currency' })).toBeTruthy()
    expect(await openTimeZone()).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Export CSV' })).toBeNull()
    expect(
      screen.queryByText(
        'Drill down from gross and refund events without mixing currencies, environments, or test checkouts.'
      )
    ).toBeNull()
  })

  it('explains each amount from its header in the current language without requesting data', async () => {
    renderPage(['reporting.read'])
    await screen.findByText('ORD-REPORT01')

    const locales = [
      [
        [
          'Gross (USD)',
          'About Gross sales',
          'Paid order totals for orders created in the selected period.',
        ],
        [
          'Refunds (USD)',
          'About Refunds',
          'Successful refunds counted by completion time, including orders created before the selected period.',
        ],
        [
          'Net (USD)',
          'About Net sales',
          'Gross sales minus refunds completed in the selected period. This can be negative when refunds exceed sales.',
        ],
      ],
      [
        ['销售总额（USD）', '销售总额说明', '按所选周期内创建的已支付订单总额统计。'],
        ['退款（USD）', '退款说明', '按退款成功时间统计，可能包含此前创建的订单。'],
        [
          '净额（USD）',
          '净销售额说明',
          '销售总额减去所选周期内成功的退款金额；退款超过销售额时可为负数。',
        ],
      ],
    ]

    for (const [index, definitions] of locales.entries()) {
      if (index > 0) fireEvent.click(screen.getByRole('button', { name: 'Switch language' }))
      for (const [label, name, description] of definitions) {
        const header = screen
          .getAllByRole('columnheader')
          .find((node) => within(node).queryByText(label!))!
        const help = within(header).getByRole('button', { name })
        fireEvent.focus(help)
        expect(await screen.findByText(description!, { selector: '[role="tooltip"]' })).toBeTruthy()
        fireEvent.blur(help)
      }
    }
    expect(orderQueries).toHaveLength(1)
    expect(
      screen.queryByText('从商品总额和退款事件下钻，不混合币种、环境或测试结账数据。')
    ).toBeNull()
  })

  it('requires a reason and explicit confirmation before creating an audited export', async () => {
    window.history.replaceState(
      null,
      '',
      '/reports/orders?currency=KWD&startDate=2026-09-01&endDate=2026-09-03&timeZone=America%2FNew_York'
    )
    renderPage(['reporting.read', 'reporting.export'])
    await screen.findByText('ORD-REPORT01')
    expect(
      screen.getByRole('combobox', { name: 'Report currency' }).closest('.ant-select')?.textContent
    ).toContain('KWD')
    expect((await openTimeZone()).closest('.ant-select')?.textContent).toContain('America/New_York')
    fireEvent.click(screen.getByRole('button', { name: 'Search settings' }))
    expect((screen.getByPlaceholderText('Start date') as HTMLInputElement).value).toBe('2026-09-01')
    expect((screen.getByPlaceholderText('End date') as HTMLInputElement).value).toBe('2026-09-03')
    expect(orderQueries).toEqual([
      {
        currency: 'KWD',
        startDate: '2026-09-01',
        endDate: '2026-09-03',
        timeZone: 'America/New_York',
        page: '1',
        pageSize: '20',
      },
    ])
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search report orders' }), {
      target: { value: '  ORD-REPORT01  ' },
    })
    expect(orderQueries).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /^(loading )?Search$/ }))
    await waitFor(() => expect(orderQueries).toHaveLength(2))
    expect(orderQueries[1]).toEqual({ ...orderQueries[0], query: 'ORD-REPORT01' })
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Report currency' }))
    fireEvent.click(await screen.findByText('EUR', { selector: '.ant-select-item-option-content' }))
    expect(screen.getByRole('columnheader', { name: /^Gross \(KWD\)/ })).toBeTruthy()
    expect(screen.queryByRole('columnheader', { name: /^Gross \(EUR\)/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(
      screen.getByText(
        'The CSV contains customer email addresses. Access is audited and expires after 24 hours.'
      )
    ).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox', { name: 'Export reason' }), {
      target: { value: 'Month-end reconciliation' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm export' }))

    await waitFor(() =>
      expect(exportBody).toEqual({
        confirm: true,
        currency: 'KWD',
        reason: 'Month-end reconciliation',
        startDate: '2026-09-01',
        endDate: '2026-09-03',
        timeZone: 'America/New_York',
        query: 'ORD-REPORT01',
      })
    )
    expect(exportIdempotencyKey).toMatch(/^report-export-/)
    await waitFor(() => expect(screen.getByText('Download export (1 rows)')).toBeTruthy())
    const listCard = screen.getByText('ORD-REPORT01').closest('.ant-card')
    expect(
      screen.getByRole('link', { name: 'Download export (1 rows)' }).closest('.ant-card')
    ).toBe(listCard)
    expect(
      screen.getByRole('link', { name: 'Download export (1 rows)' }).getAttribute('href')
    ).toMatch(/\/api\/admin\/reporting\/exports\/rex_test_001\/download$/)
    expect(listCard?.querySelector('.ant-card-body')?.children).toHaveLength(3)

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    await waitFor(() => expect(orderQueries).toHaveLength(3), { timeout: 3_000 })
    expect(orderQueries[2]).toEqual(orderQueries[0])
    expect(
      screen.getByRole('combobox', { name: 'Report currency' }).closest('.ant-select')?.textContent
    ).toContain('KWD')
    expect((screen.getByPlaceholderText('Start date') as HTMLInputElement).value).toBe('2026-09-01')
    expect((screen.getByPlaceholderText('End date') as HTMLInputElement).value).toBe('2026-09-03')
  })

  it('checks a queued export and exposes its download once the job is ready', async () => {
    server.use(
      http.post('*/admin/reporting/exports', () =>
        HttpResponse.json(
          { data: { ...readyExport, status: 'pending', rowCount: null } },
          { status: 202 }
        )
      ),
      http.get('*/admin/reporting/exports/rex_test_001', () =>
        HttpResponse.json({ data: readyExport })
      )
    )
    renderPage(['reporting.read', 'reporting.export'])
    await screen.findByText('ORD-REPORT01')
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Export reason' }), {
      target: { value: 'Monthly reconciliation' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm export' }))
    const check = await screen.findByRole('button', { name: 'Check export status' })
    expect(screen.queryByRole('link', { name: /Download export/ })).toBeNull()
    fireEvent.click(check)
    expect(await screen.findByRole('link', { name: 'Download export (1 rows)' })).toBeTruthy()
  })

  it('keeps a failed export open and retries the same audited request', async () => {
    const keys: Array<string | null> = []
    server.use(
      http.post('*/admin/reporting/exports', ({ request }) => {
        keys.push(request.headers.get('Idempotency-Key'))
        if (keys.length > 1) return HttpResponse.json({ data: readyExport }, { status: 202 })
        return HttpResponse.json(
          { error: { code: 'report_export_failed', message: 'Export failed.' } },
          { status: 503 }
        )
      })
    )
    renderPage(['reporting.read', 'reporting.export'])
    await screen.findByText('ORD-REPORT01')

    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Export reason' }), {
      target: { value: 'Month-end reconciliation' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm export' }))

    expect(await screen.findByText('Request failed. Please try again later.')).toBeTruthy()
    expect(screen.getByText('Export scoped order report')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm export' }))
    expect(await screen.findByRole('link', { name: 'Download export (1 rows)' })).toBeTruthy()
    expect(keys).toHaveLength(2)
    expect(keys[0]).toMatch(/^report-export-/)
    expect(keys[1]).toBe(keys[0])
  })

  it('updates currency headings only after the draft filters are submitted', async () => {
    renderPage(['reporting.read'])
    await screen.findByText('ORD-REPORT01')

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Report currency' }))
    fireEvent.click(await screen.findByText('EUR', { selector: '.ant-select-item-option-content' }))
    expect(screen.getByRole('columnheader', { name: /^Gross \(USD\)/ })).toBeTruthy()
    expect(orderQueries).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: /^(loading )?Search$/ }))
    await waitFor(() => expect(orderQueries.at(-1)?.currency).toBe('EUR'))
    expect(await screen.findByRole('columnheader', { name: /^Gross \(EUR\)/ })).toBeTruthy()
  })

  it('normalizes invalid inbound report parameters before showing or requesting them', async () => {
    window.history.replaceState(
      null,
      '',
      '/reports/orders?currency=BTC&startDate=2026-02-30&endDate=invalid&timeZone=Mars%2FBase'
    )
    renderPage(['reporting.read'])
    await screen.findByText('ORD-REPORT01')

    const firstQuery = orderQueries[0]!
    expect(firstQuery.currency).toBe('USD')
    expect(firstQuery.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(firstQuery.startDate).not.toBe('2026-02-30')
    expect(firstQuery.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(firstQuery.timeZone).not.toBe('Mars/Base')
    expect((screen.getByPlaceholderText('Start date') as HTMLInputElement).value).toBe(
      firstQuery.startDate
    )
    expect((screen.getByPlaceholderText('End date') as HTMLInputElement).value).toBe(
      firstQuery.endDate
    )
    expect((await openTimeZone()).closest('.ant-select')?.textContent).toContain(
      firstQuery.timeZone
    )
  })

  it('keeps matching rows under the standard same-scope refresh error state', async () => {
    let failRefresh = false
    server.use(
      http.get('*/admin/reporting/orders', ({ request }) => {
        orderQueries.push(Object.fromEntries(new URL(request.url).searchParams))
        if (failRefresh) {
          return HttpResponse.json(
            { error: { code: 'report_unavailable', message: 'Report is unavailable.' } },
            { status: 503 }
          )
        }
        return HttpResponse.json({ data: [order], meta: { page: 1, pageSize: 20, total: 1 } })
      })
    )

    renderPage(['reporting.read'])
    await screen.findByText('ORD-REPORT01')

    failRefresh = true
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByText('Request failed. Please try again later.')).toBeTruthy()
    expect(screen.getByText('ORD-REPORT01')).toBeTruthy()
  })

  it('hides mismatched rows after a replacement query fails and retries that committed query', async () => {
    let failReplacement = false
    server.use(
      http.get('*/admin/reporting/orders', ({ request }) => {
        orderQueries.push(Object.fromEntries(new URL(request.url).searchParams))
        if (failReplacement) {
          return HttpResponse.json(
            { error: { code: 'report_unavailable', message: 'Report is unavailable.' } },
            { status: 503 }
          )
        }
        return HttpResponse.json({ data: [order], meta: { page: 1, pageSize: 20, total: 1 } })
      })
    )

    renderPage(['reporting.read'])
    await screen.findByText('ORD-REPORT01')

    failReplacement = true
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search report orders' }), {
      target: { value: 'broken' },
    })
    fireEvent.click(screen.getByRole('button', { name: /^(loading )?Search$/ }))
    await waitFor(() => expect(orderQueries.at(-1)?.query).toBe('broken'))
    expect(await screen.findByText('List could not be loaded')).toBeTruthy()
    expect(screen.queryByText('ORD-REPORT01')).toBeNull()

    failReplacement = false
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('ORD-REPORT01')).toBeTruthy()
    expect(orderQueries.at(-1)).toMatchObject({ query: 'broken', page: '1', pageSize: '20' })
  })
})
