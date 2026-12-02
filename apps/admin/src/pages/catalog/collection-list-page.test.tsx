import React from 'react'
import { App, ConfigProvider } from 'antd'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it, rs } from '@rstest/core'
import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { ThemeProvider } from '../../shared/contexts/theme-context'
import { AuthTestProvider } from '../../test/auth-context-fixture'
import { renderInLocale } from '../../test/render-in-locale'
import { CollectionFormPage } from './collection-form-page'
import { CollectionListPage } from './collection-list-page'

void React

if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: () => ({
      matches: false,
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

const collection = {
  candidate: {
    candidateDigest: 'a'.repeat(64),
    candidateReleaseId: 'candidate-001',
    candidateStaleCause: null,
    liveDigest: null,
    liveReleaseId: null,
    liveStaleCause: 'saved_version_newer',
  },
  coverAssetId: null,
  createdAt: '2026-09-23T00:00:00.000Z',
  description: 'Travel products',
  id: 'collection-001',
  name: 'Travel',
  productIds: ['product-001'],
  products: [{ id: 'product-001', name: 'Carry-on', position: 0, slug: 'carry-on' }],
  publishedAt: null,
  seo: { description: 'Travel products', title: 'Travel' },
  slug: 'travel',
  status: 'draft',
  updatedAt: '2026-09-23T00:00:00.000Z',
  version: 2,
}

const TestListPage = () => (
  <ConfigProvider theme={{ token: { motion: false } }}>
    <App>
      <CollectionListPage />
    </App>
  </ConfigProvider>
)
let reads = 0
let submitted: unknown
let requestedProductId: string | null = null
const server = setupServer(
  http.get('*/admin/catalog/collections/media', () => HttpResponse.json({ data: [] })),
  http.get('*/admin/catalog/collections/collection-001', () =>
    HttpResponse.json({ data: collection })
  ),
  http.get('*/admin/catalog/products', () =>
    HttpResponse.json({ data: collection.products, meta: { total: 1 } })
  ),
  http.put('*/admin/catalog/collections/collection-001', async ({ request }) => {
    submitted = await request.json()
    return HttpResponse.json({ data: { ...collection, version: 3 } })
  }),
  http.get('*/admin/catalog/collections', ({ request }) => {
    reads += 1
    requestedProductId = new URL(request.url).searchParams.get('productId')
    return HttpResponse.json({
      data: [collection],
      meta: { total: 1 },
    })
  })
)

const LocationProbe = () => {
  const location = useLocation()
  return (
    <div>
      {location.pathname}
      {location.search}
    </div>
  )
}

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  reads = 0
  submitted = undefined
  rs.restoreAllMocks()
  requestedProductId = null
  server.resetHandlers()
})
afterAll(() => server.close())

describe('CollectionListPage', () => {
  it('opens create and edit pages and inspects collections in the list drawer', async () => {
    const open = rs.spyOn(window, 'open').mockImplementation(() => null)
    renderInLocale(
      <AuthTestProvider permissions={['catalog.read', 'catalog.write']}>
        <ThemeProvider>
          <MemoryRouter>
            <TestListPage />
          </MemoryRouter>
        </ThemeProvider>
      </AuthTestProvider>
    )
    await screen.findByText('Travel')
    const search = screen.getByPlaceholderText('Search name or slug')
    fireEvent.change(search, { target: { value: 'Travel' } })
    fireEvent.click(screen.getByRole('button', { name: /^(loading )?Search$/ }))
    await waitFor(() => expect(reads).toBe(2))
    for (const [button, expected] of [
      ['New collection', 'mode=add'],
      ['Edit', 'mode=modify&id=collection-001'],
    ]) {
      fireEvent.click(screen.getByRole('button', { name: button! }))
      expect(open).toHaveBeenLastCalledWith(
        expect.stringContaining(`/catalog/collections/form?${expected}`),
        '_blank',
        'noopener,noreferrer'
      )
    }
    for (const button of ['Travel', 'View']) {
      fireEvent.click(screen.getByRole('button', { name: button }))
      const details = await screen.findByText('Collection version details')
      const drawer = details.closest('[role="dialog"]') as HTMLElement
      expect(within(drawer).getByText('Carry-on')).toBeTruthy()
      expect(within(drawer).queryByRole('button', { name: 'Save' })).toBeNull()
      expect(open).toHaveBeenCalledTimes(2)
      fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }))
      await waitFor(() => expect(within(drawer).queryByText('Carry-on')).toBeNull())
      expect((search as HTMLInputElement).value).toBe('Travel')
      expect(reads).toBe(2)
    }
  })

  const productPath = '/catalog/products/form?mode=modify&id=product-001'
  const listPath =
    '/catalog/collections?handoffProductId=product-001&returnTo=' + encodeURIComponent(productPath)
  const fromProduct = () =>
    renderInLocale(
      <AuthTestProvider permissions={['catalog.read', 'catalog.write']}>
        <ThemeProvider>
          <MemoryRouter initialEntries={[listPath]}>
            <Routes>
              <Route path="/catalog/collections" element={<TestListPage />} />
              <Route
                path="/catalog/collections/form"
                element={
                  <App>
                    <CollectionFormPage />
                  </App>
                }
              />
              <Route path="/catalog/products/form" element={<LocationProbe />} />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </AuthTestProvider>
    )

  it('returns directly to the Product even when no collection was opened', async () => {
    fromProduct()
    await waitFor(() => expect(requestedProductId).toBe('product-001'))
    expect(screen.getByText('Carry-on')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back to product' }))
    expect(await screen.findByText(productPath)).toBeTruthy()
  })

  it('retains the source Product through show-all, independent editing, save and confirmation', async () => {
    fromProduct()
    await waitFor(() => expect(requestedProductId).toBe('product-001'))
    fireEvent.click(screen.getByRole('button', { name: 'Show all Collections' }))
    await waitFor(() => expect(requestedProductId).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(await screen.findByRole('heading', { name: 'Edit collection' })).toBeTruthy()
    const name = await screen.findByLabelText('Name')
    fireEvent.change(name, { target: { value: 'Updated Travel' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findAllByText('Collection saved')).toBeTruthy()
    expect(submitted).toMatchObject({
      expectedVersion: 2,
      name: 'Updated Travel',
      productIds: ['product-001'],
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(await screen.findByText(productPath)).toBeTruthy()
  })

  it('hides Collection mutation actions without catalog.write', async () => {
    renderInLocale(
      <AuthTestProvider permissions={['catalog.read']}>
        <ThemeProvider>
          <MemoryRouter>
            <TestListPage />
          </MemoryRouter>
        </ThemeProvider>
      </AuthTestProvider>
    )
    expect(await screen.findByText('Travel')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'New collection' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(screen.getByRole('button', { name: 'View' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'View' }))
    const details = await screen.findByText('Collection version details')
    const drawer = details.closest('[role="dialog"]') as HTMLElement
    expect(within(drawer).getByText('Carry-on')).toBeTruthy()
    expect(within(drawer).queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(within(drawer).queryByRole('button', { name: 'Save' })).toBeNull()
    expect(submitted).toBeUndefined()
  })
})
