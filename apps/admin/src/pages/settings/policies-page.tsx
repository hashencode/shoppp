import { Alert, Button, Table, Tag } from 'antd'
import React, { useCallback, useRef } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import {
  fetchPolicies,
  type PolicyAuthorityView,
  type PolicyListPage,
} from '../../services/platform/api'
import { ListRowActions } from '../../shared/components/list-row-actions'
import { useI18n } from '../../shared/contexts/i18n-context'
import { localizeApiError } from '../../shared/i18n/api-error'
import { StandardListPageRecipe, type StandardListPageSpec } from '../../shared/template-kit/list'
import { useListRefreshChannel } from '../../shared/template-kit/hooks'
import { openAppPathInNewWindow } from '../../shared/utils/app-base'
import { PolicyReviewDrawer } from './policy-review-drawer'
import { policyFormPath, policyRefreshChannel } from './policy-navigation'

void React

type DisplayedPolicies = PolicyListPage & { pageCount: number }

const selectItems = (response: DisplayedPolicies | null) => response?.items ?? []

export const PoliciesPage = () => {
  const { t } = useI18n()
  const { role, permissions } = useAuth()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { publishRefresh } = useListRefreshChannel(policyRefreshChannel)
  const reviewId = params.get('review')
  const version = params.has('version') ? Number(params.get('version')) : undefined
  const fromGuide = params.get('from') === 'setup-guide'
  const canRead = hasPermission(role, 'policies.read', permissions)
  const canWrite = hasPermission(role, 'policies.write', permissions)
  const nextPage = useRef<DisplayedPolicies | null>(null)
  const displayed = useRef<DisplayedPolicies | null>(null)

  const request = useCallback(async () => {
    const previous = nextPage.current
    if (previous) {
      const next = await fetchPolicies(previous.nextCursor ?? undefined)
      return {
        ...next,
        items: [...previous.items, ...next.items],
        pageCount: previous.pageCount + 1,
      }
    }
    const count = displayed.current?.pageCount ?? 1
    const first = await fetchPolicies()
    const page = { ...first, pageCount: 1 }
    while (page.pageCount < count && page.nextCursor) {
      const next = await fetchPolicies(page.nextCursor)
      page.items.push(...next.items)
      page.nextCursor = next.nextCursor
      page.pageCount++
    }
    return page
  }, [])
  const acceptPage = useCallback((page: DisplayedPolicies) => {
    displayed.current = page
    nextPage.current = null
    return page
  }, [])

  const spec: StandardListPageSpec<
    Record<string, never>,
    object,
    DisplayedPolicies,
    PolicyAuthorityView,
    ApiError
  > = {
    pageTitle: t('Policies'),
    tableId: 'settings-policies',
    initialFilters: {},
    toFilters: () => ({}),
    filterFields: [],
    request,
    selectItems,
    transformResponse: acceptPage,
    mapError: (cause) => {
      const error = normalizeApiError(cause)
      return { ...error, message: localizeApiError(error, t) }
    },
    refreshChannel: policyRefreshChannel,
    stateCopy: {
      emptyTitle: t('No policies saved'),
      emptyDescription: t('No policies saved'),
      emptyActionLabel: t('Reload'),
      loadingTitle: t('Loading policies…'),
      errorTitle: t('Policies could not be loaded'),
    },
    createAction: { label: t('New policy'), permission: 'policies.write' },
    openFormPage: (mode, id) => openAppPathInNewWindow(policyFormPath(mode, fromGuide, id)),
    buildColumns: ({ resolveActionColumnLayout }) => {
      const layout = resolveActionColumnLayout([[92], [92, 58]])
      return [
        { key: 'title', dataIndex: 'title', title: t('Title'), width: 240 },
        { key: 'kind', title: t('Policy type'), render: (_, row) => t(row.kind), width: 140 },
        {
          key: 'status',
          title: t('Status'),
          render: (_, row) => <Tag>{t(row.status)}</Tag>,
          width: 120,
        },
        { key: 'date', dataIndex: 'effectiveDate', title: t('Effective date'), width: 150 },
        { key: 'version', dataIndex: 'version', title: t('Version'), width: 100 },
        {
          key: 'actions',
          title: t('Actions'),
          width: layout.columnWidth,
          render: (_, row) => (
            <ListRowActions
              layoutMode={layout.mode}
              maxRowContentWidth={layout.maxRowContentWidth}
              actions={[
                {
                  key: 'review',
                  label: t('Review policy'),
                  contentWidth: 92,
                  onClick: () => {
                    if (reviewId) return
                    const next = new URLSearchParams(params)
                    next.set('review', row.id)
                    next.set('version', String(row.version))
                    setParams(next, {
                      state: { policyReviewFromList: true },
                      preventScrollReset: true,
                    })
                  },
                },
                {
                  key: 'edit',
                  label: t('Edit'),
                  visible: canWrite,
                  contentWidth: 58,
                  href: policyFormPath('modify', fromGuide, row.id),
                  target: '_blank',
                  rel: 'noopener noreferrer',
                },
              ]}
            />
          ),
        },
      ]
    },
    buildTableNode: ({ columns, dataSource, loading, tableClassName, tableSize, reload }) => (
      <>
        <Table<PolicyAuthorityView>
          rowKey="id"
          size={tableSize}
          className={tableClassName}
          columns={columns}
          dataSource={dataSource}
          loading={loading}
          pagination={false}
        />
        {displayed.current?.nextCursor && (
          <Button
            disabled={loading}
            onClick={() => {
              nextPage.current = displayed.current
              void reload()
            }}
          >
            {t('Load more policies')}
          </Button>
        )}
      </>
    ),
  }
  return canRead ? (
    <>
      <StandardListPageRecipe spec={spec} />
      {reviewId && (
        <PolicyReviewDrawer
          key={JSON.stringify([reviewId, params.get('version')])}
          id={reviewId}
          version={version}
          onVersionChange={(value) => {
            const next = new URLSearchParams(params)
            if (value === undefined) next.delete('version')
            else next.set('version', String(value))
            setParams(next, { replace: true, state: location.state, preventScrollReset: true })
          }}
          onClose={() => {
            if (location.state?.policyReviewFromList) {
              void navigate(-1)
              return
            }
            const next = new URLSearchParams(params)
            next.delete('review')
            next.delete('version')
            setParams(next, { replace: true, preventScrollReset: true })
          }}
          refreshList={() => {
            nextPage.current = null
            publishRefresh()
          }}
        />
      )}
    </>
  ) : (
    <Alert type="error" title={t('Access denied')} />
  )
}
