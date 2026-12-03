import { expect, test } from '@playwright/test'
import type { StorefrontExperienceDraft } from '../src/services/storefront/api'
import { mockAdminSession } from './support'
import { editorContext, editorRelease } from '../../storefront/tests/fixtures/editor-context'

const draft = editorContext.draft

test('operator confirms one saved version, resumes publication and restores a previous version', async ({
  context,
  page,
}) => {
  const sequence: string[] = []
  let currentDraft: StorefrontExperienceDraft = structuredClone(draft)
  let previewPost: { body: string | null; url: string } | null = null
  let productionActivationCalls = 0

  const note = 'Reviewed the new storefront design'
  const identity = {
    catalogReleaseId: 'release-fashion-e2e',
    experienceSnapshotId: 'snapshot-approved-e2e',
    experienceVersion: 2,
    themeId: 'fashion-store',
    themeVersion: draft.themeVersion,
    snapshotDigest: 'd'.repeat(64),
    contactVersion: 'b'.repeat(64),
    catalogManifestDigest: 'a'.repeat(64),
    catalogSourceDigest: null,
    platformContractVersion: '1.0.0',
  }
  let approved = false
  let previewStatus = 'building'
  let delivery = ''
  let restorationStatus = ''
  const old = {
    id: 'old',
    environment: 'staging',
    operation: 'publish',
    status: 'succeeded',
    receipt: {},
    createdAt: draft.createdAt,
    reason: 'Previous design',
    identity: { ...identity, experienceSnapshotId: 'old-design' },
  }
  const publication = () => ({
    ...old,
    id: delivery === 'failed' ? 'failed-attempt' : 'new',
    identity,
    failureCode: delivery === 'failed' ? 'build_hook_failed' : null,
    reason: note,
    status: delivery,
    receipt: delivery === 'succeeded' ? { identity } : null,
  })
  const restoredPublication = () => ({
    ...old,
    id: 'restoration',
    operation: 'rollback',
    reason: 'Return to previous design',
    status: restorationStatus,
    receipt: restorationStatus === 'succeeded' ? { identity: old.identity } : null,
  })
  await page.addInitScript(() => {
    window.localStorage.setItem('shoppp.admin.locale', 'en-US')
  })
  await mockAdminSession(page)

  await page.route('**/admin/storefront-editor/sessions/**', (route) =>
    route.fulfill({
      json: { data: { ...editorContext, draft: currentDraft, dataSource: 'store' } },
    })
  )
  await page.route('**/admin/storefront-experiences/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname.endsWith('/editor-definition')) {
      return route.fulfill({
        json: { data: { draft: currentDraft, package: editorContext.package, upgradeTargets: [] } },
      })
    }
    if (url.pathname.endsWith('/preview-context'))
      return route.fulfill({
        json: {
          data: sequence.includes('preview')
            ? {
                snapshot: { id: 'snapshot-preview-e2e' },
                build: { id: 'preview-build-e2e', status: previewStatus },
              }
            : null,
        },
      })
    if (url.pathname.endsWith('/builds/preview-build-e2e'))
      return route.fulfill({ json: { data: { id: 'preview-build-e2e', status: previewStatus } } })
    if (url.pathname.endsWith('/publication-context'))
      return route.fulfill({
        json: {
          data: {
            environment: 'staging',
            approval: approved
              ? {
                  id: identity.experienceSnapshotId,
                  identity,
                  sourceDraftId: draft.id,
                  sourceDraftVersion: 2,
                }
              : null,
            active: {
              publication:
                restorationStatus === 'succeeded'
                  ? restoredPublication()
                  : delivery === 'succeeded'
                    ? publication()
                    : old,
              verification: 'verified',
            },
            publications: [
              ...(restorationStatus ? [restoredPublication()] : []),
              ...(delivery ? [publication()] : []),
              old,
            ],
          },
        },
      })
    if (url.pathname.endsWith('/catalog-releases/release-fashion-e2e'))
      return route.fulfill({
        json: { data: { id: 'release-fashion-e2e', products: [], collections: [] } },
      })
    if (url.pathname.endsWith('/catalog-releases') && request.method() === 'GET') {
      await route.fulfill({
        contentType: 'application/json',
        json: {
          data: [
            {
              approvedAt: '2026-07-30T00:00:00.000Z',
              collections: [],
              deployedAt: '2026-07-30T00:00:00.000Z',
              environment: 'staging',
              id: 'release-fashion-e2e',
              products: [
                {
                  id: 'product-stable-e2e',
                  kind: 'product',
                  name: 'Stable product',
                  slug: 'stable-product',
                },
              ],
              status: 'deployed',
            },
          ],
        },
      })
      return
    }
    if (url.pathname.endsWith('/editor-sessions')) {
      expect(request.postDataJSON()).toEqual({})
      await route.fulfill({
        json: {
          data: {
            id: editorContext.id,
            nonce: editorContext.nonce,
            expiresAt: editorContext.expiresAt,
            store: {
              hasStoreIdentity: true,
              menus: [],
              resources: editorRelease.products.map((product) => ({
                id: product.id,
                kind: 'product',
                label: product.name,
                path: '/products/' + product.slug,
              })),
            },
          },
        },
      })
      return
    }
    if (url.pathname.endsWith('/media') && request.method() === 'GET') {
      await route.fulfill({ contentType: 'application/json', json: { data: [] } })
      return
    }
    if (url.pathname.endsWith(`/drafts/${draft.id}/operator-run`) && request.method() === 'GET') {
      await route.fulfill({ contentType: 'application/json', json: { data: null } })
      return
    }
    if (url.pathname.endsWith(`/drafts/${draft.id}`) && request.method() === 'GET') {
      await route.fulfill({ contentType: 'application/json', json: { data: currentDraft } })
      return
    }
    if (url.pathname.endsWith(`/drafts/${draft.id}`) && request.method() === 'PUT') {
      sequence.push('save')
      const body = request.postDataJSON()
      expect(body.expectedVersion).toBe(1)
      currentDraft = { ...currentDraft, overrides: body.overrides, version: 2 }
      await route.fulfill({ contentType: 'application/json', json: { data: currentDraft } })
      return
    }
    if (url.pathname.endsWith('/validate')) {
      sequence.push('validate')
      expect(request.postDataJSON().expectedVersion).toBe(2)
      expect(request.postDataJSON().catalogReleaseId).toBe('release-fashion-e2e')
      currentDraft.validations = [
        {
          catalogReleaseId: 'release-fashion-e2e',
          createdAt: draft.createdAt,
          draftVersion: 2,
          id: 'validation-fashion-e2e',
          issues: [],
          status: 'valid',
          validatedBy: 'theme-admin',
        },
      ]
      await route.fulfill({
        contentType: 'application/json',
        json: {
          data: {
            catalogReleaseId: 'release-fashion-e2e',
            createdAt: '2026-07-30T00:01:00.000Z',
            draftVersion: 2,
            id: 'validation-fashion-e2e',
            issues: [],
            status: 'valid',
            validatedBy: 'theme-admin',
          },
        },
      })
      return
    }
    if (url.pathname.endsWith('/preview')) {
      sequence.push('preview')
      expect(request.postDataJSON().expectedVersion).toBe(2)
      expect(request.postDataJSON().catalogReleaseId).toBe('release-fashion-e2e')
      await route.fulfill({
        contentType: 'application/json',
        status: 202,
        json: {
          data: {
            build: {
              artifactDigest: 'a'.repeat(64),
              artifactPrefix: `snapshots/snapshot-preview-e2e/release-fashion-e2e/${'a'.repeat(64)}`,
              attempt: 1,
              cleanedAt: null,
              completedAt: '2026-07-30T00:02:00.000Z',
              correlationId: 'build-e2e',
              createdAt: '2026-07-30T00:01:00.000Z',
              expiresAt: '2099-07-30T00:00:00.000Z',
              failureCode: null,
              id: 'preview-build-e2e',
              inputIdentity: {
                catalogReleaseId: 'release-fashion-e2e',
                experienceSnapshotId: 'snapshot-preview-e2e',
                experienceVersion: 2,
                platformContractVersion: '1.0.0',
                themeId: 'fashion-store',
                themeVersion: draft.themeVersion,
              },
              snapshotId: 'snapshot-preview-e2e',
              status: previewStatus,
              updatedAt: '2026-07-30T00:02:00.000Z',
            },
            snapshot: {
              approvedAt: null,
              approvedBy: null,
              configurationSchemaVersion: draft.configurationSchemaVersion,
              contentDigest: 'c'.repeat(64),
              createdAt: '2026-07-30T00:01:00.000Z',
              createdBy: 'theme-admin',
              experienceId: draft.experienceId,
              id: 'snapshot-preview-e2e',
              kind: 'preview',
              sourceDraftId: draft.id,
              sourceDraftVersion: 2,
              sourceValidationId: 'validation-fashion-e2e',
              themeId: 'fashion-store',
              themeVersion: draft.themeVersion,
            },
          },
        },
      })
      return
    }
    if (url.pathname.endsWith('/grants')) {
      sequence.push('grant')
      expect(request.postDataJSON().catalogReleaseId).toBe('release-fashion-e2e')
      await route.fulfill({
        contentType: 'application/json',
        status: 201,
        json: {
          data: {
            expiresAt: '2099-07-30T00:00:00.000Z',
            grant: 'grant_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
            redeemUrl: 'https://preview.example.test/__preview/session',
            snapshotId: 'snapshot-preview-e2e',
          },
        },
      })
      return
    }
    if (url.pathname.endsWith('/approve')) {
      sequence.push('approve')
      approved = true
      expect(request.postDataJSON().reason).toBe(note)
      expect(request.postDataJSON()).toMatchObject({
        catalogReleaseId: 'release-fashion-e2e',
        confirm: true,
        expectedVersion: 2,
      })
      await route.fulfill({
        contentType: 'application/json',
        json: {
          data: {
            approvedAt: '2026-07-30T00:03:00.000Z',
            approvedBy: 'theme-admin',
            configurationSchemaVersion: draft.configurationSchemaVersion,
            contentDigest: 'd'.repeat(64),
            createdAt: '2026-07-30T00:03:00.000Z',
            createdBy: 'theme-admin',
            experienceId: draft.experienceId,
            id: 'snapshot-approved-e2e',
            kind: 'approved',
            sourceDraftId: draft.id,
            sourceDraftVersion: 2,
            sourceValidationId: 'validation-fashion-e2e',
            themeId: 'fashion-store',
            themeVersion: draft.themeVersion,
          },
        },
      })
      return
    }
    await route.abort()
  })
  await page.route('**/api/admin/storefront-publications', async (route) => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({
      draftId: draft.id,
      expectedVersion: 2,
      identity,
      expectedActivePublicationId: 'old',
      reason: note,
    })
    sequence.push('publish')
    delivery = sequence.filter((step) => step === 'publish').length === 1 ? 'failed' : 'queued'
    await route.fulfill({ status: 202, json: { data: publication() } })
  })
  await page.route('**/api/admin/storefront-publications/rollback', async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      targetPublicationId: 'old',
      expectedActivePublicationId: 'new',
      reason: 'Return to previous design',
    })
    sequence.push('rollback')
    restorationStatus = 'queued'
    await route.fulfill({ status: 202, json: { data: restoredPublication() } })
  })
  await page.route('**/storefront/activate**', async (route) => {
    productionActivationCalls += 1
    await route.abort()
  })
  await context.route('https://preview.example.test/__preview/session', async (route) => {
    previewPost = { body: route.request().postData(), url: route.request().url() }
    await route.fulfill({
      body: '<!doctype html><title>Private fixture preview</title>',
      contentType: 'text/html',
    })
  })

  await page.goto(`/storefront/themes/${draft.id}?from=setup-guide#preview`)
  await expect(page).toHaveURL(
    new RegExp(`/storefront/editor/${draft.id}\\?from=setup-guide#preview$`)
  )
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(page.locator('.ant-layout-sider')).toHaveCount(0)
  await page.locator('.ant-tree-title').getByText('Featured lounge', { exact: true }).click()
  const headline = page.getByRole('textbox', { name: 'Title', exact: true })
  await headline.fill('E2E headline')
  const topbar = page.getByRole('banner')
  await topbar.getByRole('button', { name: 'Back to section list', exact: true }).click()
  await expect(page.locator('.theme-editor-structure')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await topbar.getByRole('button', { name: 'Storefront design', exact: true }).click()
  await page.getByRole('button', { name: 'Keep editing' }).click()
  await expect(page.getByRole('dialog', { name: 'Discard unsaved design changes?' })).toBeHidden()
  await page
    .getByText('E2E headline', { exact: true })
    .and(page.locator('.theme-editor-row-name'))
    .click()
  await expect(headline).toHaveValue('E2E headline')
  await headline.press('Control+s')
  await expect(page.getByRole('button', { name: 'Save design' })).toBeDisabled()
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByText('Generating the preview. You can close this window.')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(topbar.getByText('Publishing', { exact: true })).toBeVisible()
  await page.reload()
  await expect(topbar.getByText('Publishing', { exact: true })).toBeVisible()
  previewStatus = 'deployed'
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByRole('button', { name: 'View preview' })).toBeEnabled()
  expect(sequence).toEqual(['save', 'validate', 'preview'])

  const popupPromise = context.waitForEvent('page')
  await page.getByRole('button', { name: 'View preview' }).click()
  const popup = await popupPromise
  await popup.waitForLoadState()
  expect(previewPost?.url).toBe('https://preview.example.test/__preview/session')
  expect(previewPost?.url).not.toContain('grant_')
  expect(previewPost?.body).toContain('grant_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789')

  await page.getByLabel('Publication reason (3–500 characters)').fill(note)
  await page.getByRole('button', { name: 'Confirm publication' }).click()
  await expect(page.getByRole('button', { name: 'Retry publication' })).toBeVisible()
  await expect(page.getByLabel('Publication reason (3–500 characters)')).toHaveValue(note)
  await page.getByRole('button', { name: 'Retry publication' }).click()
  await expect(
    page.getByText('The storefront is being published. You can close this window.')
  ).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await page.reload()
  await expect(topbar.getByText('Publishing', { exact: true })).toBeVisible()
  delivery = 'succeeded'
  await expect(topbar.getByText('Published', { exact: true })).toBeVisible()
  expect(sequence).toEqual([
    'save',
    'validate',
    'preview',
    'grant',
    'approve',
    'publish',
    'publish',
  ])
  await topbar.getByRole('button', { name: 'Design options' }).click()
  await page.getByRole('button', { name: 'Version history' }).click()
  await page.getByRole('button', { name: 'Restore this version' }).click()
  await page.getByLabel('Reason', { exact: true }).fill('Return to previous design')
  await page.getByRole('button', { name: 'Confirm rollback' }).click()
  await expect(page.getByText('Version restoration submitted')).toBeVisible()
  await page
    .getByRole('dialog', { name: 'Version history' })
    .getByRole('button', { name: 'Close' })
    .click()
  await expect(topbar.getByText('Publishing', { exact: true })).toBeVisible()
  restorationStatus = 'succeeded'
  await expect(topbar.getByText('Saved, unpublished', { exact: true })).toBeVisible()
  expect(sequence.at(-1)).toBe('rollback')
  expect(productionActivationCalls).toBe(0)
})
