import React from 'react'
import { App } from 'antd'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from '@rstest/core'
import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { ThemeProvider } from '../../shared/contexts/theme-context'
import { AuthTestProvider } from '../../test/auth-context-fixture'
import { CollectionFormPage } from './collection-form-page'

void React

if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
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
    candidateReleaseId: 'candidate-1',
    candidateStaleCause: null,
    liveDigest: null,
    liveReleaseId: null,
    liveStaleCause: 'saved_version_newer' as const,
  },
  coverAssetId: null,
  createdAt: '2026-09-23T00:00:00.000Z',
  description: 'Travel products',
  id: 'collection-001',
  name: 'Travel',
  productIds: ['product-001', 'product-002'],
  products: [
    { id: 'product-001', name: 'Carry-on', position: 0, slug: 'carry-on' },
    { id: 'product-002', name: 'Checked luggage', position: 1, slug: 'checked-luggage' },
  ],
  publishedAt: null,
  seo: { description: 'Travel products', title: 'Travel' },
  slug: 'travel',
  status: 'draft' as const,
  updatedAt: '2026-09-23T00:00:00.000Z',
  version: 2,
}

let submitted: unknown
const server = setupServer(
  http.get('*/admin/catalog/collections/media', () => HttpResponse.json({ data: [] })),
  http.get('*/admin/catalog/collections/collection-001', () =>
    HttpResponse.json({ data: collection })
  ),
  http.get('*/admin/catalog/products', () =>
    HttpResponse.json({
      data: [
        { id: 'product-001', name: 'Carry-on', slug: 'carry-on', status: 'draft', version: 1 },
        {
          id: 'product-002',
          name: 'Checked luggage',
          slug: 'checked-luggage',
          status: 'draft',
          version: 1,
        },
      ],
      meta: { total: 2 },
    })
  ),
  http.put('*/admin/catalog/collections/collection-001', async ({ request }) => {
    submitted = await request.json()
    return HttpResponse.json({ data: { ...collection, version: 3 } })
  })
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  submitted = undefined
  server.resetHandlers()
})
afterAll(() => server.close())

const CurrentPath = () => {
  const { pathname, search } = useLocation()
  return (
    <span data-testid="current-path">
      {pathname}
      {search}
    </span>
  )
}

const renderPage = (
  entry = '/catalog/collections/form?mode=modify&id=collection-001',
  publish = false
) =>
  render(
    <AuthTestProvider
      permissions={
        publish
          ? ['catalog.read', 'catalog.write', 'catalog.publish']
          : ['catalog.read', 'catalog.write']
      }
    >
      <ThemeProvider>
        <App>
          <MemoryRouter initialEntries={[entry]}>
            <CurrentPath />
            <CollectionFormPage />
          </MemoryRouter>
        </App>
      </ThemeProvider>
    </AuthTestProvider>
  )

describe('CollectionFormPage', () => {
  it('clears the product search on reset and ignores the old search response', async () => {
    let release!: () => void
    const delayed = new Promise<void>((resolve) => {
      release = resolve
    })
    let requested = false
    server.use(
      http.get('*/admin/catalog/products', async ({ request }) => {
        if (new URL(request.url).searchParams.get('query') === 'Late') {
          requested = true
          await delayed
          return HttpResponse.json({
            data: [{ id: 'late-product', name: 'Late search result', slug: 'late' }],
            meta: { total: 1 },
          })
        }
        return HttpResponse.json({ data: [], meta: { total: 0 } })
      })
    )
    renderPage()
    await screen.findByLabelText('名称')
    const search = screen.getByRole('combobox', { name: '添加商品' }) as HTMLInputElement
    fireEvent.change(search, { target: { value: 'Late' } })
    await waitFor(() => expect(requested).toBe(true))
    fireEvent.click(screen.getByRole('button', { name: /^重\s*置$/ }))
    fireEvent.click(await screen.findByRole('button', { name: /^确\s*认$/ }))
    await waitFor(() => expect(search.value).toBe(''))
    await act(async () => {
      release()
      await delayed
    })
    fireEvent.mouseDown(search)
    expect(screen.queryByText('Late search result')).toBeNull()
    expect(screen.getByText('Carry-on')).toBeTruthy()
  })

  it('keeps the product picker populated when resetting unchanged membership and search', async () => {
    let reads = 0
    server.use(
      http.get('*/admin/catalog/products', () => {
        reads += 1
        return HttpResponse.json({
          data: [{ id: 'duffle', name: 'Promo duffle', slug: 'duffle' }],
          meta: { total: 1 },
        })
      })
    )
    renderPage()
    await screen.findByLabelText('名称')
    await waitFor(() => expect(reads).toBe(1))
    fireEvent.click(screen.getByRole('button', { name: /^重\s*置$/ }))
    fireEvent.click(await screen.findByRole('button', { name: /^确\s*认$/ }))
    await waitFor(() => expect(reads).toBe(2))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: '添加商品' }))
    expect(await screen.findByText('Promo duffle — duffle')).toBeTruthy()
  })

  it('prompts before leaving a new collection with only a cover selected', async () => {
    server.use(
      http.get('*/admin/catalog/collections/media', () =>
        HttpResponse.json({
          data: [{ id: 'cover-001', productName: 'Travel', alt: 'Travel cover' }],
        })
      )
    )
    renderPage('/catalog/collections/form?mode=add')
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: '封面素材' }))
    fireEvent.click(await screen.findByText('Travel · Travel cover'))
    fireEvent.click(screen.getByLabelText('返回'))
    fireEvent.click(await screen.findByRole('button', { name: '继续编辑' }))
    expect(
      screen.getByRole('combobox', { name: '封面素材' }).closest('.ant-select')?.textContent
    ).toContain('Travel · Travel cover')
    expect(submitted).toBeUndefined()
  })

  it('shows a published collection as a future source and keeps historical deployment in closed details', async () => {
    server.use(
      http.get('*/admin/catalog/collections/collection-001', () =>
        HttpResponse.json({
          data: {
            ...collection,
            status: 'published',
            candidate: {
              ...collection.candidate,
              liveReleaseId: 'historical-release',
              liveStaleCause: null,
            },
          },
        })
      )
    )
    renderPage('/catalog/collections/form?mode=readonly&id=collection-001')
    expect(
      await screen.findByText('发布后，此系列可供后续店铺版本使用；当前店铺展示不变。')
    ).toBeTruthy()
    expect(screen.getByText('系列版本详情').closest('details')?.open).toBe(false)
    expect(screen.getByText('此来源曾被已部署的店铺版本使用。')).toBeTruthy()
    expect(screen.queryByText('已上线')).toBeNull()
    expect(screen.queryByRole('button', { name: /^保\s*存$/ })).toBeNull()
    await act(async () => {
      fireEvent.submit(screen.getByLabelText('名称').closest('form')!)
    })
    expect(submitted).toBeUndefined()
  })

  it('searches beyond the first media page and submits the selected cover stable ID', async () => {
    const queries: string[] = []
    server.use(
      http.get('*/admin/catalog/collections/media', ({ request }) => {
        const query = new URL(request.url).searchParams.get('query') ?? ''
        queries.push(query)
        return HttpResponse.json({
          data:
            query === 'Archive'
              ? [{ id: 'media.archive-cover', productName: 'Archive', alt: 'Travel cover' }]
              : Array.from({ length: 100 }, (_, index) => ({
                  id: `media.recent-${index}`,
                  productName: 'Recent',
                  alt: `Cover ${index}`,
                })),
        })
      })
    )
    renderPage()
    const cover = await screen.findByRole('combobox', { name: '封面素材' })
    await waitFor(() => expect(queries).toEqual(['']))
    fireEvent.mouseDown(cover)
    fireEvent.change(cover, { target: { value: 'Archive' } })
    fireEvent.click(await screen.findByText('Archive · Travel cover'))
    fireEvent.click(screen.getByRole('button', { name: /^保\s*存$/ }))
    await waitFor(() =>
      expect(submitted).toEqual({
        coverAssetId: 'media.archive-cover',
        description: 'Travel products',
        expectedVersion: 2,
        name: 'Travel',
        productIds: ['product-001', 'product-002'],
        reason: '',
        redirectFromOldSlug: false,
        seoDescription: 'Travel products',
        seoTitle: 'Travel',
        slug: 'travel',
        status: 'draft',
      })
    )
    expect(queries).toContain('Archive')
  })

  it('clears an existing cover through the form and submits null', async () => {
    server.use(
      http.get('*/admin/catalog/collections/collection-001', () =>
        HttpResponse.json({ data: { ...collection, coverAssetId: 'media.existing-cover' } })
      ),
      http.get('*/admin/catalog/collections/media', ({ request }) =>
        HttpResponse.json({
          data:
            new URL(request.url).searchParams.get('selected') === 'media.existing-cover'
              ? [{ id: 'media.existing-cover', productName: 'Travel', alt: 'Existing cover' }]
              : [],
        })
      )
    )
    renderPage()
    const cover = await screen.findByRole('combobox', { name: '封面素材' })
    await waitFor(() =>
      expect(cover.closest('.ant-select')?.textContent).toContain('Travel · Existing cover')
    )
    const clear = cover.closest('.ant-select')?.querySelector<HTMLElement>('.ant-select-clear')
    expect(clear).toBeTruthy()
    fireEvent.mouseDown(clear!)
    fireEvent.click(clear!)
    fireEvent.click(screen.getByRole('button', { name: /^保\s*存$/ }))
    await waitFor(() =>
      expect(submitted).toEqual({
        coverAssetId: null,
        description: 'Travel products',
        expectedVersion: 2,
        name: 'Travel',
        productIds: ['product-001', 'product-002'],
        reason: '',
        redirectFromOldSlug: false,
        seoDescription: 'Travel products',
        seoTitle: 'Travel',
        slug: 'travel',
        status: 'draft',
      })
    )
  })

  it('prefills a new English slug and omits ordinary save notes', async () => {
    server.use(
      http.post('*/admin/catalog/collections', async ({ request }) => {
        submitted = await request.json()
        return HttpResponse.json({ data: collection }, { status: 201 })
      })
    )
    renderPage('/catalog/collections/form?mode=add')
    const name = await screen.findByLabelText('名称')
    fireEvent.change(name, { target: { value: 'Travel Essentials' } })
    fireEvent.blur(name)
    expect((screen.getByLabelText('网址后缀') as HTMLInputElement).value).toBe('travel-essentials')
    fireEvent.click(screen.getByRole('button', { name: /^保\s*存$/ }))
    await waitFor(() =>
      expect(submitted).toEqual({
        coverAssetId: null,
        description: '',
        productIds: [],
        redirectFromOldSlug: false,
        seoDescription: '',
        name: 'Travel Essentials',
        slug: 'travel-essentials',
        seoTitle: '',
        reason: '',
        status: 'draft',
      })
    )
  })

  it('still requires a reason for a currently published Collection', async () => {
    server.use(
      http.get('*/admin/catalog/collections/collection-001', () =>
        HttpResponse.json({ data: { ...collection, status: 'published' } })
      )
    )
    renderPage('/catalog/collections/form?mode=modify&id=collection-001', true)
    await screen.findByLabelText('名称')
    expect(screen.queryByLabelText('变更原因')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^保\s*存$/ }))
    const reason = await screen.findByLabelText('变更原因')
    fireEvent.click(screen.getByRole('button', { name: '保存变更' }))
    await waitFor(() => expect(reason.getAttribute('aria-invalid')).toBe('true'))
    expect(submitted).toBeUndefined()
    fireEvent.change(reason, { target: { value: 'Spring update' } })
    fireEvent.click(screen.getByRole('button', { name: '保存变更' }))
    await waitFor(() =>
      expect(submitted).toMatchObject({ reason: 'Spring update', status: 'published' })
    )
  })

  it('saves ordered membership with the loaded expectedVersion', async () => {
    renderPage()
    expect(await screen.findByText('Carry-on')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '上移Checked luggage' }))
    fireEvent.click(screen.getByRole('button', { name: /^保\s*存$/ }))
    await waitFor(() =>
      expect(submitted).toEqual({
        coverAssetId: null,
        description: 'Travel products',
        expectedVersion: 2,
        name: 'Travel',
        productIds: ['product-002', 'product-001'],
        reason: '',
        redirectFromOldSlug: false,
        seoDescription: 'Travel products',
        seoTitle: 'Travel',
        slug: 'travel',
        status: 'draft',
      })
    )
  })

  it('keeps edited fields when a stale writer is rejected', async () => {
    server.use(
      http.put('*/admin/catalog/collections/collection-001', () =>
        HttpResponse.json(
          { error: { code: 'stale_collection_version', message: 'Reload before saving.' } },
          { status: 409 }
        )
      )
    )
    renderPage()
    const name = await screen.findByLabelText('名称')
    fireEvent.change(name, { target: { value: 'Unsaved travel edit' } })
    fireEvent.click(screen.getByRole('button', { name: /^保\s*存$/ }))
    expect(await screen.findByText('此商品系列已发生变更，请重新加载后再保存。')).toBeTruthy()
    expect((name as HTMLInputElement).value).toBe('Unsaved travel edit')
  })

  it('merges a handed-off nonmember Product into an existing Collection save', async () => {
    server.use(
      http.get('*/admin/catalog/products', ({ request }) => {
        const selected = new URL(request.url).searchParams.get('id') === 'product-003'
        return HttpResponse.json({
          data: selected ? [{ id: 'product-003', name: 'Weekend bag', slug: 'weekend-bag' }] : [],
          meta: { total: selected ? 1 : 0 },
        })
      })
    )
    renderPage(
      '/catalog/collections/form?mode=modify&id=collection-001&handoffProductId=product-003'
    )
    expect(await screen.findByText('Weekend bag')).toBeTruthy()
    expect(screen.queryByText('product-003')).toBeNull()
    expect(screen.queryByLabelText('备注（选填）')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^保\s*存$/ }))
    await waitFor(() =>
      expect(submitted).toEqual({
        coverAssetId: null,
        description: 'Travel products',
        expectedVersion: 2,
        name: 'Travel',
        productIds: ['product-001', 'product-002', 'product-003'],
        reason: '',
        redirectFromOldSlug: false,
        seoDescription: 'Travel products',
        seoTitle: 'Travel',
        slug: 'travel',
        status: 'draft',
      })
    )
  })
  it('retires the handoff preselection after a save, including reloading the saved editor URL', async () => {
    let persisted = collection
    server.use(
      http.get('*/admin/catalog/collections/collection-001', () =>
        HttpResponse.json({ data: persisted })
      ),
      http.put('*/admin/catalog/collections/collection-001', async ({ request }) => {
        const changes = (await request.json()) as { productIds: string[]; name: string }
        submitted = changes
        persisted = {
          ...persisted,
          name: changes.name,
          productIds: changes.productIds,
          products: collection.products.filter(({ id }) => changes.productIds.includes(id)),
          version: persisted.version + 1,
        }
        return HttpResponse.json({ data: persisted })
      })
    )
    const source = '/catalog/products/form?mode=modify&id=product-001'
    const editor = renderPage(
      '/catalog/collections/form?mode=modify&id=collection-001&handoffProductId=product-001&returnTo=' +
        encodeURIComponent(source)
    )
    fireEvent.click(await screen.findByRole('button', { name: '移除 Carry-on' }))
    fireEvent.click(screen.getByRole('button', { name: /^保\s*存$/ }))
    await screen.findAllByText('商品系列已保存')
    fireEvent.click(document.querySelector('.ant-modal-close')!)
    const path = screen.getByTestId('current-path').textContent!
    expect(path).not.toContain('handoffProductId')
    expect(new URL(path, 'https://admin.invalid').searchParams.get('returnTo')).toBe(source)
    editor.unmount()
    renderPage(path)
    const name = await screen.findByLabelText('名称')
    expect(screen.queryByRole('button', { name: '移除 Carry-on' })).toBeNull()
    fireEvent.change(name, { target: { value: 'Second edit' } })
    fireEvent.click(screen.getByRole('button', { name: /^保\s*存$/ }))
    await waitFor(() =>
      expect(submitted).toMatchObject({ name: 'Second edit', productIds: ['product-002'] })
    )
  })

  it('shows only saved members when a nonmember Product opens a readonly collection', async () => {
    renderPage(
      '/catalog/collections/form?mode=readonly&id=collection-001&handoffProductId=product-003'
    )
    await screen.findByText('Carry-on')
    expect(screen.queryByText('product-003')).toBeNull()
    expect(screen.queryByText('商品名称暂不可用')).toBeNull()
    expect(screen.queryByRole('combobox', { name: '添加商品' })).toBeNull()
    expect(screen.queryByRole('button', { name: '上移Checked luggage' })).toBeNull()
  })
})
