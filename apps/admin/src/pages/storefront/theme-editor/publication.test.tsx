import React, { useState } from 'react'
import type { AdminPermission } from '@shoppp/contracts'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from '@rstest/core'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { AuthTestProvider } from '../../../test/auth-context-fixture'
import { renderInLocale } from '../../../test/render-in-locale'
import {
  draft,
  identity,
  publication,
  publicationContext,
  published,
  SavedDesignReview,
} from '../../../test/storefront-publication-fixture'
import { usePublicationStatus } from './use-publication-status'
import { VersionHistory } from './version-history'

void React
window.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver

let current = publicationContext()
let writes: Request[] = []
const server = setupServer(
  http.get('*/admin/storefront-experiences/drafts/:id/publication-context', () =>
    HttpResponse.json({ data: current })
  ),
  http.get('*/admin/storefront-experiences/drafts/:id/preview-context', () =>
    HttpResponse.json({ data: null })
  ),
  http.post('*/admin/storefront-publications', ({ request }) => {
    writes.push(request.clone())
    const queued = publication()
    current = { ...current, publications: [queued] }
    return HttpResponse.json({ data: queued }, { status: 202 })
  })
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterAll(() => server.close())
afterEach(() => {
  cleanup()
  server.resetHandlers()
  current = publicationContext()
  writes = []
})

const renderReview = (
  props: React.ComponentProps<typeof SavedDesignReview> = {},
  permissions: readonly AdminPermission[] = ['themes.read', 'themes.publish']
) =>
  renderInLocale(
    <AuthTestProvider permissions={permissions}>
      <SavedDesignReview {...props} />
    </AuthTestProvider>
  )
const confirm = async () => {
  fireEvent.change(await screen.findByLabelText('Publication reason (3–500 characters)'), {
    target: { value: 'Publish reviewed design' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Confirm publication' }))
}

describe('publishing the saved design', () => {
  it('submits the exact approved snapshot for a publisher without editing or preview access', async () => {
    renderReview()
    await confirm()
    await screen.findByText('The storefront is being published. You can close this window.')
    expect(screen.queryByText('This design is online')).toBeNull()
    expect(writes).toHaveLength(1)
    expect(await writes[0]!.json()).toEqual({
      draftId: draft.id,
      expectedVersion: draft.version,
      identity,
      expectedActivePublicationId: null,
      reason: 'Publish reviewed design',
    })
    expect(writes[0]!.headers.get('Idempotency-Key')).toMatch(/^storefront-publish-/)
  })

  it.each(['unavailable', 'mismatch'] as const)(
    'withholds a past success when the current receipt is %s and shows it after a verified refresh',
    async (verification) => {
      const active = published()
      current.active = { publication: active, verification, checkedAt: draft.createdAt }
      current.publications = [active]
      renderReview()
      await screen.findByText('Online version could not be verified.')
      expect(screen.queryByText('This design is online')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Confirm publication' })).toBeNull()
      current.active = { ...current.active, verification: 'verified' }
      fireEvent.click(screen.getByRole('button', { name: 'Refresh status' }))
      await screen.findByText('This design is online')
      expect(writes).toHaveLength(0)
    }
  )

  it('requires a publish grant independent of the approval grant or administrative role', async () => {
    renderReview({}, ['themes.read', 'themes.approve'])
    await screen.findByText('Approved, awaiting formal release')
    expect(screen.queryByRole('button', { name: 'Confirm publication' })).toBeNull()
    expect(writes).toHaveLength(0)
  })

  it.each(['source', 'version', 'approval', 'dirty'] as const)(
    'blocks a confirmation when the selected %s no longer matches the saved approval',
    async (kind) => {
      if (kind === 'version') current.approval!.sourceDraftVersion++
      if (kind === 'approval') current.approval = null
      renderReview({
        dirty: kind === 'dirty',
        previewCatalog: kind === 'source' ? 'other-catalog' : undefined,
      })
      await screen.findByText(
        kind === 'dirty'
          ? 'Save your changes before publishing.'
          : 'Ask someone with design editing access to prepare a preview.'
      )
      expect(screen.queryByRole('button', { name: 'Confirm publication' })).toBeNull()
      expect(writes).toHaveLength(0)
    }
  )

  it('rechecks the approved snapshot when the operator confirms', async () => {
    renderReview()
    await screen.findByLabelText('Publication reason (3–500 characters)')
    current.approval = {
      ...current.approval!,
      id: 'snapshot-new',
      identity: { ...identity, experienceSnapshotId: 'snapshot-new' },
    }
    await confirm()
    await screen.findByText(
      'The approved design changed. Reload the draft and approve the current version.'
    )
    expect(writes).toHaveLength(0)
  })

  it('keeps conflicting requests blocked while an earlier publication is unresolved', async () => {
    current.publications = [publication({ status: 'unresolved' })]
    renderReview()
    await screen.findByText(
      'Ask an administrator to verify or restore the storefront, then refresh. New publications are paused.'
    )
    expect(screen.queryByRole('button', { name: 'Confirm publication' })).toBeNull()
    expect(writes).toHaveLength(0)
  })

  it('explains an unavailable delivery configuration and translates a rejected retry', async () => {
    current.publications = [
      publication({ status: 'failed', failureCode: 'build_hook_not_configured' }),
    ]
    server.use(
      http.post('*/admin/storefront-publications', ({ request }) => {
        writes.push(request.clone())
        return HttpResponse.json(
          {
            error: {
              code: 'storefront_publication_contact_stale',
              message: 'PRIVATE SERVER SENTENCE',
            },
          },
          { status: 409 }
        )
      })
    )
    renderReview()
    await screen.findByText('Ask an administrator to configure storefront delivery, then retry.')
    fireEvent.change(screen.getByLabelText('Publication reason (3–500 characters)'), {
      target: { value: 'Delivery restored' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Retry publication' }))
    await screen.findByText(
      'Store contact details changed. Prepare a new preview and approve it before publishing.'
    )
    expect(screen.queryByText('PRIVATE SERVER SENTENCE')).toBeNull()
    expect(writes).toHaveLength(1)
  })

  it('ignores a context read that finishes after the operator lost access', async () => {
    let respond!: (value: Response) => void
    server.use(
      http.get(
        '*/admin/storefront-experiences/drafts/:id/publication-context',
        () =>
          new Promise<Response>((resolve) => {
            respond = resolve
          })
      )
    )
    const Harness = () => {
      const [allowed, setAllowed] = useState(true)
      return (
        <>
          <button onClick={() => setAllowed(false)}>Revoke access</button>
          <AuthTestProvider permissions={allowed ? ['themes.read', 'themes.publish'] : []}>
            <SavedDesignReview enabled={allowed} />
          </AuthTestProvider>
        </>
      )
    }
    renderInLocale(<Harness />)
    await waitFor(() => expect(respond).toBeDefined())
    fireEvent.click(screen.getByRole('button', { name: 'Revoke access' }))
    await act(async () => {
      respond(HttpResponse.json({ data: current }))
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(screen.queryByRole('button', { name: 'Confirm publication' })).toBeNull()
    expect(screen.queryByText('Approved, awaiting formal release')).toBeNull()
    expect(writes).toHaveLength(0)
  })
})

function History() {
  const status = usePublicationStatus(draft.id, draft.id, true)
  return (
    <VersionHistory
      open
      onClose={() => {}}
      canRestore
      status={status}
      onSubmitted={(item) => status.track(item.id)}
    />
  )
}
describe('restoring previous storefront versions', () => {
  it.each([false, true])(
    'uses the original rollback target and the currently verified pointer, after pointer change: %s',
    async (pointerChanges) => {
      const old = published({
        id: 'publication-old',
        identity: { ...identity, experienceSnapshotId: 'snapshot-old' },
      })
      const live = published({ id: 'publication-live' })
      current.active = { publication: live, verification: 'verified', checkedAt: draft.createdAt }
      current.publications = [
        publication({
          id: 'restore-failed',
          operation: 'rollback',
          status: 'failed',
          rollbackOf: old.id,
          reason: 'Restore prior design',
        }),
        live,
        old,
      ]
      server.use(
        http.post('*/admin/storefront-publications/rollback', ({ request }) => {
          writes.push(request.clone())
          const queued = publication({
            operation: 'rollback',
            rollbackOf: old.id,
            expectedActivePublicationId: live.id,
          })
          current.publications = [queued, live, old]
          return HttpResponse.json({ data: queued }, { status: 202 })
        })
      )
      renderInLocale(<History />)
      fireEvent.click(await screen.findByRole('button', { name: 'Retry rollback' }))
      const reason = await screen.findByLabelText('Reason')
      const dialog = within(reason.closest<HTMLElement>('[role="dialog"]')!)
      expect((dialog.getByLabelText('Reason') as HTMLTextAreaElement).value).toBe(
        'Restore prior design'
      )
      if (pointerChanges) {
        current.active = { ...current.active, publication: published({ id: 'different-live' }) }
        fireEvent.click(screen.getByRole('button', { name: 'Refresh status', hidden: true }))
        await dialog.findByText(
          'The online version changed. Refresh and review it before continuing.'
        )
        expect(
          (dialog.getByRole('button', { name: 'Confirm rollback' }) as HTMLButtonElement).disabled
        ).toBe(true)
        expect(writes).toHaveLength(0)
      } else {
        fireEvent.click(dialog.getByRole('button', { name: 'Confirm rollback' }))
        await screen.findByText('Publication queued')
        expect(writes).toHaveLength(1)
        expect(await writes[0]!.json()).toEqual({
          targetPublicationId: old.id,
          expectedActivePublicationId: live.id,
          reason: 'Restore prior design',
        })
        expect(writes[0]!.headers.get('Idempotency-Key')).toMatch(/^storefront-rollback-/)
      }
    }
  )
})
