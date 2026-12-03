import React from 'react'
import { afterEach, describe, expect, it } from '@rstest/core'
import { page } from '@rstest/browser'
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { translateMessage, type AppLocale } from '../../shared/contexts/i18n-context'
import {
  assertNativeBrowserAndCss,
  assertWithinViewport,
  installBrowserApi,
  renderI18nBrowser,
} from '../../test/i18n-browser-fixture'
import {
  draft,
  identity,
  publication,
  publicationContext,
  published,
  SavedDesignReview,
} from '../../test/storefront-publication-fixture'

void React
let transport: ReturnType<typeof installBrowserApi> | undefined
afterEach(() => {
  cleanup()
  transport?.restore()
})

describe('the storefront publication dialog in a native browser', () => {
  it('keeps the reason across language changes and retries and shows online only after a verified receipt', async () => {
    const current = publicationContext()
    let firstRead = true
    let firstSubmit = true
    transport = installBrowserApi((request) => {
      if (request.method === 'get' && request.url?.endsWith('/publication-context')) {
        if (!firstRead) return { data: { data: current } }
        firstRead = false
      } else if (request.method === 'post' && request.url === '/admin/storefront-publications') {
        if (!firstSubmit) {
          const queued = publication()
          current.publications = [queued]
          return { data: { data: queued }, status: 202 }
        }
        firstSubmit = false
      } else {
        throw new Error(`Unexpected request ${request.method} ${request.url}`)
      }
      return {
        status: 503,
        data: { error: { code: 'unavailable', message: 'PRIVATE SERVER SENTENCE' } },
      }
    })
    renderI18nBrowser(<SavedDesignReview />, ['themes.read', 'themes.publish'])
    const text = (key: string) => translateMessage(document.documentElement.lang as AppLocale, key)
    const modal = () => page.getByRole('dialog', { name: text('Publish storefront') })
    const retry = () =>
      modal().getByRole('button', {
        name: document.documentElement.lang === 'zh-CN' ? /^重\s*试$/ : text('Retry'),
      })
    assertNativeBrowserAndCss()
    await retry().click()
    const reason = 'Publish the reviewed winter collection'
    const field = () =>
      modal().getByRole('textbox', { name: text('Publication reason (3–500 characters)') })
    const confirm = () => modal().getByRole('button', { name: text('Confirm publication') })
    await field().fill(reason)
    assertWithinViewport(await screen.findByRole('dialog', { name: text('Publish storefront') }))
    const before = transport.requests.length
    // The test language switch is behind the open modal.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Switch language' }))
    })
    await expect.element(field()).toHaveValue(reason)
    expect(transport.requests).toHaveLength(before)
    await confirm().click()
    await retry().click()
    await expect.element(field()).toHaveValue(reason)
    expect(screen.queryByText('PRIVATE SERVER SENTENCE')).toBeNull()
    await confirm().click()
    await expect
      .element(
        modal().getByText(text('The storefront is being published. You can close this window.'))
      )
      .toBeVisible()
    expect(screen.queryByText(text('This design is online'))).toBeNull()
    const submissions = transport.requests.filter((req) => req.method === 'post')
    expect(submissions).toHaveLength(2)
    for (const req of submissions) {
      expect(JSON.parse(req.data as string)).toEqual({
        draftId: draft.id,
        expectedVersion: draft.version,
        identity,
        expectedActivePublicationId: null,
        reason,
      })
    }
    const live = published()
    current.publications = [live]
    current.active = { publication: live, verification: 'verified', checkedAt: draft.updatedAt }
    await expect.element(modal().getByText(text('This design is online'))).toBeVisible()
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth)
  })
})
