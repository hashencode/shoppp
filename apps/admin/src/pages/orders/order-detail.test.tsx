import React from 'react'
import type { AdminOrderDetail, AdminPermission } from '@shoppp/contracts'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from '@rstest/core'
import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ThemeProvider } from '../../shared/contexts/theme-context'
import { AuthTestProvider } from '../../test/auth-context-fixture'
import { renderInLocale } from '../../test/render-in-locale'
import { useI18n, type AppLocale } from '../../shared/contexts/i18n-context'
import { OrderDetailPage } from './order-detail'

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

const detail: AdminOrderDetail = {
  allowedActions: {
    cancel: true,
    fulfill: ['picking'],
    refundMaximum: 2500,
  },
  facts: {
    createdAt: '2026-07-30T00:00:00.000Z',
    currency: 'USD',
    email: 'shopper@example.test',
    fulfillmentStatus: 'unfulfilled',
    lines: [
      {
        currency: 'USD',
        discountAmount: 0,
        lineTotalAmount: 2500,
        productName: 'Atlas Carry-on',
        quantity: 1,
        sku: 'ATLAS-BLK',
        taxAmount: 0,
        unitPriceAmount: 2500,
        variantName: 'Black',
      },
    ],
    orderStatus: 'confirmed',
    paymentStatus: 'paid',
    publicReference: 'ORD-TEST001',
    shippingAddress: {
      city: 'Portland',
      countryCode: 'US',
      line1: '100 Market Street',
      line2: 'Suite 204',
      phone: '503-555-0100',
      name: 'Example Shopper',
      postalCode: '97205',
      region: 'OR',
    },
    totals: {
      discountTotal: 0,
      grandTotal: 2500,
      shippingTotal: 0,
      subtotal: 2500,
      taxTotal: 0,
    },
  },
  timeline: [
    {
      createdAt: '2026-07-30T00:00:00.000Z',
      id: 'notify_1',
      kind: 'notification',
      label: 'order_receipt',
      status: 'pending',
    },
  ],
}

let refundBody: unknown
const server = setupServer(
  http.get('*/admin/orders/ORD-TEST001', () => HttpResponse.json({ data: detail })),
  http.post('*/admin/orders/ORD-TEST001/refunds', async ({ request }) => {
    refundBody = await request.json()
    return HttpResponse.json({
      data: {
        ...detail,
        facts: { ...detail.facts, paymentStatus: 'partially_refunded' },
      },
    })
  })
)

const LocaleSwitch = () => {
  const { setLocale } = useI18n()
  return <button onClick={() => setLocale('en-US')}>English</button>
}

const renderPage = (permissions: readonly AdminPermission[], locale: AppLocale = 'en-US') =>
  renderInLocale(
    <AuthTestProvider role="order_operator" permissions={permissions}>
      <LocaleSwitch />
      <ThemeProvider>
        <MemoryRouter initialEntries={['/orders/ORD-TEST001']}>
          <Routes>
            <Route path="/orders/:reference" element={<OrderDetailPage />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </AuthTestProvider>,
    locale
  )

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  refundBody = undefined
  server.resetHandlers()
})
afterAll(() => server.close())

describe('OrderDetailPage', () => {
  it('shows immutable facts and a unified timeline without mutation controls for viewers', async () => {
    renderPage(['orders.read'])

    await screen.findByText('Atlas Carry-on')
    expect(screen.getByRole('heading', { name: 'ORD-TEST001', level: 4 })).toBeTruthy()
    expect(screen.getByText('Suite 204', { exact: false })).toBeTruthy()
    expect(screen.getByText('503-555-0100')).toBeTruthy()
    expect(screen.getByText('Order receipt')).toBeTruthy()
    expect(screen.getByText('Paid')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Refund' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cancel order' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Start picking' })).toBeNull()
  })

  it('localizes structured shipment semantics on language change but preserves raw and legacy data', async () => {
    let reads = 0
    const shipment = {
      createdAt: '2026-09-03T00:00:00.000Z',
      kind: 'fulfillment',
      label: 'shipped · Refund  Tracking / # 42 ',
      status: 'shipped',
      actor: 'Refund',
      reason: 'Order',
    }
    server.use(
      http.get('*/admin/orders/ORD-TEST001', () => {
        reads += 1
        return HttpResponse.json({
          data: {
            ...detail,
            timeline: [
              {
                ...shipment,
                id: 'structured',
                carrier: 'Refund',
                trackingNumber: ' Tracking / # 42 ',
              },
              { ...shipment, id: 'legacy' },
              { ...shipment, id: 'empty', carrier: '', trackingNumber: null },
              { ...shipment, id: 'spaces', carrier: '   ', trackingNumber: 'Order' },
            ],
          },
        })
      })
    )
    renderPage(['orders.read'], 'zh-CN')
    await waitFor(() => expect(screen.getByRole('heading', { name: '订单动态' })).toBeTruthy())
    const row = (id: string) => document.querySelector(`tr[data-row-key="${id}"]`) as HTMLElement
    const structured = within(row('structured'))
    expect(structured.getByText('已发货')).toBeTruthy()
    expect(structured.getAllByText('Refund')).toHaveLength(2)
    expect(structured.getByText('Order')).toBeTruthy()
    expect(structured.getByText('Tracking / # 42').textContent).toBe(' Tracking / # 42 ')
    expect(
      within(row('legacy')).getByText(shipment.label, { normalizer: (text) => text }).textContent
    ).toBe(shipment.label)
    const emptyCells = row('empty').querySelectorAll('dd')
    expect(emptyCells[0]?.textContent).toBe('')
    expect(emptyCells[1]?.textContent).toBe('—')
    expect(row('spaces').querySelector('dd')?.textContent).toBe('   ')
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    await waitFor(() =>
      expect(within(row('structured')).getByText('Shipment dispatched')).toBeTruthy()
    )
    expect(
      within(row('legacy')).getByText(shipment.label, { normalizer: (text) => text }).textContent
    ).toBe(shipment.label)
    expect(reads).toBe(1)
  })

  it('requires explicit confirmation, amount, and reason before an authorized refund', async () => {
    renderPage(['orders.read', 'orders.refund'])
    await waitFor(() => expect(screen.getByRole('button', { name: 'Refund' })).toBeTruthy())

    fireEvent.click(screen.getByRole('button', { name: 'Refund' }))
    expect(screen.getByText('Available to refund: $25.00')).toBeTruthy()
    fireEvent.change(screen.getByRole('spinbutton', { name: /Refund amount/ }), {
      target: { value: '5.00' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Reason' }), {
      target: { value: 'Customer service adjustment' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm operation' }))

    await waitFor(() =>
      expect(refundBody).toEqual({
        amount: 500,
        confirm: true,
        reason: 'Customer service adjustment',
      })
    )
    await waitFor(() => expect(screen.getByText('Partially refunded')).toBeTruthy())
  })
  it.each([
    { currency: 'JPY', invalid: '5.1', valid: '11', expected: 11 },
    { currency: 'KWD', invalid: '0.0501', valid: '0.051', expected: 51 },
  ])(
    'validates and submits the precision of $currency',
    async ({ currency, invalid, valid, expected }) => {
      server.use(
        http.get('*/admin/orders/ORD-TEST001', () =>
          HttpResponse.json({
            data: { ...detail, facts: { ...detail.facts, currency } },
          })
        )
      )
      renderPage(['orders.read', 'orders.refund'])
      fireEvent.click(await screen.findByRole('button', { name: 'Refund' }))
      fireEvent.change(screen.getByRole('textbox', { name: 'Reason' }), {
        target: { value: 'Currency precision adjustment' },
      })
      const amount = screen.getByRole('spinbutton', { name: `Refund amount (${currency})` })
      for (const value of [invalid, '4000']) {
        fireEvent.change(amount, { target: { value } })
        fireEvent.click(screen.getByRole('button', { name: 'Confirm operation' }))
        await screen.findByText('Enter a valid amount within the refundable balance.')
        expect(refundBody).toBeUndefined()
      }
      fireEvent.change(amount, { target: { value: valid } })
      fireEvent.click(screen.getByRole('button', { name: 'Confirm operation' }))
      await waitFor(() => expect(refundBody).toMatchObject({ amount: expected }))
    }
  )

  it('keeps the last successful read on a temporary failure and removes it if access is revoked', async () => {
    renderPage(['orders.read', 'orders.refund'])
    await screen.findByRole('button', { name: 'Refund' })
    let status = 503
    server.use(
      http.get('*/admin/orders/ORD-TEST001', () =>
        HttpResponse.json({ error: { code: 'read_failed', message: 'Cannot load' } }, { status })
      )
    )
    fireEvent.click(screen.getByRole('button', { name: /^(loading )?Refresh$/ }))
    await screen.findByText('Order could not be refreshed')
    expect(screen.getByText('shopper@example.test')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Refund' }) as HTMLButtonElement).disabled).toBe(
      true
    )
    status = 403
    fireEvent.click(screen.getByRole('button', { name: /^(loading )?Refresh$/ }))
    await screen.findByText('Order could not be loaded')
    expect(screen.queryByText('shopper@example.test')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Refund' })).toBeNull()
  })

  it.each([
    {
      button: 'Cancel order',
      permission: 'orders.cancel' as const,
      path: 'cancel',
      extra: {},
      label: 'Cancellation saved',
    },
    {
      button: 'Start picking',
      permission: 'orders.fulfill' as const,
      path: 'fulfillment',
      extra: { toStatus: 'picking' },
      label: 'Fulfillment saved',
    },
    {
      button: 'Add shipment',
      permission: 'orders.fulfill' as const,
      path: 'fulfillment',
      extra: { toStatus: 'shipped', carrier: 'Carrier raw value', trackingNumber: 'TRACK-001' },
      label: 'Shipment saved',
    },
  ])(
    'preserves the complete $button contract and permits an explicit retry after failure',
    async ({ button, permission, path, extra }) => {
      const requests: unknown[] = []
      const keys: (string | null)[] = []
      let fail = true
      server.use(
        http.get('*/admin/orders/ORD-TEST001', () =>
          HttpResponse.json({
            data: {
              ...detail,
              allowedActions: { ...detail.allowedActions, fulfill: ['picking', 'shipped'] },
            },
          })
        ),
        http.post(`*/admin/orders/ORD-TEST001/${path}`, async ({ request }) => {
          requests.push(await request.json())
          keys.push(request.headers.get('Idempotency-Key'))
          return fail
            ? HttpResponse.json(
                { error: { code: 'QUERY_SERVER_ERROR', message: 'Retry order operation.' } },
                { status: 503 }
              )
            : HttpResponse.json({
                data: {
                  ...detail,
                  allowedActions: { ...detail.allowedActions, cancel: false, fulfill: [] },
                },
              })
        })
      )
      renderPage(['orders.read', permission])
      fireEvent.click(await screen.findByRole('button', { name: button }))
      const reason = screen.getByRole('textbox', { name: 'Reason' })
      fireEvent.change(reason, { target: { value: 'Audited operation' } })
      if ('carrier' in extra) {
        fireEvent.change(screen.getByRole('textbox', { name: 'Carrier' }), {
          target: { value: extra.carrier },
        })
        fireEvent.change(screen.getByRole('textbox', { name: 'Tracking number' }), {
          target: { value: extra.trackingNumber },
        })
      }
      fireEvent.click(screen.getByRole('button', { name: 'Confirm operation' }))
      await screen.findByText('Request failed. Please try again later.')
      expect((reason as HTMLTextAreaElement).value).toBe('Audited operation')
      const expected = { confirm: true, reason: 'Audited operation', ...extra }
      expect(requests).toEqual([expected])
      fail = false
      fireEvent.click(screen.getByRole('button', { name: 'Confirm operation' }))
      await waitFor(() => expect(requests).toEqual([expected, expected]))
      expect(keys[0]).toBeTruthy()
      expect(keys[1]).toBe(keys[0])
    }
  )
})
