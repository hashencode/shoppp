import { App } from 'antd'
import React from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from '@rstest/core'
import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter } from 'react-router-dom'

import { AuthTestProvider } from '../../test/auth-context-fixture'
import { ThemeProvider } from '../../shared/contexts/theme-context'
import { ReviewModerationPage } from './review-moderation-page'
import { renderInLocale } from '../../test/render-in-locale'

void React

if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: () => ({
      matches: false,
      addListener: () => undefined,
      removeListener: () => undefined,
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

const review = {
  body: 'A clear review about this product and how it fit.',
  displayName: 'Sample shopper',
  id: 'review-001',
  moderatedAt: null,
  moderatedBy: null,
  moderationReason: null,
  productId: 'product-001',
  productName: 'Linen shirt',
  rating: 4,
  status: 'pending',
  submittedAt: '2026-09-17T00:00:00.000Z',
}

const decisions: unknown[] = []
const server = setupServer(
  http.get('*/admin/catalog/reviews', () =>
    HttpResponse.json({ data: { items: [review], nextCursor: null } })
  ),
  http.get('*/admin/catalog/reviews/review-001', () => HttpResponse.json({ data: review })),
  http.post('*/admin/catalog/reviews/review-001/moderate', async ({ request }) => {
    decisions.push(await request.json())
    return HttpResponse.json({ data: { ...review, status: 'approved' } })
  })
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  decisions.length = 0
})
afterAll(() => server.close())

describe('ReviewModerationPage', () => {
  it('does not restart a stale list with a second refresh while a cursor page is loading', async () => {
    let reads = 0
    let finishPage!: () => void
    const pendingPage = new Promise<void>((resolve) => {
      finishPage = resolve
    })
    server.use(
      http.get('*/admin/catalog/reviews', async ({ request }) => {
        reads += 1
        if (new URL(request.url).searchParams.has('after')) {
          await pendingPage
          return HttpResponse.json({
            data: {
              items: [{ ...review, id: 'review-002', displayName: 'Next shopper' }],
              nextCursor: null,
            },
          })
        }
        if (reads === 2)
          return HttpResponse.json(
            { error: { code: 'read_failed', message: 'Try reviews again.' } },
            { status: 503 }
          )
        return HttpResponse.json({ data: { items: [review], nextCursor: 'next-page' } })
      })
    )
    renderInLocale(
      <MemoryRouter>
        <AuthTestProvider>
          <ThemeProvider>
            <ReviewModerationPage />
          </ThemeProvider>
        </AuthTestProvider>
      </MemoryRouter>
    )
    await screen.findByText('Sample shopper')
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    await screen.findByText('Refresh failed. Showing previously loaded data.')
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Load more reviews' }) as HTMLButtonElement).disabled
      ).toBe(false)
    )
    fireEvent.click(screen.getByRole('button', { name: 'Load more reviews' }))
    await waitFor(() => expect(reads).toBe(3))
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    finishPage()
    await screen.findByText('Next shopper')
    expect(reads).toBe(3)
    expect(screen.getByText('Sample shopper')).toBeTruthy()
    expect(decisions).toEqual([])
    const firstRow = screen.getByText('Sample shopper').closest('tr')!
    fireEvent.click(within(firstRow).getByRole('button', { name: 'Moderate' }))
    fireEvent.change(await screen.findByRole('textbox', { name: 'Decision reason' }), {
      target: { value: 'Reviewed content' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(screen.queryByText('Sample shopper')).toBeNull())
    expect(screen.getByText('Next shopper')).toBeTruthy()
    expect(reads).toBe(3)
  })
  it('retains pending reviews after a failed refresh and retries only the read', async () => {
    let reads = 0
    server.use(
      http.get('*/admin/catalog/reviews', () => {
        reads += 1
        return reads === 2
          ? HttpResponse.json(
              { error: { code: 'read_failed', message: 'Try reviews again.' } },
              { status: 503 }
            )
          : HttpResponse.json({ data: { items: [review], nextCursor: null } })
      })
    )
    renderInLocale(
      <MemoryRouter>
        <AuthTestProvider>
          <ThemeProvider>
            <ReviewModerationPage />
          </ThemeProvider>
        </AuthTestProvider>
      </MemoryRouter>
    )
    await screen.findByText('Sample shopper')
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    await screen.findByText('Refresh failed. Showing previously loaded data.')
    expect(screen.getByText('Sample shopper')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    await waitFor(() =>
      expect(screen.queryByText('Refresh failed. Showing previously loaded data.')).toBeNull()
    )
    expect(screen.getByText('Sample shopper')).toBeTruthy()
    expect(reads).toBe(3)
    expect(decisions).toEqual([])
  })
  it('retains a usable cursor after moderating the last loaded row and restarts an explicit refresh at page one', async () => {
    const cursors: (string | null)[] = []
    server.use(
      http.get('*/admin/catalog/reviews', ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('after')
        cursors.push(cursor)
        if (cursors.length === 2) return new HttpResponse(null, { status: 503 })
        if (cursor)
          return HttpResponse.json({
            data: {
              items: [{ ...review, id: 'review-002', displayName: 'Next shopper' }],
              nextCursor: null,
            },
          })
        return HttpResponse.json({
          data: {
            items: decisions.length
              ? [{ ...review, id: 'review-003', displayName: 'New first shopper' }]
              : [review],
            nextCursor: 'next-page',
          },
        })
      })
    )
    renderInLocale(
      <MemoryRouter>
        <AuthTestProvider>
          <ThemeProvider>
            <ReviewModerationPage />
          </ThemeProvider>
        </AuthTestProvider>
      </MemoryRouter>
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Moderate' }))
    fireEvent.change(await screen.findByRole('textbox', { name: 'Decision reason' }), {
      target: { value: 'Confirmed content' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await screen.findByText('All loaded reviews have been moderated.')
    expect(cursors).toEqual([null])
    fireEvent.click(screen.getByRole('button', { name: 'Load more reviews' }))
    await screen.findByText('Refresh failed. Showing previously loaded data.')
    fireEvent.click(screen.getByRole('button', { name: 'Load more reviews' }))
    await screen.findByText('Next shopper')
    expect(cursors).toEqual([null, 'next-page', 'next-page'])
    expect(screen.queryByText('Sample shopper')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    await screen.findByText('New first shopper')
    expect(screen.queryByText('Next shopper')).toBeNull()
    expect(cursors).toEqual([null, 'next-page', 'next-page', null])
  })
  it('reviews a pending submission and states the release delay after approval', async () => {
    render(
      <MemoryRouter>
        <AuthTestProvider permissions={['reviews.moderate']}>
          <ThemeProvider>
            <App>
              <ReviewModerationPage />
            </App>
          </ThemeProvider>
        </AuthTestProvider>
      </MemoryRouter>
    )

    expect(screen.getByRole('heading', { level: 4, name: '评价' })).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(1)
    expect(
      screen.queryByText('Only approved reviews can be included in a later Catalog release.')
    ).toBeNull()
    const row = (await screen.findByText('Sample shopper')).closest('tr')!
    expect(within(row).getByText('Linen shirt')).toBeTruthy()
    expect(within(row).getByText('4/5')).toBeTruthy()
    expect(within(row).queryByText(review.productId)).toBeNull()
    expect(within(row).queryByText(review.submittedAt)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /审\s*核/ }))
    expect(await screen.findByText('审核评价')).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox', { name: '审核原因' }), {
      target: { value: 'Content reviewed' },
    })
    expect(screen.getByText('批准后，评价将在下次商品更新上线时展示给顾客。')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /批\s*准/ }))
    await waitFor(() =>
      expect(decisions).toEqual([{ decision: 'approved', reason: 'Content reviewed' }])
    )
    expect(await screen.findByText('评价已批准，将在下次商品更新上线时展示给顾客。')).toBeTruthy()
    expect(await screen.findByText('暂无待审核评价。')).toBeTruthy()
  })
  it('removes a review handled concurrently without reporting that this decision succeeded', async () => {
    server.use(
      http.post('*/admin/catalog/reviews/review-001/moderate', () =>
        HttpResponse.json(
          {
            error: {
              code: 'review_already_moderated',
              message: 'The review has already been moderated.',
            },
          },
          { status: 409 }
        )
      )
    )
    renderInLocale(
      <MemoryRouter>
        <AuthTestProvider permissions={['reviews.moderate']}>
          <ThemeProvider>
            <ReviewModerationPage />
          </ThemeProvider>
        </AuthTestProvider>
      </MemoryRouter>
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Moderate' }))
    fireEvent.change(await screen.findByRole('textbox', { name: 'Decision reason' }), {
      target: { value: 'Spam message' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))
    expect(await screen.findByText('This review has already been moderated.')).toBeTruthy()
    expect(await screen.findByText('No reviews are awaiting moderation.')).toBeTruthy()
    expect(screen.queryByText('Review rejected.')).toBeNull()
  })
  it('rejects with the complete trimmed decision and retries a failed write without losing the reason', async () => {
    let fail = true
    server.use(
      http.post('*/admin/catalog/reviews/review-001/moderate', async ({ request }) => {
        decisions.push(await request.json())
        return fail
          ? HttpResponse.json(
              { error: { code: 'review_write_failed', message: 'Retry moderation.' } },
              { status: 503 }
            )
          : HttpResponse.json({ data: { ...review, status: 'rejected' } })
      })
    )
    render(
      <MemoryRouter>
        <AuthTestProvider>
          <ThemeProvider>
            <App>
              <ReviewModerationPage />
            </App>
          </ThemeProvider>
        </AuthTestProvider>
      </MemoryRouter>
    )
    await screen.findByText('Sample shopper')
    fireEvent.click(screen.getByRole('button', { name: /审\s*核/ }))
    const reason = await screen.findByRole('textbox', { name: '审核原因' })
    expect((screen.getByRole('button', { name: /拒\s*绝/ }) as HTMLButtonElement).disabled).toBe(
      true
    )
    expect(decisions).toEqual([])
    fireEvent.change(reason, { target: { value: '  Rejected spam  ' } })
    fireEvent.click(screen.getByRole('button', { name: /拒\s*绝/ }))
    await within(screen.getByRole('dialog')).findByText('请求失败，请稍后重试。')
    expect((reason as HTMLTextAreaElement).value).toBe('  Rejected spam  ')
    expect(decisions).toEqual([{ decision: 'rejected', reason: 'Rejected spam' }])
    fail = false
    fireEvent.click(screen.getByRole('button', { name: /拒\s*绝/ }))
    await screen.findByText('评价已拒绝。')
    expect(decisions).toEqual([
      { decision: 'rejected', reason: 'Rejected spam' },
      { decision: 'rejected', reason: 'Rejected spam' },
    ])
  })
})
