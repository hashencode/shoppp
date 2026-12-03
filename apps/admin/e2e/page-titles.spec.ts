import { ADMIN_PERMISSION_KEYS, type AdminRole, type AdminUser } from '@shoppp/contracts'
import { expect, test, type Page } from '@playwright/test'
import { editorContext } from '../../storefront/tests/fixtures/editor-context'
import { baseDetail } from './order-fixture'
import { pageTitleCases } from './page-title-cases'
import { mockAdminSession } from './support'

async function mockTitleRecords(page: Page) {
  const role: AdminRole = {
    description: 'Support staff',
    enabled: true,
    id: 'title-role',
    key: 'support',
    name: 'Support',
    permissions: [],
    protected: false,
    system: false,
    version: 1,
  }
  const date = '2026-07-30T00:00:00.000Z'
  const user: AdminUser = {
    id: 'title-user',
    displayName: 'Staff member',
    email: 'staff@example.test',
    status: 'active',
    role,
    createdAt: date,
    updatedAt: date,
    version: 1,
  }
  const emptyList = { data: [], meta: { page: 1, pageSize: 20, total: 0, nextCursor: null } }
  const directory = { page: 1, pageSize: 20, total: 1 }
  const responses: Record<string, unknown> = {
    '/audit': emptyList,
    '/catalog/products': emptyList,
    '/catalog/collections': emptyList,
    '/content/pages': emptyList,
    '/content/articles': emptyList,
    '/settings/store-identity': { data: null },
    '/iam/users': { data: { ...directory, items: [user] } },
    '/iam/invitations': { data: { ...directory, items: [], total: 0 } },
    '/iam/roles': { data: { ...directory, items: [role] } },
    '/iam/users/title-user': { data: user },
    '/iam/roles/title-role': { data: role },
    '/orders/ORD-TITLE': { data: baseDetail('ORD-TITLE') },
    '/storefront-experiences/drafts/draft-editor/editor-definition': {
      data: { draft: editorContext.draft, package: editorContext.package, upgradeTargets: [] },
    },
    '/storefront-experiences/drafts/draft-editor/operator-run': { data: null },
  }
  await page.route('**/api/admin/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/admin', '')
    if (Object.hasOwn(responses, path)) await route.fulfill({ json: responses[path] })
    else await route.fallback()
  })
  await mockAdminSession(
    page,
    ADMIN_PERMISSION_KEYS.filter((key) => key !== 'themes.preview')
  )
}

for (const locale of ['en-US', 'zh-CN'] as const) {
  test(`renders route and mode-specific page headings in ${locale}`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.addInitScript((lang) => localStorage.setItem('shoppp.admin.locale', lang), locale)
    await mockTitleRecords(page)
    const language = locale === 'en-US' ? 0 : 1
    for (const item of pageTitleCases) {
      await test.step(item.route, async () => {
        await page.goto(item.destination ?? item.route)
        const heading = item.heading[language]
        await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
        if (item.route === '/storefront/editor/:draftId') {
          await expect(page.locator('.ant-breadcrumb')).toHaveCount(0)
          await page
            .getByRole('button', {
              name: locale === 'en-US' ? 'Header and footer' : '页眉与页脚',
              exact: true,
            })
            .click()
          await expect(
            page.getByRole('heading', {
              name: locale === 'en-US' ? 'Back to section list' : '返回区块列表',
              exact: true,
            })
          ).toBeVisible()
        } else {
          await expect(page.locator('.ant-breadcrumb li').last()).toHaveText(
            (item.breadcrumb ?? item.heading)[language]
          )
        }
        if (item.menu) await expect(page.locator('.ant-menu-item-selected')).toHaveText(heading)
      })
    }
  })
}
