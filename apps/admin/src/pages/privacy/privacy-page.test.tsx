import React from 'react'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from '@rstest/core'
import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter } from 'react-router-dom'

import { templateRoutes } from '../../routes/routes.config'
import { PermissionGuard } from '../../shared/components/permission-guard'
import { ThemeProvider } from '../../shared/contexts/theme-context'
import { AuthTestProvider } from '../../test/auth-context-fixture'
import { renderInLocale } from '../../test/render-in-locale'
import { PrivacyPage } from './privacy-page'

void React

if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

const server = setupServer(
  http.get('*/admin/privacy/requests', () => HttpResponse.json({ data: [] }))
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

describe('PrivacyPage', () => {
  it('requires privacy management permission before reading or offering an action', async () => {
    let reads = 0
    server.use(
      http.get('*/admin/privacy/requests', () => {
        reads++
        return HttpResponse.json({ data: [] })
      })
    )
    expect(templateRoutes.find((route) => route.key === 'privacy')?.permission).toBe(
      'privacy.manage'
    )
    renderInLocale(
      <AuthTestProvider permissions={[]}>
        <ThemeProvider>
          <MemoryRouter>
            <PermissionGuard permission="privacy.manage">
              <PrivacyPage />
            </PermissionGuard>
          </MemoryRouter>
        </ThemeProvider>
      </AuthTestProvider>
    )
    await screen.findByText('Access denied')
    expect(reads).toBe(0)
    expect(screen.queryByRole('button', { name: 'Record verified request' })).toBeNull()
  })
  it('keeps an expired export visible with its outcome and removes its download action', async () => {
    server.use(
      http.get('*/admin/privacy/requests', () =>
        HttpResponse.json({
          data: [
            {
              completedAt: '2025-10-14T03:00:00.000Z',
              createdAt: '2025-10-14T03:00:00.000Z',
              expiresAt: '2025-10-21T03:00:00.000Z',
              decision: 'export_created',
              status: 'completed',
              type: 'access',
              subjectReference: '012345abcdef',
              id: 'prv_0123456789abcdef0123456789abcdef',
            },
          ],
          meta: { total: 1 },
        })
      )
    )
    renderInLocale(
      <AuthTestProvider>
        <ThemeProvider>
          <MemoryRouter>
            <PrivacyPage />
          </MemoryRouter>
        </ThemeProvider>
      </AuthTestProvider>
    )
    expect(await screen.findByText('Export file created')).toBeTruthy()
    expect(screen.getByText(/· Expired/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Download' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Details' }))
    const details = await screen.findByRole('dialog')
    expect(within(details).getByText('Request details')).toBeTruthy()
    expect(within(details).getByText('012345abcdef')).toBeTruthy()
    expect(within(details).getByText('Export file created')).toBeTruthy()
    expect(within(details).queryByRole('button', { name: 'Confirm and execute' })).toBeNull()
    fireEvent.click(within(details).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(details.className).toContain('leave-active'))
    fireEvent.transitionEnd(details)
    await waitFor(() =>
      expect(details.closest('.ant-modal-wrap')?.getAttribute('style')).toContain('display: none')
    )
    expect(screen.getByText(/· Expired/)).toBeTruthy()
  })
  it('retries a failed list read without executing a privacy request', async () => {
    let reads = 0
    server.use(
      http.get('*/admin/privacy/requests', () => {
        reads += 1
        return reads === 1
          ? HttpResponse.json(
              { error: { code: 'read_failed', message: 'Try privacy read again.' } },
              { status: 503 }
            )
          : HttpResponse.json({ data: [] })
      })
    )
    renderInLocale(
      <AuthTestProvider>
        <ThemeProvider>
          <MemoryRouter>
            <PrivacyPage />
          </MemoryRouter>
        </ThemeProvider>
      </AuthTestProvider>
    )
    await screen.findByText('List could not be loaded')
    expect(screen.queryByText('No privacy requests found')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByText('No privacy requests found')
    expect(reads).toBe(2)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('shows identity verification guidance when recording a request', async () => {
    renderInLocale(
      <AuthTestProvider>
        <ThemeProvider>
          <MemoryRouter>
            <PrivacyPage />
          </MemoryRouter>
        </ThemeProvider>
      </AuthTestProvider>
    )

    const heading = screen.getByRole('heading', { level: 4, name: 'Privacy requests' })
    expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Record verified request' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Record verified request' }))
    const guidance = await screen.findByText(
      "Before proceeding, confirm that the requester's identity has been verified."
    )
    expect(screen.getByRole('dialog').contains(guidance)).toBe(true)
    expect(heading.parentElement?.contains(guidance)).toBe(false)
    expect(await screen.findByText('No privacy requests found')).toBeTruthy()
  })
  it.each(['email', 'shipping_address'] as const)(
    'blocks incomplete correction input then submits the exact verified correction once and reads once (%s)',
    async (correctionField) => {
      const requestedValue =
        correctionField === 'email'
          ? 'updated@example.test'
          : '{"line1":"100 Market Street","city":"Portland","countryCode":"US"}'
      let writes = 0
      let reads = 0
      let payload: unknown
      let idempotencyKey: string | null = null
      let saved = false
      const completed = {
        completedAt: '2026-10-14T03:00:00.000Z',
        createdAt: '2026-10-14T03:00:00.000Z',
        decision: 'retained_immutable_financial_records',
        expiresAt: null,
        id: 'prv_0123456789abcdef0123456789abcdef',
        status: 'completed',
        subjectReference: '012345abcdef',
        type: 'correction',
      }
      server.use(
        http.get('*/admin/privacy/requests', () => {
          reads += 1
          return HttpResponse.json({ data: saved ? [completed] : [] })
        }),
        http.post('*/admin/privacy/requests', async ({ request }) => {
          writes += 1
          payload = await request.json()
          idempotencyKey = request.headers.get('Idempotency-Key')
          saved = true
          return HttpResponse.json({ data: completed })
        })
      )
      renderInLocale(
        <AuthTestProvider>
          <ThemeProvider>
            <MemoryRouter>
              <PrivacyPage />
            </MemoryRouter>
          </ThemeProvider>
        </AuthTestProvider>
      )
      await waitFor(() => expect(reads).toBe(1))
      fireEvent.click(screen.getByRole('button', { name: 'Record verified request' }))
      fireEvent.change(screen.getByLabelText('Verified customer email'), {
        target: { value: 'subject@example.test' },
      })
      fireEvent.mouseDown(within(screen.getByRole('dialog')).getByLabelText('Request type'))
      fireEvent.click((await screen.findAllByText('Correct personal data')).at(-1)!)
      fireEvent.mouseDown(await screen.findByLabelText('Correction field'))
      fireEvent.click(
        (
          await screen.findAllByText(correctionField === 'email' ? 'Email' : 'Shipping address', {
            exact: true,
          })
        ).at(-1)!
      )
      fireEvent.change(screen.getByLabelText('Verification and action reason'), {
        target: { value: 'Verified signed correction request' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Confirm and execute' }))
      await waitFor(() =>
        expect(document.querySelector('.ant-form-item-explain-error')).not.toBeNull()
      )
      expect(writes).toBe(0)
      fireEvent.change(screen.getByLabelText('Requested value'), {
        target: { value: requestedValue },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Confirm and execute' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Details' }))
      expect(await screen.findByText(completed.subjectReference)).toBeTruthy()
      expect(payload).toEqual({
        confirm: true,
        email: 'subject@example.test',
        reason: 'Verified signed correction request',
        type: 'correction',
        correction: { field: correctionField, requestedValue },
      })
      expect(idempotencyKey).toMatch(/^privacy-request-/)
      expect(writes).toBe(1)
      expect(reads).toBe(2)
    }
  )
  it.each(['access', 'deletion'] as const)(
    'submits the complete verified %s request without correction-only fields',
    async (type) => {
      const requests: unknown[] = []
      server.use(
        http.post('*/admin/privacy/requests', async ({ request }) => {
          requests.push(await request.json())
          return HttpResponse.json({ data: { id: 'request.fixture', type } })
        })
      )
      renderInLocale(
        <AuthTestProvider>
          <ThemeProvider>
            <MemoryRouter>
              <PrivacyPage />
            </MemoryRouter>
          </ThemeProvider>
        </AuthTestProvider>
      )
      fireEvent.click(screen.getByRole('button', { name: 'Record verified request' }))
      fireEvent.change(screen.getByLabelText('Verified customer email'), {
        target: { value: 'subject@example.test' },
      })
      fireEvent.mouseDown(within(screen.getByRole('dialog')).getByLabelText('Request type'))
      fireEvent.click(
        (
          await screen.findAllByText(
            type === 'access' ? 'Access personal data' : 'Delete personal data',
            { exact: true }
          )
        ).at(-1)!
      )
      fireEvent.change(screen.getByLabelText('Verification and action reason'), {
        target: { value: 'Verified subject request' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Confirm and execute' }))
      await waitFor(() =>
        expect(requests).toEqual([
          {
            confirm: true,
            email: 'subject@example.test',
            reason: 'Verified subject request',
            type,
          },
        ])
      )
    }
  )
})
