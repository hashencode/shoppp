import React from 'react'
import { page } from '@rstest/browser'
import { afterEach, expect, it } from '@rstest/core'
import { cleanup, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import {
  assertNativeBrowserAndCss,
  installBrowserApi,
  renderI18nBrowser,
} from '../../test/i18n-browser-fixture'
import { PoliciesPage } from './policies-page'

void React

let transport: ReturnType<typeof installBrowserApi> | undefined
afterEach(() => {
  cleanup()
  transport?.restore()
})

it('keeps the confirmation clickable above the policy drawer and returns to the same table after approval', async () => {
  const policy = {
    id: 'policy.returns',
    version: 2,
    kind: 'returns',
    title: 'Returns policy',
    slug: 'returns',
    effectiveDate: '2026-12-01',
    status: 'draft',
    sections: [{ id: 'section.returns', kind: 'paragraph', text: 'Returns within 30 days.' }],
  }
  const writes: unknown[] = []
  transport = installBrowserApi((request) => {
    if (request.url === '/admin/settings/policies') return { data: { data: [policy] } }
    if (request.url === '/admin/settings/policies/policy.returns/review') {
      expect(request.params.version).toBe(2)
      return {
        data: {
          data: {
            current: policy,
            previous: null,
            previousRenderedText: null,
            renderedText: policy.sections[0].text,
            digest: 'a'.repeat(64),
          },
        },
      }
    }
    if (
      request.method === 'post' &&
      request.url === '/admin/settings/policies/policy.returns/approve'
    ) {
      writes.push(JSON.parse(request.data))
      policy.status = 'approved'
      return { data: { data: policy } }
    }
    throw new Error(`Unexpected request ${request.method} ${request.url}`)
  })
  renderI18nBrowser(
    <MemoryRouter initialEntries={['/settings/policies?from=setup-guide']}>
      <PoliciesPage />
    </MemoryRouter>,
    ['policies.read', 'policies.approve'],
    'en-US'
  )
  const table = await screen.findByRole('table')
  assertNativeBrowserAndCss()
  await page.getByRole('button', { name: 'Review policy' }).click()
  await page.getByRole('button', { name: 'Approve exact version' }).click()
  await page.getByRole('textbox', { name: 'Transition reason' }).fill('Unsaved reason')
  await page.getByRole('textbox', { name: 'Transition reason' }).press('Escape')
  await waitFor(() => expect(document.querySelector('.ant-modal')).toBeNull())
  expect(writes).toHaveLength(0)
  await page.getByRole('button', { name: 'Approve exact version' }).press('Escape')
  await waitFor(() => expect(document.querySelector('.ant-drawer')).toBeNull())
  await page.getByRole('button', { name: 'Review policy' }).click()
  await page.getByRole('button', { name: 'Approve exact version' }).click()
  expect(
    (screen.getByRole('textbox', { name: 'Transition reason' }) as HTMLTextAreaElement).value
  ).toBe('')
  await page.getByRole('textbox', { name: 'Transition reason' }).fill('Approved for publication')
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await waitFor(() =>
    expect(writes).toEqual([
      { confirm: true, expectedVersion: 2, reason: 'Approved for publication' },
    ])
  )
  await waitFor(() => expect(table.textContent).toContain('approved'))
  await page.locator('.ant-drawer-footer').getByRole('button', { name: 'Close' }).click()
  await waitFor(() => expect(document.querySelector('.ant-drawer')).toBeNull())
  expect(screen.getByRole('table')).toBe(table)
})
