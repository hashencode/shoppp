import React from 'react'
import { App, ConfigProvider } from 'antd'
import axios from 'axios'
import { apiClient } from '../../infrastructure/http/api-client'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it, rstest } from '@rstest/core'
import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AuthTestProvider } from '../../test/auth-context-fixture'
import { ThemeProvider } from '../../shared/contexts/theme-context'
import { I18nProvider, LANGUAGE_STORAGE_KEY, useI18n } from '../../shared/contexts/i18n-context'
import type {
  ProductDetail,
  ProductDraftPayload,
  PublishedProductRevisionContent,
  PublishedProductRevisionState,
} from '../../services/catalog/api'
import * as catalogApi from '../../services/catalog/api'
import { CatalogFormPage } from './catalog-form-page'
import { productDraftPayload, productDraftValues } from './product-draft-fields'

void React

if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  })
}

if (!window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver
}

const detail: ProductDetail = {
  product: {
    id: 'product-001',
    slug: 'carry-on',
    name: 'Carry-on',
    option_definitions_json:
      '[{"name":"color","presentation":"text","values":[{"label":"Black"}]}]',
    description: 'International carry-on',
    status: 'draft',
    seo_title: 'Carry-on suitcase',
    seo_description: 'Shop a lightweight international carry-on.',
    updated_at: '2026-09-16T03:00:00.000Z',
    version: 3,
  },
  variants: [
    {
      id: 'variant-001',
      sku: 'CASE-CARRY-BLK',
      title: 'Black',
      option_values_json: '{"color":"Black"}',
      weight_grams: 2900,
    },
  ],
  prices: [
    {
      amount: 12900,
      compare_at_amount: 15900,
      currency: 'USD',
      price_list_code: 'GLOBAL-USD',
      variant_id: 'variant-001',
    },
  ],
  media: [
    {
      alt_text: 'Black carry-on',
      height: 1200,
      id: 'media-001',
      r2_key: 'catalog/products/carry-on.webp',
      width: 1200,
    },
  ],
}

const confirmPublication = async (reason: string) => {
  const dialog = await screen.findByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('发布原因'), { target: { value: reason } })
  fireEvent.click(within(dialog).getByRole('button', { name: /^发\s*布$/ }))
}

const originalAdapter = apiClient.defaults.adapter
const originalCreateObjectURL = window.URL.createObjectURL
const originalRevokeObjectURL = window.URL.revokeObjectURL

const server = setupServer(
  http.get('*/admin/catalog/products/product-001', () => HttpResponse.json({ data: detail })),
  http.get('*/admin/catalog/products/product-001/revisions', () =>
    HttpResponse.json({ data: { draft: null, productVersion: 3, published: null } })
  )
)

const renderReadonly = () =>
  render(
    <MemoryRouter initialEntries={['/catalog/products/form?mode=readonly&id=product-001']}>
      <AuthTestProvider permissions={['catalog.read']}>
        <ThemeProvider>
          <ConfigProvider theme={{ token: { motion: false } }}>
            <App>
              <CatalogFormPage />
            </App>
          </ConfigProvider>
        </ThemeProvider>
      </AuthTestProvider>
    </MemoryRouter>
  )

const LocaleControl = () => {
  const { locale, setLocale } = useI18n()
  return (
    <button onClick={() => setLocale(locale === 'zh-CN' ? 'en-US' : 'zh-CN')}>
      Switch language
    </button>
  )
}

const renderModify = (productDetail: ProductDetail = detail, withLocaleControl = false) => {
  server.use(
    http.get('*/admin/catalog/products/product-001', () =>
      HttpResponse.json({ data: productDetail })
    )
  )
  const editor = (
    <MemoryRouter initialEntries={['/catalog/products/form?mode=modify&id=product-001']}>
      <AuthTestProvider permissions={['catalog.read', 'catalog.write']}>
        <ThemeProvider>
          <ConfigProvider theme={{ token: { motion: false } }}>
            <App>
              <CatalogFormPage />
            </App>
          </ConfigProvider>
        </ThemeProvider>
      </AuthTestProvider>
    </MemoryRouter>
  )
  return render(
    withLocaleControl ? (
      <I18nProvider>
        <LocaleControl />
        {editor}
      </I18nProvider>
    ) : (
      editor
    )
  )
}

const openOptions = async (readonly = false) => {
  fireEvent.click(
    await screen.findByRole('button', { name: readonly ? '查看选项展示' : '编辑选项展示' })
  )
  return screen.findByRole('dialog', { name: '选项展示' })
}
const openPresentation = async () => {
  fireEvent.click(await screen.findByRole('button', { name: '编辑商品展示' }))
  return screen.findByRole('dialog', { name: '商品展示' })
}
const confirmSaveResult = async () => {
  await waitFor(() => expect(document.querySelector('.ant-notification-notice-success')).toBeTruthy())
  expect(document.querySelector('.ant-modal-confirm-success')).toBeNull()
  await waitFor(() => expect(document.querySelector('.ant-drawer')).toBeNull())
}

const deferredResponse = () => {
  let resolve!: () => void
  const promise = new Promise<void>((complete) => {
    resolve = complete
  })
  return { promise, resolve }
}

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  rstest.restoreAllMocks()
  apiClient.defaults.adapter = originalAdapter
  window.URL.createObjectURL = originalCreateObjectURL
  window.URL.revokeObjectURL = originalRevokeObjectURL
})
afterAll(() => server.close())

describe('CatalogFormPage', () => {
  it('retains failed option edits and resets to the saved swatches without replaying the write', async () => {
    let writes = 0
    server.use(
      http.patch('*/admin/catalog/products/product-001/option-definitions', () => {
        writes += 1
        return HttpResponse.json(
          { error: { code: 'save_failed', message: 'Unable to save these color swatches' } },
          { status: 503 }
        )
      })
    )
    renderModify({
      ...detail,
      product: {
        ...detail.product,
        option_definitions_json:
          '[{"name":"color","presentation":"color","values":[{"label":"Black","swatch":"#111111"}]}]',
      },
    })
    const drawer = await openOptions()
    const swatch = within(drawer).getByLabelText('color Black 色样') as HTMLInputElement
    fireEvent.change(swatch, { target: { value: '#225588' } })
    fireEvent.click(within(drawer).getByRole('button', { name: /^保\s*存$/ }))
    await screen.findByText('Unable to save these color swatches')
    const errorModal = document.querySelector('.ant-modal-confirm-error') as HTMLElement
    expect(errorModal).toBeTruthy()
    expect(drawer.querySelector('.ant-alert-error')).toBeNull()
    expect(swatch.value).toBe('#225588')
    fireEvent.click(within(errorModal).getByRole('button', { name: /确\s*认/ }))
    await waitFor(() => {
      const leaving = document.querySelector('.ant-modal-confirm-error') as HTMLElement | null
      if (leaving) {
        fireEvent.animationEnd(leaving)
        fireEvent.transitionEnd(leaving)
      }
      expect(document.querySelector('.ant-modal-confirm-error')).toBeNull()
    })
    const resetButton = within(drawer).getByRole('button', { name: /^重\s*置$/ }) as HTMLButtonElement
    await waitFor(() => expect(resetButton.disabled).toBe(false))
    fireEvent.click(resetButton)
    fireEvent.click(await screen.findByRole('button', { name: /^确\s*认$/ }))
    await waitFor(() => expect(swatch.value).toBe('#111111'))
    expect(writes).toBe(1)
  })

  it('opens option maintenance in a drawer without replacing the main product draft', async () => {
    renderModify()
    const name = await screen.findByLabelText('名称')
    fireEvent.change(name, { target: { value: 'Unsaved product name' } })
    expect(screen.queryByRole('combobox', { name: 'color 展示类型' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '编辑选项展示' }))
    const drawer = await screen.findByRole('dialog', { name: '选项展示' })
    expect(within(drawer).getByRole('combobox', { name: 'color 展示类型' })).toBeTruthy()
    expect((name as HTMLInputElement).value).toBe('Unsaved product name')
  })

  it('loads a product in readonly mode without mutation controls', async () => {
    renderReadonly()
    await waitFor(() => expect(screen.getByDisplayValue('Carry-on')).toBeTruthy())
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull()
    let writes = 0
    server.use(
      http.put('*/admin/catalog/products/product-001', () => {
        writes += 1
        return HttpResponse.json({ data: detail })
      })
    )
    await act(async () => {
      fireEvent.submit(screen.getByDisplayValue('Carry-on').closest('form')!)
    })
    expect(writes).toBe(0)
  })

  it('shows the standard not-found state when detail loading fails', async () => {
    server.use(
      http.get('*/admin/catalog/products/product-001', () =>
        HttpResponse.json(
          { error: { code: 'product_not_found', message: 'The product was not found.' } },
          { status: 404 }
        )
      )
    )
    renderReadonly()
    await waitFor(() => expect(screen.getByText('找不到这条记录，请返回列表重新选择。')).toBeTruthy())
  })

  it('preserves every stored variant, price and media item when editing a multi-variant draft', async () => {
    const productDetail: ProductDetail = {
      ...detail,
      product: { ...detail.product, status: 'draft' },
      variants: Array.from({ length: 12 }, (_, index) => ({
        id: `variant-${index + 1}`,
        sku: `SKU-${index + 1}`,
        title: `Variant ${index + 1}`,
        option_values_json: JSON.stringify({ color: `Color ${index + 1}` }),
        weight_grams: 100 + index,
      })),
      prices: Array.from({ length: 12 }, (_, index) => ({
        amount: 1000 + index,
        compare_at_amount: 2000 + index,
        currency: 'USD',
        price_list_code: 'GLOBAL-USD',
        variant_id: `variant-${index + 1}`,
      })),
      media: Array.from({ length: 6 }, (_, index) => ({
        alt_text: `Product view ${index + 1}`,
        height: 765,
        id: `media-${index + 1}`,
        r2_key: `catalog/products/view-${index + 1}.jpg`,
        width: 600,
      })),
    }

    let payload: ProductDraftPayload | undefined
    server.use(
      http.put('*/admin/catalog/products/product-001', async ({ request }) => {
        payload = (await request.json()) as ProductDraftPayload
        return HttpResponse.json({ data: { id: 'product-001', status: 'draft' } })
      })
    )
    renderModify(productDetail)
    expect(await screen.findByDisplayValue('SKU-12')).toBeTruthy()
    expect(screen.getByDisplayValue('Product view 6')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('名称'), { target: { value: 'Updated Carry-on' } })
    fireEvent.click(screen.getByRole('button', { name: /^保\s*存$/ }))
    await waitFor(() => expect(payload).toBeDefined())
    expect(payload!.variants).toHaveLength(12)
    expect(payload!.variants[11]).toMatchObject({
      sku: 'SKU-12',
      optionValues: { color: 'Color 12' },
      prices: [{ amount: 1011, compareAtAmount: 2011 }],
    })
    expect(payload!.media).toHaveLength(6)
    expect(payload!.media[5]).toMatchObject({
      r2Key: 'catalog/products/view-6.jpg',
      altText: 'Product view 6',
    })
  })

  it('keeps selected tag slugs when reading suggestions fails, and saves distinct new Chinese tags after retry', async () => {
    const existing = { id: 'tag-01', name: '旅行', slug: 'travel' }
    let reads = 0
    let submitted: ProductDraftPayload | undefined
    server.use(
      http.get('*/admin/catalog/categories', () => {
        reads++
        return reads === 1
          ? new HttpResponse(null, { status: 503 })
          : HttpResponse.json({ data: [existing, { name: '露营', slug: 'camping' }] })
      }),
      http.put('*/admin/catalog/products/product-001', async ({ request }) => {
        submitted = (await request.json()) as ProductDraftPayload
        return HttpResponse.json({ data: { id: 'product-001', status: 'draft' } })
      })
    )
    renderModify({ ...detail, categories: [existing] })
    const tags = await screen.findByRole('combobox', { name: '标签' })
    fireEvent.mouseDown(tags)
    expect(await screen.findByText('商品标签加载失败。')).toBeTruthy()
    expect(
      screen.getByText('旅行', { selector: '.ant-select-selection-item-content' })
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /重\s*试/ }))
    await waitFor(() => expect(reads).toBe(2))
    if (tags.getAttribute('aria-expanded') !== 'true') fireEvent.mouseDown(tags)
    fireEvent.click(
      await screen.findByText('露营', { selector: '.ant-select-item-option-content' })
    )
    for (const value of ['新品', '限量']) {
      fireEvent.change(tags, { target: { value } })
      fireEvent.click(
        await screen.findByText(value, { selector: '.ant-select-item-option-content' })
      )
      await screen.findByText(value, { selector: '.ant-select-selection-item-content' })
    }
    fireEvent.keyDown(tags, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: /^保\s*存$/ }))
    await waitFor(() => expect(submitted).toBeDefined())
    expect(submitted?.categories?.map((tag) => tag.name)).toEqual(['旅行', '露营', '新品', '限量'])
    expect(submitted?.categories?.map((tag) => tag.slug).slice(0, 2)).toEqual(['travel', 'camping'])
    expect(new Set(submitted?.categories?.map((tag) => tag.slug)).size).toBe(4)
  })

  it('keeps the identity of a replaced image and only includes identities loaded for this product', () => {
    const values = productDraftValues(detail)
    const original = values.media[0]!
    original.r2Key = 'catalog/products/replacement.webp'
    values.media.push({
      ...original,
      existingId: 'another-products-image',
      r2Key: 'catalog/products/new.webp',
    })
    const edited = productDraftPayload(values, detail)
    expect(edited.media[0]).toMatchObject({
      id: detail.media[0]!.id,
      r2Key: 'catalog/products/replacement.webp',
    })
    expect(edited.media[1]).not.toHaveProperty('id')
    expect(productDraftPayload(values, null).media.every((image) => !('id' in image))).toBe(true)
  })

  it('round-trips compare-at price for an editable single-variant draft', async () => {
    let submitted: ProductDraftPayload | undefined
    server.use(
      http.put('*/admin/catalog/products/product-001', async ({ request }) => {
        submitted = (await request.json()) as ProductDraftPayload
        return HttpResponse.json({ data: { id: 'product-001', status: 'draft' } })
      })
    )
    renderModify()

    const compareAtInput = await screen.findByLabelText('划线价（最小币种单位）')
    expect((compareAtInput as HTMLInputElement).value).toBe('15900')
    fireEvent.change(compareAtInput, { target: { value: '16900' } })
    fireEvent.click(screen.getByRole('button', { name: /^保\s*存$/ }))

    await waitFor(() => expect(submitted).toBeDefined())
    await waitFor(() =>
      expect(submitted).toEqual({
        categories: [],
        collections: [],
        description: 'International carry-on',
        expectedVersion: 3,
        media: [
          {
            id: 'media-001',
            altText: 'Black carry-on',
            height: 1200,
            r2Key: 'catalog/products/carry-on.webp',
            width: 1200,
          },
        ],
        name: 'Carry-on',
        seoDescription: 'Shop a lightweight international carry-on.',
        seoTitle: 'Carry-on suitcase',
        slug: 'carry-on',
        publicationStatus: 'draft',
        scheduledAt: null,
        variants: [
          {
            optionValues: { color: 'Black' },
            dimensionsMm: { height: 0, length: 0, width: 0 },
            prices: [
              {
                amount: 12900,
                compareAtAmount: 16900,
                currency: 'USD',
                priceListCode: 'GLOBAL-USD',
              },
            ],
            sku: 'CASE-CARRY-BLK',
            title: 'Black',
            weightGrams: 2900,
          },
        ],
      })
    )
  })

  it('shows read-only Collection membership and guards the filtered management handoff', async () => {
    const collectionDetail: ProductDetail = {
      ...detail,
      collections: [{ id: 'collection-001', name: 'Travel', slug: 'travel' }],
    }
    server.use(
      http.get('*/admin/catalog/products/product-001', () =>
        HttpResponse.json({ data: collectionDetail })
      )
    )
    render(
      <MemoryRouter initialEntries={['/catalog/products/form?mode=modify&id=product-001']}>
        <AuthTestProvider permissions={['catalog.read', 'catalog.write']}>
          <ThemeProvider>
            <App>
              <Routes>
                <Route path="/catalog/products/form" element={<CatalogFormPage />} />
                <Route path="/catalog/collections" element={<ReturnProbe />} />
              </Routes>
            </App>
          </ThemeProvider>
        </AuthTestProvider>
      </MemoryRouter>
    )

    expect(await screen.findByText('Travel')).toBeTruthy()
    expect(screen.queryByLabelText('Collection slugs')).toBeNull()
    fireEvent.change(screen.getByLabelText('名称'), { target: { value: 'Unsaved Carry-on' } })
    fireEvent.click(screen.getByRole('button', { name: '管理商品系列' }))
    expect((await screen.findAllByText('放弃未保存的商品更改？')).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: '前往商品系列' }))
    expect(
      await screen.findByText(
        '/catalog/collections?handoffProductId=product-001&returnTo=%2Fcatalog%2Fproducts%2Fform%3Fmode%3Dmodify%26id%3Dproduct-001'
      )
    ).toBeTruthy()
  })

  it('authors ordered multi-option swatches through the presentation-only endpoint', async () => {
    const optionDetail: ProductDetail = {
      ...detail,
      product: {
        ...detail.product,
        option_definitions_json: JSON.stringify([
          {
            name: 'Color',
            presentation: 'color',
            values: [
              { label: 'Blue', swatch: '#5881bf' },
              { label: 'Green', swatch: '#87a968' },
            ],
          },
          {
            name: 'Size',
            presentation: 'text',
            values: [{ label: 'M' }, { label: 'XL' }],
          },
        ]),
      },
      variants: [
        { ...detail.variants[0]!, option_values_json: '{"Color":"Blue","Size":"M"}' },
        {
          ...detail.variants[0]!,
          id: 'variant-002',
          option_values_json: '{"Color":"Green","Size":"XL"}',
          sku: 'CASE-CARRY-GRN',
          title: 'Green / XL',
        },
      ],
    }
    let submitted: unknown
    server.use(
      http.patch('*/admin/catalog/products/product-001/option-definitions', async ({ request }) => {
        submitted = await request.json()
        return HttpResponse.json({
          data: {
            id: 'product-001',
            optionDefinitions: (submitted as { optionDefinitions: unknown }).optionDefinitions,
            status: 'draft',
            version: 4,
          },
        })
      })
    )
    renderModify(optionDetail)
    const drawer = await openOptions()

    const blue = await screen.findByLabelText('Color Blue 色样')
    expect((blue as HTMLInputElement).value).toBe('#5881bf')
    expect(screen.getByText('Green')).toBeTruthy()
    expect(screen.getByText('XL')).toBeTruthy()
    fireEvent.change(blue, { target: { value: '#ABCDEF' } })
    fireEvent.blur(blue)
    fireEvent.click(within(drawer).getByRole('button', { name: /^保\s*存$/ }))

    await waitFor(() =>
      expect(submitted).toEqual({
        expectedVersion: 3,
        optionDefinitions: [
          {
            name: 'Color',
            presentation: 'color',
            values: [
              { label: 'Blue', swatch: '#abcdef' },
              { label: 'Green', swatch: '#87a968' },
            ],
          },
          { name: 'Size', presentation: 'text', values: [{ label: 'M' }, { label: 'XL' }] },
        ],
      })
    )
  })

  it('blocks malformed swatches locally and keeps published definitions readonly', async () => {
    const colorDetail: ProductDetail = {
      ...detail,
      product: {
        ...detail.product,
        option_definitions_json:
          '[{"name":"color","presentation":"color","values":[{"label":"Black","swatch":"#111111"}]}]',
      },
    }
    let writes = 0
    server.use(
      http.patch('*/admin/catalog/products/product-001/option-definitions', () => {
        writes += 1
        return HttpResponse.json({ data: {} })
      })
    )
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'zh-CN')
    const editableView = renderModify(colorDetail, true)
    const drawer = await openOptions()
    const swatch = await screen.findByLabelText('color Black 色样')
    fireEvent.change(swatch, { target: { value: 'red' } })
    fireEvent.click(within(drawer).getByRole('button', { name: /^保\s*存$/ }))
    const error = await screen.findByText('请输入 #rrggbb 格式的不透明颜色。')
    expect(swatch.getAttribute('aria-invalid')).toBe('true')
    expect(swatch.getAttribute('aria-describedby')).toBe(error.id)
    fireEvent.click(screen.getByRole('button', { name: 'Switch language' }))
    const translatedError = await screen.findByText('Use an opaque color in #rrggbb format.')
    expect((swatch as HTMLInputElement).value).toBe('red')
    expect(swatch.getAttribute('aria-describedby')).toBe(translatedError.id)
    expect(writes).toBe(0)
    editableView.unmount()
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'zh-CN')

    server.resetHandlers()
    const published = {
      ...colorDetail,
      product: { ...colorDetail.product, status: 'published' as const },
    }
    const view = renderModify(published)
    expect(await screen.findByText('Black · #111111')).toBeTruthy()
    expect(screen.queryByLabelText('color Black 色样')).toBeNull()
    view.unmount()
  })

  it('stages a published Product revision with its own name and ordered media', async () => {
    const published: ProductDetail = {
      ...detail,
      product: { ...detail.product, status: 'published' },
      media: [
        ...detail.media,
        {
          alt_text: 'Carry-on side',
          height: 1200,
          id: 'media-002',
          r2_key: 'catalog/products/carry-on-side.webp',
          width: 1200,
        },
      ],
    }
    let staged: Record<string, unknown> | null = null
    server.use(
      http.get('*/admin/catalog/products/product-001/revisions', () =>
        HttpResponse.json({ data: { draft: null, productVersion: 3, published: null } })
      ),
      http.put('*/admin/catalog/products/product-001/revisions/draft', async ({ request }) => {
        staged = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({
          data: {
            baseProductVersion: 3,
            basePublishedRevisionId: null,
            content: staged.content,
            id: 'revision-001',
            status: 'draft',
            version: 1,
          },
        })
      }),
      http.get('*/admin/catalog/products/product-001/revisions/preview', () =>
        HttpResponse.json({
          data: {
            product: {
              description: 'International carry-on',
              id: 'product-001',
              media: [
                { alt: 'Carry-on side', id: 'media-002', src: 'https://media.example.test/side' },
                { alt: 'Black carry-on', id: 'media-001', src: 'https://media.example.test/front' },
              ],
              name: 'Revised carry-on',
              slug: 'carry-on',
            },
            revisionId: 'revision-001',
            sourceProductVersion: 3,
          },
        })
      )
    )
    renderModify(published)
    const editor = await screen.findByRole('region', { name: '已发布商品修订' })
    fireEvent.change(within(editor).getByLabelText('名称'), {
      target: { value: 'Revised carry-on' },
    })
    fireEvent.click(within(editor).getByRole('checkbox', { name: /款式选项尚未核实/ }))
    fireEvent.change(within(editor).getByLabelText('详情标题'), {
      target: { value: 'Verified appearance' },
    })
    fireEvent.click(within(editor).getByRole('button', { name: '添加规格' }))
    fireEvent.change(within(editor).getByLabelText('规格名称'), {
      target: { value: 'Color' },
    })
    fireEvent.change(within(editor).getByLabelText('规格内容'), {
      target: { value: 'Black' },
    })
    fireEvent.click(within(editor).getAllByRole('button', { name: /下\s*移/ })[0]!)
    fireEvent.click(within(editor).getByRole('button', { name: /^保\s*存$/ }))
    await waitFor(() => {
      expect(staged).toEqual({
        expectedDraftVersion: null,
        expectedProductVersion: 3,
        expectedPublishedRevisionId: null,
        content: {
          name: 'Revised carry-on',
          description: 'International carry-on',
          seoDescription: 'Shop a lightweight international carry-on.',
          seoTitle: 'Carry-on suitcase',
          optionDefinitions: [
            { name: 'color', presentation: 'text', values: [{ label: 'Black' }] },
          ],
          variantOptions: [{ id: 'variant-001', optionValues: { color: 'Black' }, title: 'Black' }],
          media: [
            {
              id: 'media-002',
              altText: 'Carry-on side',
              height: 1200,
              r2Key: 'catalog/products/carry-on-side.webp',
              width: 1200,
            },
            {
              id: 'media-001',
              altText: 'Black carry-on',
              height: 1200,
              r2Key: 'catalog/products/carry-on.webp',
              width: 1200,
            },
          ],
          presentation: {
            purchaseStatus: 'unverified',
            detail: { heading: 'Verified appearance', bullets: [] },
            specifications: [{ label: 'Color', value: 'Black' }],
          },
        },
      })
    })
    fireEvent.click(within(editor).getByRole('button', { name: '预览已保存草稿' }))
    expect(await screen.findByRole('dialog', { name: '草稿预览' })).toBeTruthy()
  })

  it.each([false, true])(
    'reports only a started revision build or its failure (fails: %s)',
    async (fails) => {
      const content = {
        name: 'Revised carry-on',
        description: 'New description',
        media: [],
        seoTitle: '',
        seoDescription: '',
        presentation: null,
      }
      let publication: unknown
      server.use(
        http.get('*/admin/catalog/products/product-001', () =>
          HttpResponse.json({
            data: { ...detail, product: { ...detail.product, status: 'published' } },
          })
        ),
        http.get('*/admin/catalog/products/product-001/revisions', () =>
          HttpResponse.json({
            data: {
              draft: { id: 'revision-1', status: 'draft', version: 1, content },
              productVersion: 3,
              published: null,
            },
          })
        ),
        http.post('*/admin/catalog/products/product-001/revisions/publish', async ({ request }) => {
          publication = await request.json()
          return fails
            ? HttpResponse.json(
                {
                  error: {
                    code: 'build_failed',
                    message: 'Publication could not start. Retry publishing.',
                  },
                },
                { status: 503 }
              )
            : HttpResponse.json({
                data: { releaseId: 'release-1', buildCorrelationId: 'build-1', status: 'queued' },
              })
        })
      )
      render(
        <MemoryRouter initialEntries={['/catalog/products/form?mode=modify&id=product-001']}>
          <AuthTestProvider permissions={['catalog.read', 'catalog.write', 'catalog.publish']}>
            <ThemeProvider>
              <App>
                <CatalogFormPage />
              </App>
            </ThemeProvider>
          </AuthTestProvider>
        </MemoryRouter>
      )
      const editor = await screen.findByRole('region', { name: '已发布商品修订' })
      await waitFor(() =>
        expect((within(editor).getByLabelText('名称') as HTMLInputElement).value).toBe(
          'Revised carry-on'
        )
      )
      fireEvent.click(within(editor).getByRole('button', { name: '发布已保存草稿' }))
      await confirmPublication('Publish reviewed revision')
      await waitFor(() =>
        expect(publication).toEqual({
          expectedDraftVersion: 1,
          expectedProductVersion: 3,
          expectedPublishedRevisionId: null,
          revisionId: 'revision-1',
          reason: 'Publish reviewed revision',
        })
      )
      if (fails) {
        expect(await screen.findByRole('alert')).toBeTruthy()
        expect(within(editor).queryByText('修订发布已开始，店铺展示将在部署后更新。')).toBeNull()
      } else {
        expect(
          await within(editor).findByText('修订发布已开始，店铺展示将在部署后更新。')
        ).toBeTruthy()
      }
      expect(within(editor).queryByText('已上线')).toBeNull()
    }
  )

  it('authors ordered Product presentation through the versioned aggregate endpoint', async () => {
    const existingPresentation = {
      purchaseStatus: 'unverified',
      colorMediaIds: { Black: ['media-001'] },
      reviewDisplay: {
        averageRating: 5,
        count: 1,
        entries: [{ author: 'Mira', date: '2026-09-01', rating: 5, text: 'Comfortable' }],
        provenance: 'Imported reviews',
        updatedAt: '2026-09-02T00:00:00.000Z',
      },
    }
    const presentationDetail: ProductDetail = {
      ...detail,
      product: {
        ...detail.product,
        presentation_json: JSON.stringify({
          ...existingPresentation,
          brand: 'Zalando',
          defaultVariantId: 'variant-001',
          detail: {
            body: 'Soft structured finish.',
            bullets: ['Organic cotton', 'Relaxed fit'],
            eyebrow: 'Everyday comfort',
            heading: 'Built for daily wear',
          },
          detailMediaId: 'media-001',
          specifications: [
            { label: 'Material', value: 'Organic cotton' },
            { label: 'Fit', value: 'Relaxed' },
          ],
        }),
      },
    }
    let submitted: unknown
    server.use(
      http.patch('*/admin/catalog/products/product-001/presentation', async ({ request }) => {
        submitted = await request.json()
        return HttpResponse.json({
          data: {
            presentation: (submitted as { presentation: unknown }).presentation,
            version: 4,
          },
        })
      })
    )
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'zh-CN')
    renderModify(presentationDetail, true)
    const drawer = await openPresentation()

    const brand = await screen.findByLabelText('品牌')
    expect((brand as HTMLInputElement).value).toBe('Zalando')
    expect((within(drawer).getByLabelText('详情引导文案') as HTMLTextAreaElement).value).toBe(
      'Everyday comfort'
    )
    expect((within(drawer).getByLabelText('详情正文') as HTMLTextAreaElement).value).toBe(
      'Soft structured finish.'
    )
    const specification = within(drawer).getByLabelText('规格名称 1')
    fireEvent.change(specification, { target: { value: '' } })
    fireEvent.click(within(drawer).getByRole('button', { name: /^保\s*存$/ }))
    expect(submitted).toBeUndefined()
    await waitFor(() => expect(document.activeElement).toBe(specification))
    fireEvent.click(screen.getByRole('button', { name: 'Switch language' }))
    const specificationError = await within(drawer).findByText(
      'Use a unique, non-empty specification label.'
    )
    expect(specification.getAttribute('aria-describedby')).toBe(specificationError.id)
    expect((specification as HTMLInputElement).value).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'Switch language' }))
    fireEvent.change(specification, { target: { value: 'Material' } })
    fireEvent.change(brand, { target: { value: 'Shoppp' } })
    fireEvent.click(screen.getByRole('button', { name: '上移规格 2' }))
    fireEvent.click(within(drawer).getByRole('button', { name: /^保\s*存$/ }))

    await waitFor(() =>
      expect(submitted).toEqual({
        expectedVersion: 3,
        presentation: {
          ...existingPresentation,
          brand: 'Shoppp',
          detail: {
            body: 'Soft structured finish.',
            bullets: ['Organic cotton', 'Relaxed fit'],
            eyebrow: 'Everyday comfort',
            heading: 'Built for daily wear',
          },
          defaultVariantId: 'variant-001',
          detailMediaId: 'media-001',
          specifications: [
            { label: 'Fit', value: 'Relaxed' },
            { label: 'Material', value: 'Organic cotton' },
          ],
        },
      })
    )
  })

  it('blocks child saves during an ordinary update and releases the shared lock after failure', async () => {
    const response = deferredResponse()
    const updates: Record<string, unknown>[] = []
    const optionUpdates: Record<string, unknown>[] = []
    const presentationUpdates: Record<string, unknown>[] = []
    server.use(
      http.put('*/admin/catalog/products/product-001', async ({ request }) => {
        updates.push((await request.json()) as Record<string, unknown>)
        await response.promise
        return HttpResponse.json(
          { error: { code: 'update_failed', message: 'Product update failed. Retry saving.' } },
          { status: 503 }
        )
      }),
      http.patch('*/admin/catalog/products/product-001/option-definitions', async ({ request }) => {
        const payload = (await request.json()) as Record<string, unknown>
        optionUpdates.push(payload)
        return HttpResponse.json({
          data: {
            id: 'product-001',
            optionDefinitions: payload.optionDefinitions,
            status: 'draft',
            version: 4,
          },
        })
      }),
      http.patch('*/admin/catalog/products/product-001/presentation', async ({ request }) => {
        const payload = (await request.json()) as Record<string, unknown>
        presentationUpdates.push(payload)
        return HttpResponse.json({ data: { presentation: payload.presentation, version: 5 } })
      })
    )
    renderModify()

    try {
      fireEvent.change(await screen.findByLabelText('名称'), {
        target: { value: 'Unsaved Carry-on' },
      })
      const save = screen.getByRole('button', { name: /^保\s*存$/ })
      fireEvent.click(save)
      await waitFor(() => expect(updates).toHaveLength(1))
      expect(updates[0]).toMatchObject({
        expectedVersion: 3,
        name: 'Unsaved Carry-on',
        collections: [],
        media: [
          {
            altText: 'Black carry-on',
            height: 1200,
            r2Key: 'catalog/products/carry-on.webp',
            width: 1200,
          },
        ],
        variants: [
          {
            optionValues: {},
            prices: [
              {
                amount: 12900,
                compareAtAmount: 15900,
                currency: 'USD',
                priceListCode: 'GLOBAL-USD',
              },
            ],
            sku: 'CASE-CARRY-BLK',
            title: 'Black',
            weightGrams: 2900,
          },
        ],
      })
      expect(updates[0]).not.toHaveProperty('optionDefinitions')
      const editOptions = screen.getByRole('button', { name: '编辑选项展示' })
      const editPresentation = screen.getByRole('button', { name: '编辑商品展示' })
      expect((editOptions as HTMLButtonElement).disabled).toBe(true)
      expect((editPresentation as HTMLButtonElement).disabled).toBe(true)
      fireEvent.click(editOptions)
      fireEvent.click(editPresentation)
      fireEvent.click(save)
      expect(screen.queryByRole('dialog', { name: '选项展示' })).toBeNull()
      expect(optionUpdates).toHaveLength(0)
      expect(presentationUpdates).toHaveLength(0)

      response.resolve()
      expect(await screen.findByText('Product update failed. Retry saving.')).toBeTruthy()
      expect(updates).toHaveLength(1)
      expect(optionUpdates).toHaveLength(0)
      expect(presentationUpdates).toHaveLength(0)
      expect((screen.getByLabelText('名称') as HTMLInputElement).value).toBe('Unsaved Carry-on')

      const optionsDrawer = await openOptions()
      fireEvent.click(within(optionsDrawer).getByRole('button', { name: /^保\s*存$/ }))
      expect(await screen.findAllByText('选项展示已保存')).toBeTruthy()
      expect(optionUpdates).toEqual([
        {
          expectedVersion: 3,
          optionDefinitions: [
            { name: 'color', presentation: 'text', values: [{ label: 'Black' }] },
          ],
        },
      ])
      await confirmSaveResult()
      const presentationDrawer = await openPresentation()
      fireEvent.change(within(presentationDrawer).getByLabelText('品牌'), {
        target: { value: 'Shoppp' },
      })
      fireEvent.click(within(presentationDrawer).getByRole('button', { name: /^保\s*存$/ }))
      expect(await screen.findAllByText('商品展示设置已保存')).toBeTruthy()
      expect(presentationUpdates).toEqual([
        {
          expectedVersion: 4,
          presentation: { brand: 'Shoppp', specifications: [] },
        },
      ])
      expect(updates).toHaveLength(1)
    } finally {
      response.resolve()
    }
  })

  it('keeps revision stage, preview, and publish exclusive while preserving retry versions', async () => {
    const stageResponse = deferredResponse()
    const previewResponse = deferredResponse()
    const publishResponse = deferredResponse()
    const content: PublishedProductRevisionContent = {
      description: detail.product.description,
      media: [
        {
          altText: 'Black carry-on',
          height: 1200,
          id: 'media-001',
          r2Key: 'catalog/products/carry-on.webp',
          width: 1200,
        },
      ],
      name: 'Reviewed Carry-on',
      optionDefinitions: [{ name: 'color', presentation: 'text', values: [{ label: 'Black' }] }],
      presentation: null,
      seoDescription: detail.product.seo_description,
      seoTitle: detail.product.seo_title,
      variantOptions: [{ id: 'variant-001', optionValues: { color: 'Black' }, title: 'Black' }],
    }
    let revisionState: PublishedProductRevisionState = {
      draft: {
        baseProductVersion: 3,
        basePublishedRevisionId: 'revision-live',
        content,
        id: 'revision-001',
        status: 'draft',
        version: 7,
      },
      productVersion: 3,
      published: {
        baseProductVersion: 3,
        basePublishedRevisionId: null,
        content,
        id: 'revision-live',
        status: 'published',
        version: 2,
      },
    }
    const stages: Record<string, unknown>[] = []
    const previews: string[] = []
    const publications: Record<string, unknown>[] = []
    let mediaUploads = 0
    server.use(
      http.get('*/admin/catalog/products/product-001', () =>
        HttpResponse.json({
          data: { ...detail, product: { ...detail.product, status: 'published' } },
        })
      ),
      http.get('*/admin/catalog/products/product-001/revisions', () =>
        HttpResponse.json({ data: revisionState })
      ),
      http.put('*/admin/catalog/products/product-001/revisions/draft', async ({ request }) => {
        const payload = (await request.json()) as Record<string, unknown>
        stages.push(payload)
        if (stages.length === 1) {
          await stageResponse.promise
          return HttpResponse.json(
            {
              error: {
                code: 'revision_save_failed',
                message: 'Revision save failed. Retry saving.',
              },
            },
            { status: 503 }
          )
        }
        const draft = {
          ...revisionState.draft!,
          content: payload.content as PublishedProductRevisionContent,
          version: 8,
        }
        revisionState = { ...revisionState, draft }
        return HttpResponse.json({ data: draft })
      }),
      http.get('*/admin/catalog/products/product-001/revisions/preview', async ({ request }) => {
        previews.push(new URL(request.url).searchParams.get('revisionId')!)
        await previewResponse.promise
        return HttpResponse.json({
          data: {
            product: {
              description: content.description,
              id: 'product-001',
              media: [],
              name: 'Revised Carry-on',
              slug: 'carry-on',
            },
            revisionId: 'revision-001',
            sourceProductVersion: 3,
          },
        })
      }),
      http.post('*/admin/catalog/products/product-001/revisions/publish', async ({ request }) => {
        publications.push((await request.json()) as Record<string, unknown>)
        await publishResponse.promise
        return HttpResponse.json({
          data: { releaseId: 'release-1', buildCorrelationId: 'build-1', status: 'queued' },
        })
      }),
      http.put('*/admin/media/*', () => {
        mediaUploads += 1
        return HttpResponse.json({ data: { key: 'unexpected-upload', size: 0 } })
      })
    )
    render(
      <MemoryRouter initialEntries={['/catalog/products/form?mode=modify&id=product-001']}>
        <AuthTestProvider permissions={['catalog.read', 'catalog.write', 'catalog.publish']}>
          <ThemeProvider>
            <App>
              <CatalogFormPage />
            </App>
          </ThemeProvider>
        </AuthTestProvider>
      </MemoryRouter>
    )

    try {
      const editor = await screen.findByRole('region', { name: '已发布商品修订' })
      await waitFor(() =>
        expect((within(editor).getByLabelText('名称') as HTMLInputElement).value).toBe(
          'Reviewed Carry-on'
        )
      )
      fireEvent.change(within(editor).getByLabelText('名称'), {
        target: { value: 'Revised Carry-on' },
      })
      await waitFor(() =>
        expect(
          (within(editor).getByRole('button', { name: '发布已保存草稿' }) as HTMLButtonElement)
            .disabled
        ).toBe(true)
      )
      const save = within(editor).getByRole('button', { name: /^保\s*存$/ })
      const inspect = within(editor).getByRole('button', { name: '预览已保存草稿' })
      const publish = within(editor).getByRole('button', { name: '发布已保存草稿' })
      const publishReviews = within(editor).getByRole('button', { name: '发布评价更新' })
      fireEvent.click(save)
      await waitFor(() => expect(stages).toHaveLength(1))
      fireEvent.click(save)
      fireEvent.click(inspect)
      fireEvent.click(publish)
      fireEvent.click(publishReviews)
      expect(previews).toHaveLength(0)
      expect(publications).toHaveLength(0)

      stageResponse.resolve()
      expect(await within(editor).findByRole('alert')).toBeTruthy()
      expect(stages).toHaveLength(1)
      expect(previews).toHaveLength(0)
      expect(publications).toHaveLength(0)
      expect((within(editor).getByLabelText('名称') as HTMLInputElement).value).toBe(
        'Revised Carry-on'
      )
      fireEvent.click(save)
      expect(await screen.findByText('商品修订已保存为草稿，已发布页面没有变化。')).toBeTruthy()
      expect(stages).toEqual(
        Array.from({ length: 2 }, () => ({
          content: { ...content, name: 'Revised Carry-on' },
          expectedDraftVersion: 7,
          expectedProductVersion: 3,
          expectedPublishedRevisionId: 'revision-live',
        }))
      )

      fireEvent.click(inspect)
      await waitFor(() => expect(previews).toEqual(['revision-001']))
      fireEvent.click(inspect)
      fireEvent.click(save)
      fireEvent.click(publish)
      fireEvent.click(publishReviews)
      expect(stages).toHaveLength(2)
      expect(publications).toHaveLength(0)
      previewResponse.resolve()
      const preview = await screen.findByRole('dialog', { name: '草稿预览' })
      fireEvent.click(within(preview).getByRole('button', { name: /close|关\s*闭/i }))
      expect(previews).toEqual(['revision-001'])
      expect(stages).toHaveLength(2)
      expect(publications).toHaveLength(0)

      await waitFor(() => expect(publish.classList.contains('ant-btn-loading')).toBe(false))
      fireEvent.click(publish)
      await confirmPublication('  Publish reviewed revision  ')
      await waitFor(() =>
        expect(publications).toEqual([
          {
            expectedDraftVersion: 8,
            expectedProductVersion: 3,
            expectedPublishedRevisionId: 'revision-live',
            reason: 'Publish reviewed revision',
            revisionId: 'revision-001',
          },
        ])
      )
      fireEvent.click(save)
      fireEvent.click(inspect)
      fireEvent.click(publish)
      fireEvent.click(publishReviews)
      publishResponse.resolve()
      expect(
        await within(editor).findByText('修订发布已开始，店铺展示将在部署后更新。')
      ).toBeTruthy()
      expect(stages).toHaveLength(2)
      expect(previews).toEqual(['revision-001'])
      expect(publications).toHaveLength(1)
      expect(mediaUploads).toBe(0)
    } finally {
      stageResponse.resolve()
      previewResponse.resolve()
      publishResponse.resolve()
    }
  })
})

const ReturnProbe = () => {
  const location = useLocation()
  return (
    <div>
      {location.pathname}
      {location.search}
    </div>
  )
}
it('returns to the catalog list in the same guide journey', async () => {
  render(
    <AuthTestProvider permissions={['catalog.read']}>
      <ThemeProvider>
        <App>
          <MemoryRouter
            initialEntries={[
              '/catalog/products/form?mode=readonly&id=product-001&from=setup-guide',
            ]}
          >
            <Routes>
              <Route path="/catalog/products/form" element={<CatalogFormPage />} />
              <Route path="/catalog/products" element={<ReturnProbe />} />
            </Routes>
          </MemoryRouter>
        </App>
      </ThemeProvider>
    </AuthTestProvider>
  )
  await screen.findByDisplayValue('Carry-on')
  fireEvent.click(screen.getByLabelText('返回'))
  expect(await screen.findByText('/catalog/products?from=setup-guide')).toBeTruthy()
})

it('creates a scheduled product with the entire original taxonomy, option, media and price request', async () => {
  const uuid = '11111111-1111-4111-8111-111111111111'
  rstest.spyOn(crypto, 'randomUUID').mockReturnValue(uuid)
  const requests: unknown[] = []
  const uploads: { path: string; type: string | null }[] = []
  const upload = rstest.spyOn(catalogApi, 'uploadCatalogMedia')
  const image = new File(['picture'], 'Case.webp', { type: 'image/webp' })
  const delegate = axios.getAdapter(originalAdapter)
  // jsdom File transport does not reach MSW; keep the real upload API and observe its Axios boundary.
  apiClient.defaults.adapter = async (config) => {
    if (config.url === `/admin/media/catalog/products/${uuid}-case.webp`) {
      expect(config.method).toBe('put')
      expect(config.data).toBe(image)
      uploads.push({ path: config.url, type: String(config.headers.get('Content-Type')) })
      return {
        data: { data: { key: `catalog/products/${uuid}-case.webp`, size: image.size } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      }
    }
    return delegate(config)
  }
  server.use(
    http.get('*/admin/catalog/categories', () =>
      HttpResponse.json({
        data: [
          { name: 'Travel', slug: 'travel' },
          { name: 'Carry On', slug: 'carry-on' },
        ],
      })
    ),
    http.post('*/admin/catalog/products', async ({ request }) => {
      requests.push(await request.json())
      return HttpResponse.json(
        { data: { id: 'product-001', status: 'scheduled' } },
        { status: 201 }
      )
    })
  )
  render(
    <MemoryRouter initialEntries={['/catalog/products/form?mode=add']}>
      <AuthTestProvider permissions={['catalog.read', 'catalog.write']}>
        <ThemeProvider>
          <ConfigProvider theme={{ token: { motion: false } }}>
            <App>
              <CatalogFormPage />
            </App>
          </ConfigProvider>
        </ThemeProvider>
      </AuthTestProvider>
    </MemoryRouter>
  )
  await screen.findByLabelText('名称')
  for (const [label, value] of [
    ['名称', 'New carry-on'],
    ['描述', 'New product details'],
    ['SKU', 'NEW-CASE'],
    ['变体标题', 'Blue'],
    ['初始颜色选项值', 'Blue'],
    ['替代文本', 'Blue case'],
    ['SEO 标题', 'Case SEO'],
    ['SEO 描述', 'Case summary'],
    ['币种', 'eur'],
  ])
    fireEvent.change(screen.getByLabelText(label!), { target: { value } })
  fireEvent.blur(screen.getByLabelText('名称'))
  expect((screen.getByLabelText('网址后缀') as HTMLInputElement).value).toBe('new-carry-on')
  const tags = screen.getByRole('combobox', { name: '标签' })
  fireEvent.mouseDown(tags)
  fireEvent.click(
    await screen.findByText('Travel', { selector: '.ant-select-item-option-content' })
  )
  fireEvent.click(
    await screen.findByText('Carry On', { selector: '.ant-select-item-option-content' })
  )
  fireEvent.keyDown(tags, { key: 'Escape' })
  window.URL.createObjectURL = () => 'blob:preview-case'
  window.URL.revokeObjectURL = () => {}
  const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement
  fireEvent.change(fileInput, { target: { files: [image] } })
  await waitFor(() =>
    expect(screen.getByAltText('Blue case').getAttribute('src')).toBe('blob:preview-case')
  )
  fireEvent.mouseDown(screen.getByRole('combobox', { name: '发布状态' }))
  fireEvent.click(
    await screen.findByText('已计划', { selector: '.ant-select-item-option-content' })
  )
  fireEvent.change(screen.getByLabelText('发布时间'), { target: { value: '2026-10-16T09:00' } })
  fireEvent.click(screen.getByRole('button', { name: /^保\s*存$/ }))
  await waitFor(() => expect(requests.length).toBe(1))
  await waitFor(() =>
    expect(requests).toEqual([
      {
        categories: [
          { name: 'Travel', slug: 'travel' },
          { name: 'Carry On', slug: 'carry-on' },
        ],
        collections: [],
        description: 'New product details',
        media: [
          {
            altText: 'Blue case',
            height: 1200,
            r2Key: `catalog/products/${uuid}-case.webp`,
            width: 1200,
          },
        ],
        name: 'New carry-on',
        optionDefinitions: [{ name: 'color', presentation: 'text', values: [{ label: 'Blue' }] }],
        seoDescription: 'Case summary',
        seoTitle: 'Case SEO',
        slug: 'new-carry-on',
        publicationStatus: 'scheduled',
        scheduledAt: new Date('2026-10-16T09:00').toISOString(),
        variants: [
          {
            optionValues: { color: 'Blue' },
            dimensionsMm: { height: 0, length: 0, width: 0 },
            prices: [{ amount: 0, currency: 'EUR', priceListCode: 'GLOBAL-USD' }],
            sku: 'NEW-CASE',
            title: 'Blue',
            weightGrams: 0,
          },
        ],
      },
    ])
  )
  expect(uploads).toEqual([
    { path: `/admin/media/catalog/products/${uuid}-case.webp`, type: 'image/webp' },
  ])
  expect(upload).toHaveBeenCalledExactlyOnceWith(`catalog/products/${uuid}-case.webp`, image)
})

it('publishes review-only updates without replacing a staged revision identity', async () => {
  let submitted: unknown
  const published = { ...detail, product: { ...detail.product, status: 'published' as const } }
  server.use(
    http.get('*/admin/catalog/products/product-001', () => HttpResponse.json({ data: published })),
    http.get('*/admin/catalog/products/product-001/revisions', () =>
      HttpResponse.json({
        data: {
          draft: null,
          productVersion: 3,
          published: {
            id: 'revision-live',
            version: 2,
            status: 'published',
            content: {
              name: 'Carry-on',
              description: 'International carry-on',
              media: [],
              presentation: null,
              seoTitle: 'Carry-on suitcase',
              seoDescription: 'Shop a lightweight international carry-on.',
            },
          },
        },
      })
    ),
    http.post('*/admin/catalog/products/product-001/revisions/publish', async ({ request }) => {
      submitted = await request.json()
      return HttpResponse.json({
        data: { releaseId: 'release-review', buildCorrelationId: 'build-review', status: 'queued' },
      })
    })
  )
  render(
    <MemoryRouter initialEntries={['/catalog/products/form?mode=modify&id=product-001']}>
      <AuthTestProvider permissions={['catalog.read', 'catalog.write', 'catalog.publish']}>
        <ThemeProvider>
          <ConfigProvider theme={{ token: { motion: false } }}>
            <App>
              <CatalogFormPage />
            </App>
          </ConfigProvider>
        </ThemeProvider>
      </AuthTestProvider>
    </MemoryRouter>
  )
  const editor = await screen.findByRole('region', { name: '已发布商品修订' })
  await waitFor(() =>
    expect(
      (within(editor).getByRole('button', { name: '发布评价更新' }) as HTMLButtonElement).disabled
    ).toBe(false)
  )
  fireEvent.click(within(editor).getByRole('button', { name: '发布评价更新' }))
  await confirmPublication('  Publish approved reviews  ')
  await waitFor(() =>
    expect(submitted).toEqual({
      expectedDraftVersion: null,
      expectedProductVersion: 3,
      expectedPublishedRevisionId: 'revision-live',
      reason: 'Publish approved reviews',
      revisionId: null,
    })
  )
})

it('selects raw revision media, rejects invalid files without writes, and saves the item in its chosen order', async () => {
  rstest.spyOn(URL, 'createObjectURL').mockReturnValue('blob:product-preview')
  const mediaId = '22222222-2222-4222-8222-222222222222'
  rstest.spyOn(crypto, 'randomUUID').mockReturnValue(mediaId)
  const published = { ...detail, product: { ...detail.product, status: 'published' as const } }
  const staged: Record<string, unknown>[] = []
  const uploads: string[] = []
  const image = new File(['revision-image-bytes'], 'revision.png', { type: 'image/png' })
  const delegate = axios.getAdapter(originalAdapter)
  const key = `catalog/products/product-001/${mediaId}.png`
  apiClient.defaults.adapter = async (config) => {
    if (config.url?.startsWith('/admin/media/')) {
      expect(config.url).toBe(`/admin/media/${key}`)
      expect(config.method).toBe('put')
      expect(config.data).toBe(image)
      expect(config.headers.get('Content-Type')).toBe('image/png')
      uploads.push(config.url)
      return {
        data: { data: { key, size: image.size } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      }
    }
    return delegate(config)
  }
  server.use(
    http.put('*/admin/catalog/products/product-001/revisions/draft', async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>
      staged.push(body)
      return HttpResponse.json({
        data: {
          baseProductVersion: 3,
          basePublishedRevisionId: null,
          content: body.content,
          id: 'revision-001',
          status: 'draft',
          version: 1,
        },
      })
    })
  )
  renderModify(published)
  const editor = await screen.findByRole('region', { name: '已发布商品修订' })
  fireEvent.click(within(editor).getByRole('button', { name: '添加图片' }))
  const group = await within(editor).findByRole('group', { name: '图片 2' })
  const input = group.querySelector('input[type="file"]') as HTMLInputElement
  expect(input).toBeTruthy()
  fireEvent.change(input, {
    target: {
      files: [
        new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'oversized.png', { type: 'image/png' }),
      ],
    },
  })
  await screen.findByText('仅支持不超过 10 MiB 的 JPEG、PNG、WebP 和 GIF 图片。')
  expect(uploads).toEqual([])
  expect(staged).toEqual([])
  expect(within(group).getByText('选择要上传的图片')).toBeTruthy()
  fireEvent.change(group.querySelector('input[type="file"]') as HTMLInputElement, {
    target: { files: [image] },
  })
  expect(await within(group).findByText('revision.png')).toBeTruthy()
  expect(uploads).toEqual([])
  fireEvent.change(within(group).getByLabelText('图片描述'), { target: { value: 'New side view' } })
  fireEvent.change(within(group).getByLabelText('宽度'), { target: { value: '800' } })
  fireEvent.change(within(group).getByLabelText('高度'), { target: { value: '600' } })
  fireEvent.click(within(group).getByRole('button', { name: /上\s*移/ }))
  fireEvent.click(within(editor).getByRole('button', { name: /^保\s*存$/ }))
  await waitFor(() => expect(staged).toHaveLength(1))
  expect(uploads).toEqual([`/admin/media/${key}`])
  expect(staged[0]).toMatchObject({
    expectedDraftVersion: null,
    expectedProductVersion: 3,
    expectedPublishedRevisionId: null,
    content: {
      media: [
        { id: mediaId, altText: 'New side view', height: 600, r2Key: key, width: 800 },
        {
          id: 'media-001',
          altText: 'Black carry-on',
          height: 1200,
          r2Key: 'catalog/products/carry-on.webp',
          width: 1200,
        },
      ],
    },
  })
})

it('retains unsaved published edits after a conflicting stage and reloads only after discard confirmation', async () => {
  const published = { ...detail, product: { ...detail.product, status: 'published' as const } }
  let stages = 0
  let revisionReads = 0
  server.use(
    http.get('*/admin/catalog/products/product-001/revisions', () => {
      revisionReads++
      return HttpResponse.json({ data: { draft: null, published: null, productVersion: 3 } })
    }),
    http.put('*/admin/catalog/products/product-001/revisions/draft', () => {
      stages++
      return HttpResponse.json(
        { error: { code: 'stale_product_revision', message: 'Stale draft.' } },
        { status: 409 }
      )
    })
  )
  renderModify(published)
  const editor = await screen.findByRole('region', { name: '已发布商品修订' })
  fireEvent.change(within(editor).getByLabelText('名称'), { target: { value: 'My unsaved edit' } })
  fireEvent.click(within(editor).getByRole('button', { name: /^保\s*存$/ }))
  const reload = await within(editor).findByRole('button', { name: '重新加载' })
  expect(within(editor).getByDisplayValue('My unsaved edit')).toBeTruthy()
  expect(
    (within(editor).getByRole('button', { name: /^保\s*存$/ }) as HTMLButtonElement).disabled
  ).toBe(true)
  fireEvent.click(reload)
  const cancel = await screen.findByRole('button', { name: '继续编辑' })
  fireEvent.click(cancel)
  expect(stages).toBe(1)
  expect(revisionReads).toBe(1)
  fireEvent.click(reload)
  fireEvent.click(await screen.findByRole('button', { name: '放弃并离开' }))
  await waitFor(() => expect(revisionReads).toBe(2))
  expect(await screen.findByDisplayValue('Carry-on')).toBeTruthy()
  expect(stages).toBe(1)
})

const renderReviewPublisher = () => {
  server.use(
    http.get('*/admin/catalog/products/product-001', () =>
      HttpResponse.json({
        data: { ...detail, product: { ...detail.product, status: 'published' } },
      })
    )
  )
  return render(
    <MemoryRouter initialEntries={['/catalog/products/form?mode=modify&id=product-001']}>
      <AuthTestProvider permissions={['catalog.read', 'catalog.write', 'catalog.publish']}>
        <ThemeProvider>
          <ConfigProvider theme={{ token: { motion: false } }}>
            <App>
              <CatalogFormPage />
            </App>
          </ConfigProvider>
        </ThemeProvider>
      </AuthTestProvider>
    </MemoryRouter>
  )
}

it('retries the same review publication after a lost response and recovers a failed status read without another build', async () => {
  const accepted = new Set<string>()
  const keys: string[] = []
  let reads = 0
  server.use(
    http.get('*/admin/catalog/products/product-001/revisions', () => {
      reads++
      if (reads === 2)
        return HttpResponse.json({ error: { message: 'Read failed.' } }, { status: 503 })
      return HttpResponse.json({ data: { draft: null, published: null, productVersion: 3 } })
    }),
    http.post('*/admin/catalog/products/product-001/revisions/publish', async ({ request }) => {
      const key = request.headers.get('Idempotency-Key')!
      keys.push(key)
      if (!accepted.has(key)) {
        accepted.add(key)
        return HttpResponse.error()
      }
      if (keys.length === 2)
        return HttpResponse.json(
          { error: { code: 'idempotency_in_progress', message: 'Processing' } },
          { status: 409 }
        )
      return HttpResponse.json(
        { data: { buildCorrelationId: 'build', releaseId: 'release', status: 'queued' } },
        { status: 202 }
      )
    })
  )
  renderReviewPublisher()
  fireEvent.click(await screen.findByRole('button', { name: '发布评价更新' }))
  await confirmPublication('更新已审批评价')
  const dialog = await screen.findByRole('dialog')
  expect(await within(dialog).findByRole('alert')).toBeTruthy()
  await confirmPublication('  更新已审批评价  ')
  expect(await within(dialog).findByText('上一次请求仍在处理中，请稍后重试。')).toBeTruthy()
  await confirmPublication('更新已审批评价')
  const reload = await screen.findByRole('button', { name: '重新加载' })
  expect(await screen.findByText('修订发布已开始，店铺展示将在部署后更新。')).toBeTruthy()
  expect(keys[0]).toBeTruthy()
  expect(keys).toEqual([keys[0], keys[0], keys[0]])
  expect(accepted.size).toBe(1)
  fireEvent.click(reload)
  await waitFor(() => expect(reads).toBe(3))
  expect(keys).toHaveLength(3)
})

it('starts a distinct publication intent when the reason changes or the merchant opens a new confirmation', async () => {
  const keys: string[] = []
  server.use(
    http.post('*/admin/catalog/products/product-001/revisions/publish', ({ request }) => {
      keys.push(request.headers.get('Idempotency-Key')!)
      return HttpResponse.json({ error: { message: 'Unavailable' } }, { status: 503 })
    })
  )
  renderReviewPublisher()
  const publish = await screen.findByRole('button', { name: '发布评价更新' })
  fireEvent.click(publish)
  await confirmPublication('First reason')
  let dialog = await screen.findByRole('dialog')
  expect(await within(dialog).findByRole('alert')).toBeTruthy()
  await confirmPublication('Updated reason')
  await waitFor(() => expect(keys).toHaveLength(2))
  expect(await within(dialog).findByRole('alert')).toBeTruthy()
  fireEvent.click(within(dialog).getByRole('button', { name: /取\s*消/ }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  fireEvent.click(publish)
  await confirmPublication('Updated reason')
  dialog = await screen.findByRole('dialog')
  expect(await within(dialog).findByRole('alert')).toBeTruthy()
  expect(keys).toHaveLength(3)
  expect(keys.every((key) => Boolean(key))).toBe(true)
  expect(new Set(keys).size).toBe(3)
})
