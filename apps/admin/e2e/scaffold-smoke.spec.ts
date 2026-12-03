import { expect, test } from '@playwright/test'
import { normalizeAppBasePath } from '../src/shared/utils/normalize-app-base-path'
import { mockLoginRequired } from './support'

test('loads the administrator email and password login', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('shoppp.admin.locale', 'zh-CN')
  })
  await mockLoginRequired(page)
  const appBase = normalizeAppBasePath(process.env.PUBLIC_APP_BASE)
  await page.goto(`${appBase}/login`)

  await expect(page.getByText('登录 Shoppp 后台')).toBeVisible()
  await expect(page.getByLabel('邮箱')).toBeVisible()
  await expect(page.getByLabel('密码')).toBeVisible()
  await expect(page.getByRole('button', { name: /登\s*录/ })).toBeVisible()
})

test('retains the email while sign-in is pending and after rejected credentials', async ({
  page,
}) => {
  await mockLoginRequired(page)
  await page.addInitScript(() => localStorage.setItem('shoppp.admin.locale', 'en-US'))
  let settle!: () => void
  const pending = new Promise<void>((resolve) => {
    settle = resolve
  })
  await page.route('**/api/admin/auth/login', async (route) => {
    await pending
    await route.fulfill({
      status: 401,
      json: {
        error: {
          code: 'invalid_admin_credentials',
          message: 'The email or password is incorrect.',
        },
      },
    })
  })
  await page.goto(`${normalizeAppBasePath(process.env.PUBLIC_APP_BASE)}/login`)
  await page.getByLabel('Email').fill('employee@example.test')
  await page.getByLabel('Password', { exact: true }).fill('example rejected password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  try {
    await expect(page.getByLabel('Email')).toBeDisabled()
  } finally {
    settle()
  }
  await expect(page.getByText('The email or password is incorrect.')).toBeVisible()
  await expect(page.getByLabel('Email')).toHaveValue('employee@example.test')
  await expect(page.getByLabel('Password', { exact: true })).toBeEnabled()
})

test('keeps a completed activation visible if the session cannot be loaded', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('shoppp.admin.locale', 'en-US'))
  let activated = false
  await page.route('**/api/admin/session', (route) =>
    route.fulfill({
      status: activated ? 503 : 401,
      json: { error: { code: activated ? 'unavailable' : 'admin_login_required' } },
    })
  )
  await page.route('**/api/admin/auth/activate', (route) => {
    activated = true
    return route.fulfill({
      json: {
        data: {
          environment: 'test',
          identityId: 'activated-employee',
          displayName: 'Employee',
          email: 'employee@example.test',
          principalKind: 'human',
          permissions: ['catalog.read'],
          role: {
            id: 'catalog-role',
            key: 'operator',
            name: 'Operator',
            enabled: true,
            protected: false,
            system: false,
            version: 1,
          },
        },
      },
    })
  })
  await page.goto(
    `${normalizeAppBasePath(process.env.PUBLIC_APP_BASE)}/activate?token=invitation-fixture`
  )
  await page.getByLabel('Set password').fill('example new password')
  await page.getByLabel('Confirm password').fill('example new password')
  const refreshed = page.waitForResponse(
    (response) => response.url().endsWith('/api/admin/session') && response.status() === 503
  )
  await page.getByRole('button', { name: 'Activate account' }).click()
  await refreshed
  await expect(page.getByText('Account activated. You can now sign in.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Activate account' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Back to sign in' }).click()
  await expect(page).toHaveURL(/\/login$/)
})
