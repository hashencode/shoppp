import type { AdminOrder, AdminPermission } from '@shoppp/contracts'
import React from 'react'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from '@rstest/core'
import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

import { ThemeProvider } from '../../shared/contexts/theme-context'
import { AuthTestProvider } from '../../test/auth-context-fixture'
import { renderInLocale } from '../../test/render-in-locale'
import { FulfillmentPage } from './fulfillment-page'

void React

if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

const fulfillmentOrder: AdminOrder = {
  createdAt: '2026-09-20T00:00:00.000Z',
  currency: 'USD',
  email: 'shopper@example.test',
  fulfillmentStatus: 'unfulfilled',
  grandTotal: 2500,
  orderStatus: 'confirmed',
  paymentStatus: 'paid',
  publicReference: 'ORD-FULFILL',
}

const baseline = { queue: 'fulfillment', page: '1', pageSize: '20' }
const queries: Record<string, string>[] = []
let fail = false
let empty = false
const server = setupServer(
  http.get('*/admin/orders', ({ request }) => {
    const params = Object.fromEntries(new URL(request.url).searchParams)
    queries.push(params)
    if (fail) {
      return HttpResponse.json(
        { error: { code: 'read_failed', message: 'Try the read again.' } },
        { status: 503 }
      )
    }
    const data = empty
      ? []
      : [
          {
            ...fulfillmentOrder,
            publicReference:
              params.query ||
              (params.page === '2' ? 'ORD-PAGE2' : fulfillmentOrder.publicReference),
          },
        ]
    return HttpResponse.json({
      data,
      meta: { page: Number(params.page), pageSize: 20, total: empty ? 0 : 21 },
    })
  })
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  queries.length = 0
  fail = false
  empty = false
  localStorage.clear()
})
afterAll(() => server.close())

const OrderDestination = () => {
  const location = useLocation()
  return (
    <div>
      {location.pathname}
      {location.search}
    </div>
  )
}

const renderPage = (permissions: readonly AdminPermission[] = ['orders.fulfill', 'orders.read']) =>
  renderInLocale(
    <AuthTestProvider permissions={permissions} role="order_operator">
      <ThemeProvider>
        <MemoryRouter initialEntries={['/fulfillment']}>
          <Routes>
            <Route path="/fulfillment" element={<FulfillmentPage />} />
            <Route path="/orders/:reference" element={<OrderDestination />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </AuthTestProvider>,
    'en-US'
  )

describe('FulfillmentPage', () => {
  it('scopes each page, search and reset to the fulfillment queue', async () => {
    renderPage()
    await screen.findByText('ORD-FULFILL')
    expect(queries).toEqual([baseline])
    fireEvent.click(document.querySelector('.ant-pagination-next button')!)
    await screen.findByText('ORD-PAGE2')
    expect(queries.at(-1)).toEqual({ ...baseline, page: '2' })

    fireEvent.change(screen.getByLabelText('Search orders'), { target: { value: ' ORD-PACKED ' } })
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Fulfillment status' }))
    fireEvent.click((await screen.findAllByText('Packed')).at(-1)!)
    expect(queries).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: /^(loading )?Search$/ }))
    await screen.findByText('ORD-PACKED')
    expect(queries.at(-1)).toEqual({
      ...baseline,
      query: 'ORD-PACKED',
      fulfillmentStatus: 'packed',
    })
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    await screen.findByText('ORD-FULFILL')
    expect(queries.at(-1)).toEqual(baseline)
  })

  it('retains the current queue page on refresh failure and retries that same request', async () => {
    renderPage()
    await screen.findByText('ORD-FULFILL')
    fireEvent.click(document.querySelector('.ant-pagination-next button')!)
    await screen.findByText('ORD-PAGE2')

    fail = true
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    await screen.findByText('Refresh failed. Showing previously loaded data.')
    expect(screen.getByText('ORD-PAGE2')).toBeTruthy()
    fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    await waitFor(() =>
      expect(screen.queryByText('Refresh failed. Showing previously loaded data.')).toBeNull()
    )
    expect(screen.getByText('ORD-PAGE2')).toBeTruthy()
    expect(queries.slice(1)).toEqual(Array(3).fill({ ...baseline, page: '2' }))
  })

  it('shows the initial read failure and an empty queue after a successful retry', async () => {
    fail = true
    renderPage()
    await screen.findByText('Orders to fulfill could not be loaded')
    fail = false
    empty = true
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByText('No orders to fulfill match these filters.')
    expect(queries).toEqual([baseline, baseline])
  })

  it('opens the order detail with a return path to fulfillment in the same tab', async () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 4, name: 'Order fulfillment' })).toBeTruthy()
    await screen.findByText('ORD-FULFILL')
    fireEvent.click(screen.getByRole('button', { name: 'View order' }))
    expect(await screen.findByText('/orders/ORD-FULFILL?from=fulfillment')).toBeTruthy()
  })

  it('explains the missing order read grant without requesting order data', async () => {
    renderPage(['orders.fulfill'])
    expect(
      screen.getByText(
        'Ask your administrator for permission to view orders in the fulfillment queue.'
      )
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Search' })).toBeNull()
    expect(queries).toEqual([])
  })
})
