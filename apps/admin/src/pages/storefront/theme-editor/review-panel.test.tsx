import React, { useState } from 'react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from '@rstest/core'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter } from 'react-router-dom'
import { renderInLocale } from '../../../test/render-in-locale'
import { AuthTestProvider } from '../../../test/auth-context-fixture'
import { editorContext } from '../../../../../storefront/tests/fixtures/editor-context'
import { usePublicationStatus } from './use-publication-status'
import { EditorReviewPanel } from './review-panel'

if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}
void React
const draft = editorContext.draft
const calls: Array<{ path: string; body: unknown }> = []
const preview = {
  snapshot: { id: 'snapshot-saved', sourceDraftVersion: 1 },
  build: { id: 'build-saved', status: 'deployed' },
}
const server = setupServer(
  http.get('*/admin/storefront-experiences/drafts/:id/preview-context', () =>
    HttpResponse.json({ data: preview })
  ),
  http.get('*/admin/storefront-experiences/drafts/:id/publication-context', () =>
    HttpResponse.json({
      data: {
        environment: 'staging',
        approval: null,
        active: { publication: null, verification: 'none', checkedAt: draft.createdAt },
        publications: [],
      },
    })
  ),
  http.post('*/admin/storefront-experiences/drafts/:id/validate', async ({ request }) => {
    calls.push({ path: 'validate', body: await request.json() })
    return HttpResponse.json({ data: { status: 'valid', issues: [] } })
  }),
  http.post('*/admin/storefront-experiences/drafts/:id/preview', async ({ request }) => {
    calls.push({ path: 'preview', body: await request.json() })
    return HttpResponse.json({ data: preview })
  })
)
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  cleanup()
  calls.length = 0
  server.resetHandlers()
})
afterAll(() => server.close())
function Harness({ approver = false }: { approver?: boolean }) {
  const [dirty, setDirty] = useState(false)
  const publication = usePublicationStatus(draft.id, draft.id, true)
  return (
    <MemoryRouter>
      <AuthTestProvider
        permissions={
          approver
            ? ['themes.read', 'themes.preview', 'themes.approve']
            : ['themes.read', 'themes.write', 'themes.preview']
        }
      >
        <button onClick={() => setDirty(true)}>Edit locally</button>
        <EditorReviewPanel
          open
          onClose={() => undefined}
          onWorking={() => undefined}
          publication={publication}
          canWrite={!approver}
          canPreview
          canSave={false}
          save={async () => undefined}
          sourcesLoaded
          sourceReady
          sourceError={null}
          retrySource={() => undefined}
          missingReferenceLabel={() => undefined}
          draft={draft}
          releaseId="release-saved"
          dirty={dirty}
          onSelect={() => undefined}
        />
      </AuthTestProvider>
    </MemoryRouter>
  )
}
describe('saved design review identity', () => {
  it('lets a read-only approver retry a failed saved-preview read without writing the draft', async () => {
    let failed = true
    server.use(
      http.get('*/admin/storefront-experiences/drafts/:id/preview-context', () =>
        failed ? HttpResponse.json({}, { status: 503 }) : HttpResponse.json({ data: preview })
      )
    )
    renderInLocale(<Harness approver />)
    const retry = await screen.findByRole('button', { name: 'Retry' })
    failed = false
    fireEvent.click(retry)
    await screen.findByRole('button', { name: 'Confirm design' })
    expect(calls).toEqual([])
  })
  it('restores the exact deployed preview for an approver without draft-write permission and blocks approval after an edit', async () => {
    renderInLocale(<Harness approver />)
    const reason = await screen.findByRole('textbox', {
      name: 'Publication reason (3–500 characters)',
    })
    fireEvent.change(reason, { target: { value: 'Review the current design' } })
    expect(
      (screen.getByRole('button', { name: 'Confirm design' }) as HTMLButtonElement).disabled
    ).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Edit locally' }))
    expect(screen.queryByRole('button', { name: 'Confirm design' })).toBeNull()
    expect(calls).toEqual([])
  })
  it('does not build or approve a later local edit when validation of the saved version returns late', async () => {
    let complete!: () => void
    const pending = new Promise<void>((resolve) => {
      complete = resolve
    })
    server.use(
      http.get('*/admin/storefront-experiences/drafts/:id/preview-context', () =>
        HttpResponse.json({ data: null })
      ),
      http.post('*/admin/storefront-experiences/drafts/:id/validate', async ({ request }) => {
        calls.push({ path: 'validate', body: await request.json() })
        await pending
        return HttpResponse.json({ data: { status: 'valid', issues: [] } })
      })
    )
    renderInLocale(<Harness />)
    await waitFor(() => expect(calls).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: 'Edit locally' }))
    complete()
    await screen.findByText('Save your changes before publishing.')
    expect(calls).toEqual([
      {
        path: 'validate',
        body: { expectedVersion: 1, reason: '', catalogReleaseId: 'release-saved' },
      },
    ])
  })
})
