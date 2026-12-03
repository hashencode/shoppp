import React from 'react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, rs } from '@rstest/core'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import type { AdminPermission, ThemeOverride } from '@shoppp/contracts'
import { AuthContext } from '../../../infrastructure/auth/auth-context'
import { storeIdentityRefreshChannel } from '../../../services/platform/api'
import { ThemeProvider } from '../../../shared/contexts/theme-context'
import { useI18n } from '../../../shared/contexts/i18n-context'
import { renderInLocale } from '../../../test/render-in-locale'
import {
  editorContext,
  editorRelease,
} from '../../../../../storefront/tests/fixtures/editor-context'
import { VisualThemeEditorPage } from './visual-editor-page'

void React
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}
const unitPackage = structuredClone(editorContext.package)
const unitTemplate = structuredClone(unitPackage.presets[0]!.templates[0]!)
const hero = unitTemplate.sections[0]!
hero.settings = {}
hero.blocks = [hero.blocks[0]!]
hero.blocks[0]!.settings = { title: 'Featured lounge' }
const productList = unitTemplate.sections.find(({ type }) => type === 'fashion-store.products')!
productList.settings = {}
unitTemplate.sections = [hero, productList]
unitTemplate.shell = { capabilities: [], settings: {} }
unitPackage.manifest.shellSettings = []
unitPackage.manifest.componentRegistry.sections = unitPackage.manifest.componentRegistry.sections
  .filter(({ type }) => type === hero.type || type === productList.type)
  .map((definition) => ({
    ...definition,
    settings: definition.settings.filter(({ id }) => id === 'featured-collection'),
  }))
unitPackage.manifest.componentRegistry.blocks = unitPackage.manifest.componentRegistry.blocks
  .filter(({ type }) => type === hero.blocks[0]!.type)
  .map((definition) => ({
    ...definition,
    settings: definition.settings.filter(({ id }) => id === 'title'),
  }))
unitPackage.presets = [{ ...unitPackage.presets[0]!, templates: [unitTemplate] }]
const unitDraft = {
  ...structuredClone(editorContext.draft),
  overrides: [] as ThemeOverride[],
  bindings: editorContext.draft.bindings.filter(({ instanceId }) => instanceId === productList.id),
}
let draft = structuredClone(unitDraft)
let reads = 0
let releaseReads = 0
const starts: unknown[] = []
const currentResource = {
  id: 'col_01J00000000000000000000002',
  kind: 'collection',
  label: 'Current collection',
  path: '/collections/current',
}
const liveSession = {
  id: editorContext.id,
  nonce: editorContext.nonce,
  expiresAt: editorContext.expiresAt,
  store: { resources: [currentResource], menus: [], hasStoreIdentity: false },
}
const writes: Array<Record<string, unknown>> = []
const release = {
  id: editorRelease.releaseId,
  status: 'private-preview',
  environment: 'staging',
  approvedAt: editorRelease.generatedAt,
  products: editorRelease.products,
  collections: editorRelease.collections,
  destinations: [],
}
const server = setupServer(
  http.get('*/admin/storefront-experiences/drafts/:id/operator-run', () =>
    HttpResponse.json({ data: null })
  ),
  http.get('*/admin/storefront-experiences/drafts/:id/editor-definition', () => {
    reads++
    return HttpResponse.json({
      data: { draft, package: unitPackage, upgradeTargets: [] },
    })
  }),
  http.post('*/admin/storefront-experiences/drafts/:id/editor-sessions', async ({ request }) => {
    starts.push(await request.json())
    return HttpResponse.json({ data: liveSession })
  }),
  http.get('*/admin/storefront-experiences/catalog-releases', () => {
    releaseReads++
    return HttpResponse.json({ data: [release] })
  }),
  http.get('*/admin/storefront-experiences/drafts/:id/publication-context', () =>
    HttpResponse.json({
      data: {
        environment: 'staging',
        active: { publication: null, verification: 'none' },
        publications: [],
        approval: null,
      },
    })
  ),
  http.get('*/admin/storefront-experiences/drafts/:id/preview-context', () =>
    HttpResponse.json({ data: null })
  ),
  http.put('*/admin/storefront-experiences/drafts/:id', async ({ request }) => {
    const input = (await request.json()) as Record<string, unknown>
    writes.push(input)
    draft = {
      ...draft,
      bindings: input.bindings as typeof draft.bindings,
      overrides: input.overrides as typeof draft.overrides,
      version: draft.version + 1,
    }
    return HttpResponse.json({ data: draft })
  })
)
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => {
  draft = structuredClone(unitDraft)
  reads = 0
  releaseReads = 0
  starts.length = 0
  writes.length = 0
})
afterEach(() => {
  cleanup()
  server.resetHandlers()
})
afterAll(() => server.close())
const permissions: AdminPermission[] = [
  'themes.read',
  'themes.write',
  'themes.preview',
  'catalog.read',
  'settings.read',
  'navigation.read',
]
const LocaleSwitch = () => {
  const { locale, setLocale } = useI18n()
  return (
    <button onClick={() => setLocale(locale === 'en-US' ? 'zh-CN' : 'en-US')}>
      Switch language
    </button>
  )
}
function renderEditor(allowed = permissions) {
  const router = createMemoryRouter(
    [
      {
        path: '/storefront/editor/:draftId',
        element: (
          <AuthContext.Provider
            value={{
              accountName: 'fixture',
              displayName: 'Fixture',
              isAuthenticated: true,
              isLoading: false,
              login: async () => undefined,
              logout: () => undefined,
              permissions: allowed,
              principalKind: 'human',
              refreshSession: async () => undefined,
              role: 'admin',
              session: null,
              sessionError: null,
              status: 'authenticated',
            }}
          >
            <ThemeProvider>
              <VisualThemeEditorPage />
            </ThemeProvider>
          </AuthContext.Provider>
        ),
      },
      { path: '/storefront/themes', element: <div>Draft library</div> },
    ],
    { initialEntries: ['/storefront/editor/draft-editor'] }
  )
  return renderInLocale(
    <>
      <LocaleSwitch />
      <RouterProvider router={router} />
    </>
  )
}
async function editTitle(value: string) {
  fireEvent.click(
    await screen.findByText('Featured lounge', { selector: '.theme-editor-row-name' })
  )
  const input = await screen.findByRole('textbox', { name: /^Title$/ })
  fireEvent.change(input, { target: { value } })
  return input
}

function messageFromFrame(frame: HTMLIFrameElement, message: Record<string, unknown>) {
  fireEvent(
    window,
    new MessageEvent('message', {
      source: frame.contentWindow,
      origin: window.location.origin,
      data: { protocol: 1, ...message },
    })
  )
}
async function openFrame(frame: HTMLIFrameElement, revision: number) {
  const post = rs.spyOn(frame.contentWindow!, 'postMessage')
  messageFromFrame(frame, { kind: 'ready' })
  const identity = { sessionId: liveSession.id, nonce: liveSession.nonce }
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith(
      { kind: 'initialize', protocol: 1, ...identity },
      window.location.origin
    )
  )
  messageFromFrame(frame, { kind: 'applied', ...identity, revision: 0 })
  expect(post).toHaveBeenCalledWith(
    expect.objectContaining({ kind: 'update', revision }),
    window.location.origin
  )
  messageFromFrame(frame, { kind: 'applied', ...identity, revision })
  await waitFor(() => expect(frame.hidden).toBe(false))
  return post
}

describe('visual theme workspace', () => {
  it('opens current store data without a frozen release, accepts the selected section and saves only explicit content edits', async () => {
    renderEditor()
    const frame = (await screen.findByTitle('Design preview')) as HTMLIFrameElement
    await openFrame(frame, 1)
    expect(starts).toEqual([{}])
    expect(releaseReads).toBe(0)
    messageFromFrame(frame, {
      kind: 'select',
      sessionId: liveSession.id,
      nonce: liveSession.nonce,
      revision: 1,
      instanceId: productList.id,
    })
    const picker = await screen.findByRole('combobox', { name: 'Collection' })
    expect(writes).toEqual([])
    expect(
      (screen.getByRole('button', { name: 'Save design' }) as HTMLButtonElement).disabled
    ).toBe(true)
    fireEvent.mouseDown(picker)
    fireEvent.click(
      await screen.findByText('Current collection', { selector: '.ant-select-item-option-content' })
    )
    expect(
      (screen.getByRole('button', { name: 'Save design' }) as HTMLButtonElement).disabled
    ).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Save design' }))
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(writes[0]?.bindings).toEqual([
      expect.objectContaining({
        kind: 'catalog',
        instanceId: productList.id,
        settingId: 'featured-collection',
        reference: { kind: 'collection', id: currentResource.id },
      }),
    ])
    expect(releaseReads).toBe(0)
  })
  it('retries a failed preview with a new frame and retains pending edits', async () => {
    let fail = true
    server.use(
      http.post(
        '*/admin/storefront-experiences/drafts/:id/editor-sessions',
        async ({ request }) => {
          starts.push(await request.json())
          if (fail) {
            fail = false
            return HttpResponse.json(
              { error: { code: 'idempotency_unavailable', message: 'unavailable' } },
              { status: 503 }
            )
          }
          return HttpResponse.json({ data: liveSession })
        }
      )
    )
    renderEditor()
    const title = await editTitle('Unsaved headline')
    const first = screen.getByTitle('Design preview') as HTMLIFrameElement
    messageFromFrame(first, { kind: 'ready' })
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }))
    const retry = screen.getByTitle('Design preview') as HTMLIFrameElement
    expect(retry).not.toBe(first)
    await openFrame(retry, 2)
    expect(starts).toEqual([{}, {}])
    expect((title as HTMLInputElement).value).toBe('Unsaved headline')
    expect(writes).toHaveLength(0)
    expect(releaseReads).toBe(0)
  })
  it('follows the collections index in the canvas without changing the draft', async () => {
    server.use(
      http.get('*/admin/storefront-experiences/drafts/:id/editor-definition', () =>
        HttpResponse.json({ data: { draft, package: editorContext.package, upgradeTargets: [] } })
      )
    )
    renderEditor()
    const frame = (await screen.findByTitle('Design preview')) as HTMLIFrameElement
    const post = await openFrame(frame, 1)
    fireEvent.click(screen.getByRole('radio', { name: 'Browse store' }))
    messageFromFrame(frame, {
      kind: 'navigate',
      sessionId: liveSession.id,
      nonce: liveSession.nonce,
      revision: 1,
      path: '/collections',
    })
    const collection = editorContext.package.presets[0]!.templates.find(
      ({ pageType }) => pageType === 'collection'
    )!
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'update',
          mode: 'browse',
          path: '/collections',
          templateId: collection.id,
        }),
        window.location.origin
      )
    )
    expect(writes).toHaveLength(0)
  })
  it('shows a session failure even if a pending edit advanced the preview revision', async () => {
    renderEditor()
    const frame = (await screen.findByTitle('Design preview')) as HTMLIFrameElement
    await openFrame(frame, 1)
    const title = await editTitle('Keep edits after expiry')
    messageFromFrame(frame, {
      kind: 'error',
      sessionId: liveSession.id,
      nonce: liveSession.nonce,
      revision: 1,
      message: 'The preview session is no longer available.',
    })
    await screen.findByText('The preview session is no longer available.')
    expect(screen.getByRole('button', { name: 'Retry' })).toBeDefined()
    expect((title as HTMLInputElement).value).toBe('Keep edits after expiry')
    expect(writes).toHaveLength(0)
  })
  it('reloads a saved store identity from another tab while keeping the edited draft', async () => {
    renderEditor([...permissions, 'identity.read', 'identity.write'])
    const original = (await screen.findByTitle('Design preview')) as HTMLIFrameElement
    await openFrame(original, 1)
    fireEvent.focus(window)
    expect(screen.getByTitle('Design preview')).toBe(original)
    await editTitle('Keep my header changes')
    fireEvent.click(screen.getByRole('button', { name: 'Back to section list' }))
    fireEvent.click(screen.getByRole('button', { name: 'Header and footer' }))
    const details = await screen.findByRole('link', { name: 'Open store details' })
    expect(details.getAttribute('href')).toBe('/settings/identity')
    server.use(
      http.post(
        '*/admin/storefront-experiences/drafts/:id/editor-sessions',
        async ({ request }) => {
          starts.push(await request.json())
          return HttpResponse.json({
            data: { ...liveSession, store: { ...liveSession.store, hasStoreIdentity: true } },
          })
        }
      )
    )
    const channel = new BroadcastChannel(storeIdentityRefreshChannel.channelName)
    try {
      channel.postMessage({ type: storeIdentityRefreshChannel.eventType })
      await waitFor(() => expect(screen.getByTitle('Design preview')).not.toBe(original))
      const refreshed = screen.getByTitle('Design preview') as HTMLIFrameElement
      await openFrame(refreshed, 2)
      expect(screen.queryByRole('link', { name: 'Open store details' })).toBeNull()
      fireEvent.focus(window)
      expect(screen.getByTitle('Design preview')).toBe(refreshed)
      fireEvent.click(screen.getByRole('button', { name: 'Back to section list' }))
      fireEvent.click(
        screen.getByText('Keep my header changes', { selector: '.theme-editor-row-name' })
      )
      expect((screen.getByRole('textbox', { name: 'Title' }) as HTMLTextAreaElement).value).toBe(
        'Keep my header changes'
      )
      expect(starts).toEqual([{}, {}])
      expect(writes).toHaveLength(0)
    } finally {
      channel.close()
    }
  })
  it('prepares a frozen catalog only in formal review and retains it when reopening review', async () => {
    let freezes = 0
    server.use(
      http.get('*/admin/storefront-experiences/catalog-releases', () => {
        releaseReads++
        return HttpResponse.json({ data: [] })
      }),
      http.post('*/admin/storefront-experiences/drafts/:id/validate', () =>
        HttpResponse.json({ data: { status: 'valid', issues: [] } })
      ),
      http.post('*/admin/storefront-experiences/drafts/:id/preview', () =>
        HttpResponse.json({
          data: { snapshot: { id: 'snap' }, build: { id: 'ready', status: 'deployed' } },
        })
      ),
      http.post('*/admin/catalog/releases/preview-candidates', () => {
        freezes++
        return HttpResponse.json({
          data: { id: 'new-release', status: 'succeeded', purpose: 'private-preview' },
        })
      }),
      http.get('*/admin/storefront-experiences/catalog-releases/new-release', () =>
        HttpResponse.json({ data: { ...release, id: 'new-release' } })
      )
    )
    renderEditor([
      ...permissions,
      'catalog.publish',
      'identity.read',
      'policies.read',
      'content.read',
    ])
    const publish = await screen.findByRole('button', { name: 'Review and publish' })
    expect(releaseReads).toBe(0)
    fireEvent.click(publish)
    await screen.findByText('Ask a store administrator to publish this design.')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.click(publish)
    await screen.findByText('Ask a store administrator to publish this design.')
    expect(freezes).toBe(1)
    expect(releaseReads).toBe(1)
    expect(writes).toEqual([])
  })
  it('inspects a historical package without granting it editing rights from the operator role', async () => {
    server.use(
      http.get('*/admin/storefront-experiences/drafts/:id/editor-definition', () =>
        HttpResponse.json({
          data: { draft, package: unitPackage, upgradeTargets: [], writable: false },
        })
      )
    )
    renderEditor()
    fireEvent.click(
      await screen.findByText('Featured lounge', { selector: '.theme-editor-row-name' })
    )
    expect(
      ((await screen.findByRole('textbox', { name: /^Title$/ })) as HTMLInputElement).disabled
    ).toBe(true)
    expect(
      (screen.getByRole('button', { name: 'Save design' }) as HTMLButtonElement).disabled
    ).toBe(true)
    expect(writes).toEqual([])
  })
  it('saves the selected Block with one complete document and keeps later input after a delayed save', async () => {
    let complete!: () => void
    const response = new Promise<void>((resolve) => {
      complete = resolve
    })
    server.use(
      http.put('*/admin/storefront-experiences/drafts/:id', async ({ request }) => {
        const input = (await request.json()) as Record<string, unknown>
        writes.push(input)
        await response
        return HttpResponse.json({
          data: { ...draft, version: 2, overrides: input.overrides, bindings: input.bindings },
        })
      })
    )
    renderEditor()
    const title = await editTitle('Saved A')
    fireEvent.click(screen.getByRole('button', { name: 'Save design' }))
    await waitFor(() => expect(writes).toHaveLength(1))
    fireEvent.change(title, { target: { value: 'Later B' } })
    complete()
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Save design' }) as HTMLButtonElement).disabled
      ).toBe(false)
    )
    expect((title as HTMLInputElement).value).toBe('Later B')
    expect(writes[0]).toMatchObject({ expectedVersion: 1, bindings: unitDraft.bindings })
    expect(JSON.stringify(writes[0]!.overrides)).toContain('Saved A')
    expect(JSON.stringify(writes[0]!.overrides)).not.toContain('Later B')
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect((title as HTMLInputElement).value).toBe('Saved A')
    expect(
      (screen.getByRole('button', { name: 'Save design' }) as HTMLButtonElement).disabled
    ).toBe(true)
  })
  it('uses one topbar button to return from an unnamed slide to its list', async () => {
    renderEditor()
    const title = await editTitle('Summer collection')
    expect(
      screen
        .getByRole('banner')
        .contains(screen.getByRole('button', { name: 'Back to section list' }))
    ).toBe(true)
    expect(screen.queryByRole('button', { name: 'Storefront design' })).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'Summer collection' })).toBeTruthy()
    fireEvent.change(title, { target: { value: '' } })
    expect(screen.getByRole('heading', { level: 2, name: 'Slide 1' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back to section list' }))
    expect(screen.getByText('Slide 1', { selector: '.theme-editor-row-name' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Storefront design' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Back to section list' })).toBeNull()
  })
  it('undoes and redoes document edits and saves with keyboard shortcuts', async () => {
    renderEditor()
    const title = await editTitle('Keyboard edit')
    const save = screen.getByRole('button', { name: 'Save design' })
    fireEvent.keyDown(save, { key: 'z', ctrlKey: true })
    expect((title as HTMLInputElement).value).toBe('Featured lounge')
    fireEvent.keyDown(save, { key: 'y', ctrlKey: true })
    expect((title as HTMLInputElement).value).toBe('Keyboard edit')
    fireEvent.keyDown(title, { key: 's', ctrlKey: true })
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(JSON.stringify(writes[0]?.overrides)).toContain('Keyboard edit')
  })
  it('resets only the brand color and keeps the old draft font, colors and layout', async () => {
    const legacy = {
      font: 'outfit' as const,
      background: '#ededed',
      text: '#333333',
      spacing: 24,
      buttonRadius: 8,
    }
    draft.overrides = [
      {
        templateId: unitTemplate.id,
        schemaVersion: draft.configurationSchemaVersion,
        presetId: draft.presetId,
        operations: [{ kind: 'set-theme-styles', styles: { ...legacy, accent: '#123456' } }],
      },
    ]
    renderEditor()
    fireEvent.click(await screen.findByRole('tab', { name: 'Theme styles' }))
    expect(screen.queryByRole('spinbutton')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reset Brand color' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save design' }))
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(draft.overrides[0]?.operations).toEqual([{ kind: 'set-theme-styles', styles: legacy }])
  })
  it('keeps local edits after a version conflict and does not retry the stale save', async () => {
    server.use(
      http.put('*/admin/storefront-experiences/drafts/:id', async ({ request }) => {
        writes.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json(
          {
            error: {
              code: 'storefront_experience_draft_conflict',
              message: 'The saved draft changed.',
            },
          },
          { status: 409 }
        )
      })
    )
    renderEditor()
    const title = await editTitle('Keep this draft')
    fireEvent.click(screen.getByRole('button', { name: 'Save design' }))
    await screen.findByRole('button', { name: 'Recover as a new draft' })
    expect((title as HTMLInputElement).value).toBe('Keep this draft')
    expect(
      (screen.getByRole('button', { name: 'Save design' }) as HTMLButtonElement).disabled
    ).toBe(true)
    expect(writes).toHaveLength(1)
  })
  it('retains edits and selected fields across a language change without reloading', async () => {
    renderEditor()
    const title = await editTitle('Language-safe input')
    fireEvent.click(screen.getByRole('button', { name: 'Switch language' }))
    expect((title as HTMLInputElement).value).toBe('Language-safe input')
    expect(reads).toBe(1)
    expect(writes).toHaveLength(0)
  })
  it('keeps read-only inspection available and blocks editing and saving', async () => {
    renderEditor(['themes.read'])
    const row = await screen.findByText('Featured lounge', { selector: '.theme-editor-row-name' })
    expect(screen.queryByRole('button', { name: /^Actions for / })).toBeNull()
    expect(document.querySelector('.theme-editor-drag-handle')).toBeNull()
    fireEvent.click(row)
    expect(
      ((await screen.findByRole('textbox', { name: /^Title$/ })) as HTMLInputElement).disabled
    ).toBe(true)
    expect(
      (screen.getByRole('button', { name: 'Save design' }) as HTMLButtonElement).disabled
    ).toBe(true)
    expect(writes).toHaveLength(0)
  })
})
