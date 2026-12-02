import React from 'react'
import dayjs from 'dayjs'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, describe, expect, it } from '@rstest/core'

import { AuthTestProvider } from '../../test/auth-context-fixture'
import { renderInLocale } from '../../test/render-in-locale'
import { PolicyFormPage } from './policy-form-page'
import { PoliciesPage } from './policies-page'

void React

if (!window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver
}

const policy = {
  createdAt: '2026-09-23T00:00:00.000Z',
  effectiveDate: '2026-10-01',
  id: 'policy.returns',
  kind: 'returns',
  sections: [{ id: 'section.summary', kind: 'paragraph', text: 'Returns in 30 days.' }],
  slug: 'returns',
  status: 'draft',
  title: 'Returns policy',
  updatedAt: '2026-09-23T00:00:00.000Z',
  version: 1,
}

const reviewData = (current: typeof policy) => ({
  data: {
    current,
    previous: null,
    previousRenderedText: null,
    digest: 'a'.repeat(64),
    renderedText: current.sections.map((s) => s.text).join('\n'),
  },
})
const PolicyRoutes = () => (
  <Routes>
    <Route path="/settings/policies/form" element={<PolicyFormPage />} />
    <Route path="/settings/policies" element={<PoliciesPage />} />
  </Routes>
)

const CurrentQuery = () => <output data-testid="policy-query">{useLocation().search}</output>

const viewPolicy = (mode: string) => (
  <MemoryRouter
    initialEntries={[
      `/settings/policies/form?mode=${mode}&id=policy.returns${mode === 'readonly' ? '&version=1' : ''}`,
    ]}
  >
    <PolicyRoutes />
  </MemoryRouter>
)

describe('PoliciesPage', () => {
  it('retains the cursor on an incremental read failure and opens the selected version with guide provenance', async () => {
    const cursors: (string | null)[] = []
    let approved = false
    const after = { ...policy, id: 'policy.shipping', title: 'Shipping rules', version: 3 }
    server.use(
      http.get('*/admin/settings/policies', ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor')
        cursors.push(cursor)
        if (cursors.length === 2) return HttpResponse.json({}, { status: 503 })
        return HttpResponse.json(
          cursor
            ? { data: [{ ...after, status: approved ? 'approved' : 'draft' }] }
            : { data: [policy], meta: { nextCursor: 'returns:policy.returns' } }
        )
      })
    )
    renderInLocale(
      <AuthTestProvider permissions={['policies.read', 'policies.approve']}>
        <MemoryRouter initialEntries={['/settings/policies?from=setup-guide']}>
          <PoliciesPage />
          <CurrentQuery />
        </MemoryRouter>
      </AuthTestProvider>
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Load more policies' }))
    await screen.findByText('Only partial data is available')
    expect(screen.getByText('Returns policy')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    await screen.findByText('Shipping rules')
    expect(cursors).toEqual([null, 'returns:policy.returns', 'returns:policy.returns'])
    server.use(
      http.get('*/admin/settings/policies/policy.shipping/review', ({ request }) => {
        expect(new URL(request.url).searchParams.get('version')).toBe('3')
        return HttpResponse.json(reviewData({ ...after, status: approved ? 'approved' : 'draft' }))
      })
    )
    const table = screen.getByRole('table')
    fireEvent.click(
      within(screen.getByText('Shipping rules').closest('tr')!).getByRole('button', {
        name: 'Review policy',
      })
    )
    await screen.findByText('Policy content')
    expect(screen.getByTestId('policy-query').textContent).toBe(
      '?from=setup-guide&review=policy.shipping&version=3'
    )
    const drawer = document.querySelector('.ant-drawer') as HTMLElement
    expect(drawer.querySelector('.ant-drawer-content-wrapper')?.getAttribute('style')).toContain(
      '720px'
    )
    server.use(
      http.post('*/admin/settings/policies/policy.shipping/approve', async ({ request }) => {
        expect(await request.json()).toEqual({
          confirm: true,
          expectedVersion: 3,
          reason: 'Reviewed content',
        })
        approved = true
        return HttpResponse.json({ data: { ...after, status: 'approved' } })
      })
    )
    fireEvent.click(within(drawer).getByRole('button', { name: 'Approve exact version' }))
    fireEvent.change(await screen.findByRole('textbox', { name: 'Transition reason' }), {
      target: { value: 'Reviewed content' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(within(table).getByText('approved')).toBeTruthy())
    expect(cursors).toEqual([
      null,
      'returns:policy.returns',
      'returns:policy.returns',
      null,
      'returns:policy.returns',
    ])
    fireEvent.click(
      within(drawer.querySelector<HTMLElement>('.ant-drawer-footer')!).getByRole('button', {
        name: 'Close',
      })
    )
    await waitFor(() => expect(document.querySelector('.ant-drawer')).toBeNull())
    expect(screen.getByRole('table')).toBe(table)
    expect(cursors).toHaveLength(5)
    expect(screen.getByTestId('policy-query').textContent).toBe('?from=setup-guide')
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'New policy' })).toBeNull()
  })

  it('retries the pinned review inside the drawer and closes an old direct link back to its source list', async () => {
    const versions: (string | null)[] = []
    const previous = { ...policy, status: 'published', version: 1 }
    const current = { ...policy, version: 3 }
    server.use(
      http.get('*/admin/settings/policies/policy.returns/review', ({ request }) => {
        versions.push(new URL(request.url).searchParams.get('version'))
        if (versions.length === 1) return HttpResponse.json({}, { status: 503 })
        return HttpResponse.json({
          data: {
            ...reviewData(current).data,
            previous,
            previousRenderedText: 'Earlier published content',
          },
        })
      })
    )
    renderInLocale(
      <AuthTestProvider permissions={['policies.read']}>
        <MemoryRouter
          initialEntries={[
            '/settings/policies/form?mode=readonly&resourceKey=policy.returns&version=3&from=setup-guide',
          ]}
        >
          <PolicyRoutes />
          <CurrentQuery />
        </MemoryRouter>
      </AuthTestProvider>
    )
    await screen.findByText('Form details could not be loaded')
    const drawer = document.querySelector<HTMLElement>('.ant-drawer')!
    fireEvent.click(within(drawer).getByRole('button', { name: 'Retry' }))
    await screen.findByText('Earlier published content')
    expect(versions).toEqual(['3', '3'])
    expect(within(drawer).getByText('Returns in 30 days.')).toBeTruthy()
    expect(within(drawer).queryByRole('button', { name: 'Approve exact version' })).toBeNull()
    fireEvent.click(drawer.querySelector('.ant-drawer-close')!)
    await waitFor(() => expect(document.querySelector('.ant-drawer')).toBeNull())
    expect(screen.getByTestId('policy-query').textContent).toBe('?from=setup-guide')
  })

  it('keeps a failed approval reason and locks pending confirmation', async () => {
    let attempts = 0
    let release!: () => void
    const pending = new Promise<void>((resolve) => {
      release = resolve
    })
    server.use(
      http.get('*/admin/settings/policies', () => HttpResponse.json({ data: [policy] })),
      http.get('*/admin/settings/policies/policy.returns/review', () =>
        HttpResponse.json({
          data: {
            current: policy,
            digest: 'a'.repeat(64),
            previous: null,
            previousRenderedText: null,
            renderedText: 'Returns in 30 days.',
          },
        })
      ),
      http.post('*/admin/settings/policies/policy.returns/approve', async () => {
        attempts += 1
        await pending
        return HttpResponse.json(
          { error: { code: 'temporarily_unavailable', message: 'Retry policy approval.' } },
          { status: 503 }
        )
      })
    )
    renderInLocale(
      <AuthTestProvider permissions={['policies.read', 'policies.approve']}>
        {viewPolicy('readonly')}
      </AuthTestProvider>
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Approve exact version' }))
    const reason = await screen.findByRole('textbox', { name: 'Transition reason' })
    fireEvent.change(reason, { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(reason.getAttribute('aria-invalid')).toBe('true'))
    expect(attempts).toBe(0)
    fireEvent.change(reason, { target: { value: 'Legal approved exact version' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(attempts).toBe(1))
    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(
      true
    )
    expect((reason as HTMLTextAreaElement).disabled).toBe(true)
    await act(async () => {
      release()
      await pending
    })
    expect(await screen.findByText('Request failed. Please try again later.')).toBeTruthy()
    expect((reason as HTMLTextAreaElement).value).toBe('Legal approved exact version')
    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(
      false
    )
  })

  it('ignores a late review of the previously selected policy', async () => {
    const second = { ...policy, id: 'policy.privacy', title: 'Privacy policy', version: 2 }
    let release!: () => void
    let started = false
    const pending = new Promise<void>((resolve) => {
      release = resolve
    })
    const review = (current: typeof policy) => ({
      data: {
        current,
        digest: 'a'.repeat(64),
        previous: null,
        previousRenderedText: null,
        renderedText: current.title,
      },
    })
    server.use(
      http.get('*/admin/settings/policies', () => HttpResponse.json({ data: [policy, second] })),
      http.get('*/admin/settings/policies/policy.returns/review', async () => {
        started = true
        await pending
        return HttpResponse.json(review(policy))
      }),
      http.get('*/admin/settings/policies/policy.privacy/review', () =>
        HttpResponse.json(review(second))
      )
    )
    renderInLocale(
      <AuthTestProvider permissions={['policies.read', 'policies.approve']}>
        <MemoryRouter
          initialEntries={['/settings/policies/form?mode=readonly&id=policy.returns&version=1']}
        >
          <Link to="/settings/policies/form?mode=readonly&id=policy.privacy&version=2">
            Open next policy
          </Link>
          <PolicyRoutes />
        </MemoryRouter>
      </AuthTestProvider>
    )
    await waitFor(() => expect(started).toBe(true))
    fireEvent.click(screen.getByRole('link', { name: 'Open next policy' }))
    await screen.findByText('Policy content')
    await waitFor(() =>
      expect(
        within(document.querySelector<HTMLElement>('.ant-drawer-body')!).getByText('2')
      ).toBeTruthy()
    )
    await act(async () => {
      release()
      await pending
    })
    await waitFor(() =>
      expect(
        within(document.querySelector<HTMLElement>('.ant-drawer-body')!).queryByText('1')
      ).toBeNull()
    )
    expect(document.querySelector('.ant-drawer-title')?.textContent).toBe('Privacy policy')
  })

  it('resets edits and validation to the last loaded policy without writing', async () => {
    let writes = 0
    server.use(
      http.get('*/admin/settings/policies/policy.returns/review', () =>
        HttpResponse.json(reviewData(policy))
      ),
      http.put('*/admin/settings/policies/policy.returns', () => {
        writes += 1
        return HttpResponse.json({ data: policy })
      })
    )
    renderInLocale(
      <AuthTestProvider permissions={['policies.read', 'policies.write']}>
        {viewPolicy('modify')}
      </AuthTestProvider>
    )
    await screen.findByDisplayValue('Returns policy')
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(screen.getByLabelText('Title').getAttribute('aria-invalid')).toBe('true')
    )
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    await waitFor(() =>
      expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Returns policy')
    )
    expect(screen.queryByLabelText('Notes (optional)')).toBeNull()
    expect(screen.getByLabelText('Title').getAttribute('aria-invalid')).not.toBe('true')
    expect(screen.getByDisplayValue('Returns in 30 days.')).toBeTruthy()
    expect(writes).toBe(0)
  })
  it('keeps historical deployment inclusion in version details without claiming current storefront state', async () => {
    let writes = 0
    server.use(
      http.get('*/admin/settings/policies/policy.returns/review', () =>
        HttpResponse.json({
          data: {
            ...reviewData(policy).data,
            current: { ...policy, status: 'published', inclusion: { candidate: true, live: true } },
          },
        })
      )
    )
    renderInLocale(
      <AuthTestProvider permissions={['policies.read']}>{viewPolicy('readonly')}</AuthTestProvider>
    )
    server.use(
      http.put('*/admin/settings/policies/policy.returns', () => {
        writes += 1
        return HttpResponse.json({ data: policy })
      })
    )
    const title = await screen.findByText('Policy content')
    await act(async () => {
      fireEvent.submit(title.closest('form')!)
    })
    expect(writes).toBe(0)
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(screen.queryByText(/Deployed to storefront/)).toBeNull()
    const history = screen.getByText('Deployment history includes this version.')
    expect(history.closest('details')?.open).toBe(false)
    expect(
      screen.getByText('This version was included in a private preview.').closest('details')
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull()
  })
  it('keeps the reviewed link destination available even when rendered text omits it', async () => {
    const link = {
      id: 'section.help',
      kind: 'link',
      link: {
        label: 'Return form',
        target: { kind: 'external', url: 'https://example.test/returns' },
      },
    }
    server.use(
      http.get('*/admin/settings/policies/policy.returns/review', () =>
        HttpResponse.json({
          data: {
            ...reviewData(policy).data,
            current: { ...policy, sections: [link] },
            renderedText: '',
          },
        })
      )
    )
    renderInLocale(
      <AuthTestProvider permissions={['policies.read']}>{viewPolicy('readonly')}</AuthTestProvider>
    )
    const destination = await screen.findByDisplayValue('https://example.test/returns')
    expect(destination.closest('details')).toBeNull()
    expect((destination as HTMLInputElement).disabled).toBe(true)
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
  })

  it('associates an empty section submit error with the labelled content group', async () => {
    let submitted = false
    server.use(
      http.get('*/admin/settings/policies/policy.returns/review', () =>
        HttpResponse.json(reviewData({ ...policy, sections: [] }))
      ),
      http.put('*/admin/settings/policies/policy.returns', () => {
        submitted = true
        return HttpResponse.json({ data: policy })
      })
    )
    renderInLocale(
      <AuthTestProvider permissions={['policies.read', 'policies.write']}>
        {viewPolicy('modify')}
      </AuthTestProvider>
    )
    await screen.findByDisplayValue('Returns policy')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    const error = await screen.findByText(/(?:sections|Structured content).*required/i)
    const group = screen.getByRole('group', { name: 'Structured content' })
    expect(group.id).toBeTruthy()
    expect(group.getAttribute('aria-invalid')).toBe('true')
    expect(group.getAttribute('aria-required')).toBe('true')
    const descriptions = group.getAttribute('aria-describedby')?.split(' ') ?? []
    expect(descriptions.some((id) => document.getElementById(id)?.contains(error))).toBe(true)
    expect(submitted).toBe(false)
  })

  it('saves a Policy draft without handwritten notes', async () => {
    let submitted: unknown
    server.use(
      http.get('*/admin/settings/policies/policy.returns/review', () =>
        HttpResponse.json(reviewData(policy))
      ),
      http.put('*/admin/settings/policies/policy.returns', async ({ request }) => {
        submitted = await request.json()
        return HttpResponse.json({ data: { ...policy, version: 2 } })
      })
    )
    renderInLocale(
      <AuthTestProvider permissions={['policies.read', 'policies.write']}>
        {viewPolicy('modify')}
      </AuthTestProvider>
    )
    await screen.findByDisplayValue('Returns policy')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(submitted).toEqual({
        effectiveDate: '2026-10-01',
        expectedVersion: 1,
        kind: 'returns',
        reason: '',
        sections: [{ id: 'section.summary', kind: 'paragraph', text: 'Returns in 30 days.' }],
        slug: 'returns',
        title: 'Returns policy',
      })
    )
  })

  it('keeps a conflicted draft until discard is confirmed and retries only the read', async () => {
    let reads = 0
    let writes = 0
    server.use(
      http.get('*/admin/settings/policies/policy.returns/review', () => {
        reads++
        return HttpResponse.json(
          reviewData(
            reads === 1 ? policy : { ...policy, title: 'Newer returns policy', version: 2 }
          )
        )
      }),
      http.put('*/admin/settings/policies/policy.returns', () => {
        writes++
        return HttpResponse.json(
          { error: { code: 'policy_conflict', message: 'The policy changed.' } },
          { status: 409 }
        )
      })
    )
    renderInLocale(
      <AuthTestProvider permissions={['policies.read', 'policies.write']}>
        {viewPolicy('modify')}
      </AuthTestProvider>
    )
    const title = await screen.findByDisplayValue('Returns policy')
    fireEvent.change(title, { target: { value: 'My draft' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    const reload = await screen.findByRole('button', { name: 'Reload' })
    fireEvent.click(reload)
    expect((title as HTMLInputElement).value).toBe('My draft')
    expect(reads).toBe(1)
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
    const confirm = (
      await screen.findByText('Unsaved changes will be discarded.')
    ).closest<HTMLElement>('.ant-modal')!
    fireEvent.click(within(confirm).getByRole('button', { name: 'Reload' }))
    await screen.findByDisplayValue('Newer returns policy')
    expect(reads).toBe(2)
    expect(writes).toBe(1)
  })

  it('reviews exact rendered bytes before exposing separately permitted approval', async () => {
    let submitted: unknown
    let reviewedVersion: string | null = null
    server.use(
      http.get('*/admin/settings/policies', () => HttpResponse.json({ data: [policy] })),
      http.get('*/admin/settings/policies/policy.returns/review', ({ request }) => {
        reviewedVersion = new URL(request.url).searchParams.get('version')
        return HttpResponse.json({
          data: {
            current: policy,
            digest: 'a'.repeat(64),
            previous: null,
            previousRenderedText: null,
            renderedText: 'Returns in 30 days.',
          },
        })
      }),
      http.post('*/admin/settings/policies/policy.returns/approve', async ({ request }) => {
        submitted = await request.json()
        return HttpResponse.json({ data: { ...policy, status: 'approved' } })
      })
    )
    renderInLocale(
      <AuthTestProvider permissions={['policies.read', 'policies.approve']}>
        {viewPolicy('readonly')}
      </AuthTestProvider>
    )
    expect(await screen.findByText('Returns in 30 days.')).toBeTruthy()
    expect(reviewedVersion).toBe('1')
    expect(screen.getByText('a'.repeat(64))).toBeTruthy()
    expect(
      within(document.querySelector<HTMLElement>('.ant-drawer-body')!).getByText('2026-10-01')
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Approve exact version' }))
    fireEvent.change(await screen.findByRole('textbox', { name: 'Transition reason' }), {
      target: { value: 'Legal reviewed the exact version' },
    })
    expect(await screen.findByText('Approve this exact Policy version?')).toBeTruthy()
    expect(submitted).toBeUndefined()
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull()
  })

  it('invalidates a stale review and recovers to the latest version after a conflict', async () => {
    const latest = { ...policy, title: 'Updated returns policy', version: 2 }
    let latestReview = false
    let submitted: unknown
    server.use(
      http.get('*/admin/settings/policies', () =>
        HttpResponse.json({ data: [policy], meta: { nextCursor: null } })
      ),
      http.get('*/admin/settings/policies/policy.returns/review', ({ request }) => {
        const version = new URL(request.url).searchParams.get('version')
        if (version === null) latestReview = true
        return HttpResponse.json({
          data: {
            current: version === '1' ? policy : latest,
            digest: 'b'.repeat(64),
            previous: null,
            previousRenderedText: null,
            renderedText: 'Returns in 30 days.',
          },
        })
      }),
      http.post('*/admin/settings/policies/policy.returns/approve', async ({ request }) => {
        submitted = await request.json()
        return HttpResponse.json(
          { error: { code: 'policy_conflict', message: 'The Policy changed.' } },
          { status: 409 }
        )
      })
    )
    renderInLocale(
      <AuthTestProvider permissions={['policies.read', 'policies.approve']}>
        {viewPolicy('readonly')}
      </AuthTestProvider>
    )
    expect(await screen.findByText('Returns in 30 days.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Approve exact version' }))
    fireEvent.change(await screen.findByRole('textbox', { name: 'Transition reason' }), {
      target: { value: 'Approve the exact reviewed version' },
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))

    await screen.findByText('Policy content')
    await waitFor(() =>
      expect(
        within(document.querySelector<HTMLElement>('.ant-drawer-body')!).getByText('2')
      ).toBeTruthy()
    )
    expect(submitted).toEqual({
      confirm: true,
      expectedVersion: 1,
      reason: 'Approve the exact reviewed version',
    })
    expect(latestReview).toBe(true)
    expect(screen.getByText('Updated returns policy')).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Approve exact version' }).hasAttribute('disabled')
    ).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Approve exact version' }))
    expect(await screen.findByText('Updated returns policy · Saved v2')).toBeTruthy()
    expect(
      (screen.getByRole('textbox', { name: 'Transition reason' }) as HTMLTextAreaElement).value
    ).toBe('')
  })
  it.each([
    {
      action: 'approve',
      status: 'draft',
      permission: 'policies.approve' as const,
      button: 'Approve exact version',
    },
    {
      action: 'publish',
      status: 'approved',
      permission: 'policies.publish' as const,
      button: 'Publish',
    },
    {
      action: 'archive',
      status: 'published',
      permission: 'policies.publish' as const,
      button: 'Archive',
    },
  ])(
    'submits the complete $action contract for the exact reviewed policy version',
    async ({ action, status, permission, button }) => {
      let submitted: unknown
      const current = { ...policy, status }
      server.use(
        http.get('*/admin/settings/policies', () => HttpResponse.json({ data: [current] })),
        http.get('*/admin/settings/policies/policy.returns/review', () =>
          HttpResponse.json({
            data: {
              current,
              digest: 'a'.repeat(64),
              previous: null,
              previousRenderedText: null,
              renderedText: 'Returns in 30 days.',
            },
          })
        ),
        http.post(`*/admin/settings/policies/policy.returns/${action}`, async ({ request }) => {
          submitted = await request.json()
          return HttpResponse.json({ data: current })
        })
      )
      renderInLocale(
        <AuthTestProvider permissions={['policies.read', permission]}>
          {viewPolicy('readonly')}
        </AuthTestProvider>
      )
      await screen.findByText('Returns in 30 days.')
      fireEvent.click(screen.getByRole('button', { name: button }))
      fireEvent.change(await screen.findByRole('textbox', { name: 'Transition reason' }), {
        target: { value: 'Reviewed exact policy' },
      })
      expect(submitted).toBeUndefined()
      fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
      await waitFor(() =>
        expect(submitted).toEqual({
          confirm: true,
          expectedVersion: 1,
          reason: 'Reviewed exact policy',
        })
      )
    }
  )

  it('creates a policy with every original field and no update-only expectedVersion', async () => {
    let submitted: unknown
    const effectiveDate = dayjs().format('YYYY-MM-DD')
    server.use(
      http.get('*/admin/settings/policies', () => HttpResponse.json({ data: [] })),
      http.post('*/admin/settings/policies', async ({ request }) => {
        submitted = await request.json()
        return HttpResponse.json({ data: policy }, { status: 201 })
      })
    )
    renderInLocale(
      <AuthTestProvider permissions={['policies.read', 'policies.write']}>
        {viewPolicy('add')}
      </AuthTestProvider>
    )
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'New privacy policy' } })
    fireEvent.change(screen.getByLabelText('URL suffix'), { target: { value: 'privacy' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add block' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Paragraph' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Paragraph 1' }), {
      target: { value: 'Reviewed privacy text.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(submitted).toEqual({
        effectiveDate,
        kind: 'privacy',
        reason: '',
        sections: [
          {
            id: expect.stringMatching(/^section\.[0-9a-f-]{36}$/),
            kind: 'paragraph',
            text: 'Reviewed privacy text.',
          },
        ],
        slug: 'privacy',
        title: 'New privacy policy',
      })
    )
  })
})

const server = setupServer(
  http.get('*/admin/settings/policies', () => HttpResponse.json({ data: [policy] }))
)
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())
