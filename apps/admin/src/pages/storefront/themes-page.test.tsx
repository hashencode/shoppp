import type { AdminStorefrontTheme } from '@shoppp/contracts'
import React from 'react'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from '@rstest/core'
import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter } from 'react-router-dom'

import { ThemeProvider } from '../../shared/contexts/theme-context'
import { AuthTestProvider } from '../../test/auth-context-fixture'
import { renderInLocale } from '../../test/render-in-locale'
import { ThemesPage } from './themes-page'

void React

if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

const theme: AdminStorefrontTheme = {
  componentRegistry: { blocks: [], sections: [] },
  configurationSchemaVersion: 1,
  fixtureBindings: [
    {
      id: 'sample-products',
      instanceId: 'featured-products',
      fixtureId: 'sample-catalog',
      kind: 'fixture',
      resource: 'products',
      state: 'populated',
    },
  ],
  id: 'fashion-store',
  platformCompatibility: { maxExclusive: '2.0.0', min: '1.0.0' },
  platformContractVersion: '1.0.0',
  presetDefinitions: [{ id: 'editorial', label: 'Editorial', templates: [] }],
  presets: ['editorial'],
  supportedPageTemplates: ['home'],
  themeVersion: '1.0.0',
}

const server = setupServer(
  http.get('*/admin/storefront-publications', () =>
    HttpResponse.json({
      data: { active: { publication: null, verification: 'none' }, publications: [] },
    })
  ),
  http.get('*/admin/storefront-experiences/themes', () => HttpResponse.json({ data: [theme] })),
  http.get('*/admin/storefront-experiences/drafts', () => HttpResponse.json({ data: [] }))
)

const renderPage = () =>
  renderInLocale(
    <AuthTestProvider permissions={['themes.read', 'themes.write', 'themes.approve']}>
      <ThemeProvider>
        <MemoryRouter initialEntries={['/storefront/themes']}>
          <ThemesPage />
        </MemoryRouter>
      </ThemeProvider>
    </AuthTestProvider>
  )

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

describe('ThemesPage', () => {
  it('keeps the route title and creation action in the normal state', async () => {
    renderPage()

    expect(screen.getByRole('heading', { level: 4, name: 'Store design' })).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(1)
    expect(await screen.findByRole('button', { name: 'New design' })).toBeTruthy()
    expect(await screen.findByText('Current theme')).toBeTruthy()
    expect(screen.queryByText('Platform contract')).toBeNull()
    expect(
      screen.queryByText(
        'Saving or approving a design does not update the storefront. Approved designs await formal release.'
      )
    ).toBeNull()
    expect(
      screen.queryByText(
        'Configure fixture-backed Fashion and Decor experiences. Production keeps its current theme.'
      )
    ).toBeNull()
  })

  it('matches the live design by source and revision and checks the saved revision against its own catalog', async () => {
    const saved = {
      id: 'draft.a',
      name: 'Winter',
      themeId: theme.id,
      version: 3,
      themeVersion: '1.2.0',
      updatedAt: '2026-12-02T10:00:00Z',
      bindings: [],
      validations: [{ draftVersion: 3, status: 'valid', catalogReleaseId: 'saved-catalog' }],
      upgradeTarget: { themeVersion: '1.3.0', configurationSchemaVersion: 4 },
    }
    const old = { ...saved, id: 'draft.old', name: 'Archive', writable: false, upgradeTarget: null }
    let publishedVersion = 3
    let checkedCatalog: string | undefined
    server.use(
      http.get('*/admin/storefront-experiences/drafts', () =>
        HttpResponse.json({ data: [old, saved] })
      ),
      http.get('*/admin/storefront-publications', () =>
        HttpResponse.json({
          data: {
            active: {
              verification: 'verified',
              publication: {
                identity: {
                  themeId: theme.id,
                  experienceVersion: publishedVersion,
                  catalogReleaseId: 'live-catalog',
                },
                receipt: { observedAt: '2026-12-01T10:00:00Z' },
              },
            },
            publications: [],
            activeDraftId: saved.id,
            coverImage: '/media/winter.png',
            storefrontOrigin: 'https://store.example.test',
          },
        })
      ),
      http.get('*/admin/storefront-experiences/drafts/draft.a/operator-run', () =>
        HttpResponse.json({ data: null })
      ),
      http.post(
        '*/admin/storefront-experiences/drafts/draft.a/migrations/dry-run',
        async ({ request }) => {
          checkedCatalog = ((await request.json()) as { catalogReleaseId: string }).catalogReleaseId
          return HttpResponse.json({ data: { conflicts: [{ code: 'setting-removed' }] } })
        }
      )
    )
    const view = renderPage()
    const row = (name: string) =>
      within(screen.getByText(name, { selector: 'li strong' }).closest('li')!)
    await screen.findByRole('img', { name: 'Published homepage image' })
    expect(row('Winter').getByText('Published')).toBeTruthy()
    expect(row('Archive').getByText('Draft')).toBeTruthy()
    expect(row('Archive').getByRole('button', { name: 'View design' })).toBeTruthy()
    expect(row('Archive').queryByRole('button', { name: 'Duplicate' })).toBeNull()
    expect(screen.getByRole('link', { name: 'View store' }).getAttribute('href')).toBe(
      'https://store.example.test'
    )
    view.unmount()
    publishedVersion = 2
    renderPage()
    await screen.findByText('Unpublished changes')
    fireEvent.click(screen.getByRole('button', { name: 'Upgrade available' }))
    await waitFor(() => expect(checkedCatalog).toBe('saved-catalog'))
    const dialog = within(screen.getByRole('dialog', { name: 'Review theme upgrade' }))
    expect(await dialog.findByRole('button', { name: 'View design' })).toBeTruthy()
    expect(dialog.queryByRole('button', { name: 'Create upgraded design' })).toBeNull()
  })

  it('keeps the route title while loading', () => {
    server.use(
      http.get('*/admin/storefront-experiences/themes', async () => {
        await new Promise((resolve) => window.setTimeout(resolve, 100))
        return HttpResponse.json({ data: [theme] })
      })
    )
    renderPage()

    expect(screen.getByRole('heading', { level: 4, name: 'Store design' })).toBeTruthy()
    expect(screen.getByText('Loading storefront themes…')).toBeTruthy()
  })

  it('keeps the route title in error and empty states', async () => {
    server.use(
      http.get('*/admin/storefront-experiences/themes', () =>
        HttpResponse.json(
          { error: { code: 'unavailable', message: 'Unavailable' } },
          { status: 503 }
        )
      )
    )
    const errorView = renderPage()

    expect(await screen.findByText('Storefront themes could not be loaded')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 4, name: 'Store design' })).toBeTruthy()
    errorView.unmount()

    server.use(
      http.get('*/admin/storefront-experiences/themes', () => HttpResponse.json({ data: [] })),
      http.get('*/admin/storefront-experiences/drafts', () => HttpResponse.json({ data: [] }))
    )
    renderPage()

    expect(await screen.findByText('No themes available')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 4, name: 'Store design' })).toBeTruthy()
  })
  it('creates the selected package and preset with the complete draft request after a recoverable failure', async () => {
    let fail = true
    const requests: unknown[] = []
    const keys: (string | null)[] = []
    server.use(
      http.get('*/admin/storefront-experiences/themes', () =>
        HttpResponse.json({
          data: [
            {
              ...theme,
              presetDefinitions: [
                ...theme.presetDefinitions,
                { ...theme.presetDefinitions[0]!, id: 'alias', label: 'Alias' },
              ],
            },
          ],
        })
      ),
      http.post('*/admin/storefront-experiences/drafts', async ({ request }) => {
        requests.push(await request.json())
        keys.push(request.headers.get('Idempotency-Key'))
        return fail
          ? HttpResponse.json(
              { error: { code: 'draft_create_failed', message: 'Retry draft creation.' } },
              { status: 503 }
            )
          : HttpResponse.json({ data: { id: 'draft.created' } }, { status: 201 })
      })
    )
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'New design' }))
    const name = await screen.findByRole('textbox', { name: 'Design name' })
    expect(screen.queryByRole('combobox', { name: 'Starting layout' })).toBeNull()
    fireEvent.change(name, { target: { value: 'Spring design' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create design' }))
    await screen.findByText('Request failed. Please try again later.')
    expect((name as HTMLInputElement).value).toBe('Spring design')
    const expected = {
      draft: {
        name: 'Spring design',
        bindings: [],
        experienceId: 'storefront-fashion-store',
        overrides: [],
        presetId: 'editorial',
        themeId: 'fashion-store',
        themeVersion: '1.0.0',
      },
      reason: '',
    }
    expect(requests).toEqual([expected])
    fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Create design' }))
    await waitFor(() => expect(requests).toEqual([expected, expected]))
    for (const key of keys) expect(key).toMatch(/^theme-draft-create-[0-9a-f-]{36}$/)
  })

  it('keeps draft creation unavailable without theme-write permission and sends no write', async () => {
    let writes = 0
    server.use(
      http.post('*/admin/storefront-experiences/drafts', () => {
        writes += 1
        return HttpResponse.json({ data: { id: 'unexpected' } })
      })
    )
    renderInLocale(
      <AuthTestProvider permissions={['themes.read']}>
        <ThemeProvider>
          <MemoryRouter>
            <ThemesPage />
          </MemoryRouter>
        </ThemeProvider>
      </AuthTestProvider>
    )
    await screen.findByText('No designs yet')
    expect(screen.queryByRole('button', { name: 'New design' })).toBeNull()
    expect(writes).toBe(0)
  })
})
