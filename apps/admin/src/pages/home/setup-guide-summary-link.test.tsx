import React from 'react'
import { SETUP_GUIDE_CHECKS, type AdminPermission, type SetupGuideSummary } from '@shoppp/contracts'
import { screen, within } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from '@rstest/core'
import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter } from 'react-router-dom'
import { AuthTestProvider } from '../../test/auth-context-fixture'
import { renderInLocale } from '../../test/render-in-locale'
import { DashboardPage } from '../dashboard/dashboard-page'

void React

const checkedSummary = (): SetupGuideSummary => ({
  checkedAt: '2026-09-28T08:00:00.000Z',
  environment: 'staging',
  configuration: { updatedAt: '2026-09-28T07:00:00.000Z', defaultCurrency: 'USD' },
  checks: SETUP_GUIDE_CHECKS.map((check) => ({ ...check, status: 'passed', reasons: [] })),
})

const server = setupServer(
  http.get('*/admin/settings/setup-guide', () => HttpResponse.json({ data: checkedSummary() }))
)
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

const renderHome = (permissions: readonly AdminPermission[] = ['settings.read']) =>
  renderInLocale(
    <AuthTestProvider permissions={permissions}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </AuthTestProvider>
  )

describe('Home setup summary', () => {
  it('counts failing checks once each and separates unknown outcomes', async () => {
    const summary = checkedSummary()
    summary.checks[0] = {
      ...summary.checks[0]!,
      status: 'needs_action',
      reasons: [{ code: 'configuration_not_saved' }, { code: 'check_failed' }],
    }
    summary.checks[1] = { ...summary.checks[1]!, status: 'unavailable' }
    summary.checks[2] = { ...summary.checks[2]!, status: 'restricted' }
    server.use(http.get('*/admin/settings/setup-guide', () => HttpResponse.json({ data: summary })))
    renderHome()
    const link = screen.getByRole('link')
    await within(link).findByText('1 check needs attention · 2 checks could not be verified')
    expect(link.getAttribute('href')).toBe('/welcome')
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })

  it('only reports all checks passed after a complete successful read', async () => {
    renderHome()
    expect(screen.getByText('Checking…')).toBeTruthy()
    await within(screen.getByRole('link')).findByText('All automatic checks passed')
  })

  it('keeps the guide accessible when the checks fail to load', async () => {
    server.use(
      http.get('*/admin/settings/setup-guide', () => HttpResponse.json({}, { status: 503 }))
    )
    renderHome()
    await within(screen.getByRole('link')).findByText('Check results unavailable')
    expect(screen.queryByText('All automatic checks passed')).toBeNull()
  })

  it('opens the guide without reading private checks, destinations or reports on home for a catalog employee', () => {
    const unexpected: string[] = []
    server.use(
      http.get('*/admin/*', ({ request }) => {
        unexpected.push(request.url)
        return HttpResponse.json({})
      })
    )
    renderHome(['catalog.read'])
    expect(screen.getByRole('link', { name: 'Store setup guide' }).getAttribute('href')).toBe(
      '/welcome'
    )
    expect(screen.queryByText('Gross sales')).toBeNull()
    expect(unexpected).toEqual([])
  })
})
