import { RoutePageMetaProvider } from '../../shared/layout/route-page-meta-context'
import React from 'react'
import { App, ConfigProvider } from 'antd'
import type { ContactSettings, UpdateContactSettingsRequest } from '@shoppp/contracts'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it } from '@rstest/core'
import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter } from 'react-router-dom'
import { AuthTestProvider } from '../../test/auth-context-fixture'
import { renderInLocale } from '../../test/render-in-locale'
import { ContactSettingsPage } from './contact-settings-page'

void React

if (!window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver
}

const initial: ContactSettings = {
  supportEmail: 'support@example.com',
  privacyContactEmail: 'privacy@example.com',
  launchVersion: 'launch-v1',
  profileVersion: null,
  updatedAt: null,
  profile: {
    publishSupportEmail: false,
    publishPrivacyEmail: false,
    publicPhone: null,
    serviceHours: null,
    timeZone: null,
    locations: [],
    socials: [],
  },
  publicContact: {
    supportEmail: null,
    privacyEmail: null,
    publicPhone: null,
    serviceHours: null,
    timeZone: null,
    locations: [],
    socials: [],
  },
}
let settings = initial
let submitted: UpdateContactSettingsRequest[] = []
let conflict = false
const server = setupServer(
  http.get('*/admin/settings/contact', () => HttpResponse.json({ data: settings })),
  http.put('*/admin/settings/contact', async ({ request }) => {
    submitted.push((await request.json()) as UpdateContactSettingsRequest)
    if (conflict)
      return HttpResponse.json(
        { error: { code: 'contact_settings_conflict', message: 'Stale' } },
        { status: 409 }
      )
    settings = {
      ...settings,
      profile: submitted.at(-1)!.profile,
      profileVersion: 'a34814ad-77a8-4f59-98d5-80b16a071dad',
      publicContact: {
        ...settings.publicContact,
        supportEmail: submitted.at(-1)!.profile.publishSupportEmail
          ? submitted.at(-1)!.supportEmail
          : null,
        locations: submitted.at(-1)!.profile.locations.filter((row) => row.visible),
        socials: submitted.at(-1)!.profile.socials.filter((row) => row.visible),
      },
    }
    return HttpResponse.json({ data: settings })
  })
)
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  settings = initial
  submitted = []
  conflict = false
})
afterAll(() => server.close())

const renderPage = (writable = true, locale: 'en-US' | 'zh-CN' = 'en-US') =>
  renderInLocale(
    <AuthTestProvider
      permissions={writable ? ['settings.read', 'settings.write'] : ['settings.read']}
    >
      <MemoryRouter>
        <ConfigProvider theme={{ token: { motion: false } }}>
          <App>
            <RoutePageMetaProvider value={{ title: 'Contact settings', breadcrumbItems: [] }}>
              <ContactSettingsPage />
            </RoutePageMetaProvider>
          </App>
        </ConfigProvider>
      </MemoryRouter>
    </AuthTestProvider>,
    locale
  )

const confirmLocationDraft = async () => {
  const drawer = screen.getByRole('dialog', { name: 'New location' })
  fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }))
  await screen.findAllByText('Location added to unsaved changes')
  await waitFor(() => expect(document.querySelector('.ant-drawer')).toBeNull())
  expect(document.querySelector('.ant-notification-notice-success')?.textContent).toContain(
    'Location added to unsaved changes'
  )
  expect(document.querySelector('.ant-modal-confirm-success')).toBeNull()
}
const addLocationDraft = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Add location' }))
  const drawer = await screen.findByRole('dialog', { name: 'New location' })
  fireEvent.change(within(drawer).getByLabelText('Location name'), { target: { value: name } })
  fireEvent.change(within(drawer).getByLabelText('City'), { target: { value: 'Shanghai' } })
  fireEvent.change(within(drawer).getByLabelText('Postal address'), {
    target: { value: '123 Test Road' },
  })
  await confirmLocationDraft()
}

describe('ContactSettingsPage', () => {
  it('discards an unfinished location without changing or saving the page draft', async () => {
    renderPage()
    await screen.findByLabelText('Support email')
    fireEvent.click(screen.getByRole('button', { name: 'Add location' }))
    const drawer = await screen.findByRole('dialog', { name: 'New location' })
    fireEvent.change(within(drawer).getByLabelText('Location name'), {
      target: { value: 'Discarded location' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Discard changes and close' }))
    await waitFor(() => expect(document.querySelector('.ant-drawer')).toBeNull())
    expect(screen.queryByText('Discarded location')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Save contact settings' }))
    await waitFor(() => expect(submitted).toHaveLength(1))
    expect(submitted[0]!.profile.locations).toEqual([])
  })

  it('keeps the route heading in permission, loading, load-error, and normal states', async () => {
    const noAccess = renderInLocale(
      <AuthTestProvider permissions={[]}>
        <MemoryRouter>
          <RoutePageMetaProvider value={{ title: 'Contact settings', breadcrumbItems: [] }}>
            <ContactSettingsPage />
          </RoutePageMetaProvider>
        </MemoryRouter>
      </AuthTestProvider>
    )
    expect(screen.getByRole('heading', { level: 4, name: 'Contact settings' })).toBeTruthy()
    expect(screen.getByText('Access denied')).toBeTruthy()
    noAccess.unmount()

    const loadingView = renderPage()
    expect(screen.getByRole('heading', { level: 4, name: 'Contact settings' })).toBeTruthy()
    await screen.findByLabelText('Support email')
    expect(screen.getAllByRole('heading', { level: 4, name: 'Contact settings' })).toHaveLength(1)
    loadingView.unmount()

    server.use(
      http.get('*/admin/settings/contact', () =>
        HttpResponse.json(
          { error: { code: 'contact_unavailable', message: 'Unavailable' } },
          { status: 503 }
        )
      )
    )
    renderPage()
    expect(await screen.findByText('Form details could not be loaded')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 4, name: 'Contact settings' })).toBeTruthy()
  })

  it('aligns settings cards with the fixed actions and leaves email visibility to the public switches', async () => {
    const { container } = renderPage()
    await screen.findByLabelText('Support email')
    for (const [email, visibility] of [
      ['Support email', 'Show support email publicly'],
      ['Privacy contact email', 'Show privacy email publicly'],
    ]) {
      const emailGroup = screen.getByLabelText(email).closest('.ant-form-item')?.parentElement
      expect(emailGroup?.contains(screen.getByRole('switch', { name: visibility }))).toBe(true)
    }
    expect(screen.queryByLabelText('Time zone')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Add service hours' }))
    const hoursSection = screen.getByText('Service hours', { exact: true }).closest('.ant-card')
    expect(hoursSection?.contains(screen.getByLabelText('Time zone'))).toBe(true)
    expect(hoursSection?.contains(screen.getByLabelText('Start weekday'))).toBe(true)
    expect(hoursSection?.querySelector('.ant-card')).toBeNull()
    expect(hoursSection?.contains(screen.getByLabelText('Public phone'))).toBe(false)

    const pageRoot = container.querySelector('.space-y-4.pb-20')
    expect(pageRoot?.className).not.toContain('max-w-5xl')
    expect(pageRoot?.className).not.toContain('mx-auto')

    const cardBodyClassName = (title: string) =>
      screen.getByText(title).closest('.ant-card')?.querySelector('.ant-card-body')?.className

    expect(cardBodyClassName('Contact channels')).toContain('max-w-[800px]')
    expect(cardBodyClassName('Contact channels')).toContain('admin-form-content-align')
    expect(cardBodyClassName('Physical locations')).toContain('max-w-[800px]')
    expect(cardBodyClassName('Physical locations')).toContain('admin-form-content-align')
    expect(cardBodyClassName('Social links')).toContain('max-w-[800px]')
    expect(cardBodyClassName('Social links')).toContain('admin-form-content-align')
    const cardBodies = container.querySelectorAll('.ant-card > .ant-card-body')
    const finalCardBodyClassName = cardBodies[cardBodies.length - 1]?.className
    expect(finalCardBodyClassName).toContain('max-w-[800px]')
    expect(finalCardBodyClassName).toContain('admin-form-content-align')
    expect(container.querySelectorAll('[class~="md:grid-cols-2"]')).toHaveLength(0)
    expect(container.querySelector('.ax-fixed-toolbar')).toBeTruthy()
  })

  it('preserves a draft when reset is cancelled and restores saved values when confirmed', async () => {
    renderPage()
    const supportEmail = await screen.findByLabelText('Support email')
    fireEvent.change(supportEmail, { target: { value: 'draft@example.com' } })

    fireEvent.click(screen.getByRole('button', { name: 'Reset changes' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect((supportEmail as HTMLInputElement).value).toBe('draft@example.com')

    fireEvent.click(screen.getByRole('button', { name: 'Reset changes' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    expect((supportEmail as HTMLInputElement).value).toBe('support@example.com')
    expect(submitted).toHaveLength(0)
  })

  it('focuses the first invalid dynamic field without submitting', async () => {
    renderPage()
    await screen.findByLabelText('Support email')
    fireEvent.click(screen.getByRole('button', { name: 'Add location' }))
    const drawer = await screen.findByRole('dialog', { name: 'New location' })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }))

    const firstInvalidField = screen.getByLabelText('Location name')
    await waitFor(() => expect(document.activeElement).toBe(firstInvalidField))
    expect(submitted).toHaveLength(0)
  })

  it('saves structured hours and fixed social data without an operator reason', async () => {
    renderPage()
    await screen.findByLabelText('Support email')
    fireEvent.click(screen.getByRole('switch', { name: 'Show support email publicly' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add location' }))
    fireEvent.change(screen.getByLabelText('Location name'), { target: { value: 'Studio' } })
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Shanghai' } })
    fireEvent.change(screen.getByLabelText('Postal address'), {
      target: { value: '123 Test Road' },
    })
    await confirmLocationDraft()
    expect(submitted).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Add service hours' }))
    await screen.findByLabelText('Start weekday')
    const timeZone = screen.getByLabelText('Time zone')
    fireEvent.mouseDown(timeZone)
    fireEvent.change(timeZone, { target: { value: 'Asia/Shanghai' } })
    fireEvent.click(
      await screen.findByText('Asia/Shanghai', { selector: '.ant-select-item-option-content' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Add social link' }))
    fireEvent.mouseDown(screen.getByLabelText('Platform'))
    fireEvent.click(await screen.findByText('Instagram'))
    fireEvent.change(screen.getByLabelText('Destination URL'), {
      target: { value: 'https://instagram.com/shop' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save contact settings' }))
    await waitFor(() => expect(submitted).toHaveLength(1))
    expect(submitted[0]).toEqual({
      supportEmail: 'support@example.com',
      privacyContactEmail: 'privacy@example.com',
      expectedLaunchVersion: 'launch-v1',
      expectedProfileVersion: null,
      profile: {
        publishSupportEmail: true,
        publishPrivacyEmail: false,
        publicPhone: null,
        serviceHours: {
          kind: 'weekly',
          ranges: [
            {
              id: expect.stringMatching(/^[0-9a-f-]{36}$/),
              startDay: 'monday',
              endDay: 'friday',
              startTime: '09:00',
              endTime: '18:00',
            },
          ],
        },
        timeZone: 'Asia/Shanghai',
        locations: [
          {
            id: expect.stringMatching(/^[0-9a-f-]{36}$/),
            name: 'Studio',
            city: 'Shanghai',
            address: '123 Test Road',
            visible: false,
            phone: null,
            email: null,
            mapUrl: null,
          },
        ],
        socials: [
          {
            id: expect.stringMatching(/^[0-9a-f-]{36}$/),
            platform: 'instagram',
            label: 'Instagram',
            url: 'https://instagram.com/shop',
            visible: false,
          },
        ],
      },
    })
    expect(submitted[0]).not.toHaveProperty('reason')
    expect(screen.queryByLabelText('Link label')).toBeNull()
    expect(screen.queryByLabelText('Change reason')).toBeNull()
  })

  it('keeps stale edits visible and offers an explicit reload; readonly users cannot save', async () => {
    conflict = true
    renderPage()
    await screen.findByLabelText('Support email')
    fireEvent.change(screen.getByLabelText('Support email'), {
      target: { value: 'changed@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save contact settings' }))
    expect(
      await screen.findByText('Contact settings changed since you opened this page.')
    ).toBeTruthy()
    expect((screen.getByLabelText('Support email') as HTMLInputElement).value).toBe(
      'changed@example.com'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Compare current values' }))
    expect(await screen.findByText('Current saved contact values')).toBeTruthy()
    expect((screen.getByLabelText('Support email') as HTMLInputElement).value).toBe(
      'changed@example.com'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Replace my edits with current values' }))
    await waitFor(() =>
      expect((screen.getByLabelText('Support email') as HTMLInputElement).value).toBe(
        'support@example.com'
      )
    )
  })

  it('reorders and removes rows without discarding the remaining unsaved values', async () => {
    renderPage()
    await screen.findByLabelText('Support email')
    await addLocationDraft('North')
    await addLocationDraft('South')
    fireEvent.click(screen.getAllByRole('button', { name: 'Move up' })[1]!)
    expect(
      screen.getByText('South').compareDocumentPosition(screen.getByText('North')) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove location' })[1]!)
    expect(screen.queryByText('North')).toBeNull()
    expect(screen.getByText('South')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add social link' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add social link' }))
    const urls = screen.getAllByLabelText('Destination URL')
    fireEvent.change(urls[0]!, { target: { value: 'https://facebook.com/shop' } })
    fireEvent.change(urls[1]!, { target: { value: 'https://dribbble.com/shop' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Move up' })[2]!)
    expect((screen.getAllByLabelText('Destination URL')[0] as HTMLInputElement).value).toBe(
      'https://dribbble.com/shop'
    )
  })

  it('renders a disabled bilingual read-only editor', async () => {
    renderPage(false, 'zh-CN')
    const email = await screen.findByLabelText('客服邮箱')
    expect((email as HTMLInputElement).disabled).toBe(true)
    expect(screen.queryByRole('button', { name: '保存联系方式' })).toBeNull()
    await act(async () => {
      fireEvent.submit(email.closest('form')!)
    })
    expect(submitted).toHaveLength(0)
  })
})
