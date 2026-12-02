import React from 'react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from '@rstest/core'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { renderInLocale } from '../../test/render-in-locale'
import { ContentLinkTargetSelect } from './content-link-target-select'

void React

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

describe('ContentLinkTargetSelect', () => {
  it('resolves saved links beyond the first page without exposing their IDs', async () => {
    const requests: URL[] = []
    server.use(
      http.get('*/admin/content/resources', ({ request }) => {
        const url = new URL(request.url)
        requests.push(url)
        return HttpResponse.json({
          data: [],
          page: 1,
          pageSize: 20,
          total: 52,
          selectedResource: {
            kind: 'page',
            id: 'page.older',
            name: 'Care guide',
            path: '/pages/care',
          },
        })
      })
    )
    renderInLocale(
      <ContentLinkTargetSelect
        source="content"
        disabled
        value={{ kind: 'page', id: 'page.older' }}
        onChange={() => {}}
      />,
      'en-US'
    )
    expect(screen.queryByText('page.older')).toBeNull()
    expect(await screen.findByText('Care guide · /pages/care')).toBeTruthy()
    expect(requests[0]?.searchParams.get('selected')).toBe('page.older')
  })

  it('lets a policy reader retry and identifies a destination that is no longer available', async () => {
    let failed = true
    server.use(
      http.get('*/admin/settings/policies/resources', () =>
        failed
          ? HttpResponse.json(
              { error: { code: 'QUERY_SERVER_ERROR', message: 'Read failed.' } },
              { status: 503 }
            )
          : HttpResponse.json({ data: [], selectedResource: null, page: 1, pageSize: 20, total: 0 })
      )
    )
    renderInLocale(
      <ContentLinkTargetSelect
        source="policy"
        disabled
        value={{ kind: 'page', id: 'page.missing' }}
        onChange={() => {}}
      />,
      'en-US'
    )
    expect(await screen.findByText('References could not be loaded')).toBeTruthy()
    failed = false
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Selected resource unavailable')).toBeTruthy()
    await waitFor(() => expect(screen.queryByText('References could not be loaded')).toBeNull())
    expect(screen.queryByText('page.missing')).toBeNull()
  })
})
