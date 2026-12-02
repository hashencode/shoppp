import React, { useCallback, useMemo } from 'react'
import { Button, Table, Tag } from 'antd'
import dayjs from 'dayjs'

import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import {
  contentRefreshChannel,
  fetchContentList,
  type ContentArticleRecord,
  type ContentKind,
  type ContentPageRecord,
} from '../../services/content/api'
import { ListRowActions } from '../../shared/components/list-row-actions'
import { useI18n } from '../../shared/contexts/i18n-context'
import { localizeApiError } from '../../shared/i18n/api-error'
import {
  StandardListPageRecipe,
  type StandardListPageSpec,
  type TemplateListFilterField,
} from '../../shared/template-kit/list'

void React

type ContentRecord = ContentPageRecord | ContentArticleRecord
type SearchValues = { query?: string; status?: ContentRecord['status'] }
type Filters = SearchValues & { page?: number; pageSize?: number }
type Response = { data: ContentRecord[]; total: number }

const buildRequestFilters = ({
  current,
  filters,
  pageSize,
}: {
  current: number
  filters: SearchValues
  pageSize: number
}): Filters => ({ ...filters, page: current, pageSize })

const toFilters = (values: SearchValues): Filters => ({
  query: values.query?.trim() || undefined,
  status: values.status,
})

const statusColor: Record<ContentRecord['status'], string> = {
  archived: 'warning',
  draft: 'default',
  published: 'success',
}
const statusLabel: Record<ContentRecord['status'], 'Archived' | 'Draft' | 'Published'> = {
  archived: 'Archived',
  draft: 'Draft',
  published: 'Published',
}

const ContentList = ({ kind }: { kind: ContentKind }) => {
  const { t } = useI18n()
  const { permissions, role } = useAuth()
  const canWrite = hasPermission(role, 'content.write', permissions)
  const canPublish = hasPermission(role, 'content.publish', permissions)
  const label = kind === 'page' ? t('Pages') : t('Articles')
  const formRoute = `/content/${kind === 'page' ? 'pages' : 'articles'}/form`
  const fields = useMemo<TemplateListFilterField<SearchValues>[]>(
    () => [
      {
        inputProps: { maxLength: 160, placeholder: t('Search title or URL suffix') },
        label: t('Content'),
        name: 'query',
        type: 'input',
      },
      {
        label: t('Status'),
        name: 'status',
        options: (['draft', 'published', 'archived'] as const).map((value) => ({
          label: t(statusLabel[value]),
          value,
        })),
        selectProps: { allowClear: true, placeholder: t('All statuses') },
        type: 'select',
      },
    ],
    [t]
  )
  const request = useCallback((filters: Filters) => fetchContentList(kind, filters), [kind])
  const spec = useMemo<
    StandardListPageSpec<SearchValues, Filters, Response, ContentRecord, { message: string }>
  >(
    () => ({
      buildColumns: ({ openFormPage: open, resolveActionColumnLayout }) => {
        const ordinaryActions = canWrite ? [58, 58] : [58]
        const actionLayout = resolveActionColumnLayout(
          canPublish ? [ordinaryActions, [...ordinaryActions, 70]] : [ordinaryActions]
        )
        return [
          {
            dataIndex: 'title',
            key: 'title',
            title: t('Title'),
            width: 210,
            ellipsis: true,
            render: (title: string, record) => (
              <Button
                type="link"
                className="!block !max-w-full truncate !p-0"
                title={title}
                onClick={() => open('readonly', record.id)}
              >
                {title}
              </Button>
            ),
          },
          { dataIndex: 'slug', key: 'slug', title: t('URL suffix'), width: 160, ellipsis: true },
          {
            dataIndex: 'route',
            key: 'route',
            title: t('Storefront path'),
            width: 220,
            ellipsis: true,
          },
          {
            dataIndex: 'status',
            key: 'status',
            title: t('Status'),
            width: 100,
            render: (status: ContentRecord['status']) => (
              <Tag color={statusColor[status]}>{t(statusLabel[status])}</Tag>
            ),
          },
          {
            dataIndex: 'updatedAt',
            key: 'updatedAt',
            title: t('Updated'),
            width: 160,
            render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
          },
          {
            key: 'actions',
            title: t('Actions'),
            width: actionLayout.columnWidth,
            render: (_, record) => (
              <ListRowActions
                layoutMode={actionLayout.mode}
                maxRowContentWidth={actionLayout.maxRowContentWidth}
                actions={[
                  {
                    contentWidth: 58,
                    key: 'view',
                    label: t('View'),
                    onClick: () => open('readonly', record.id),
                  },
                  {
                    contentWidth: 58,
                    key: 'edit',
                    label: t('Edit'),
                    onClick: () => open('modify', record.id),
                    visible: canWrite,
                  },
                  {
                    contentWidth: 70,
                    key: 'publish',
                    label: t('Publish'),
                    onClick: () => open('readonly', record.id),
                    visible: canPublish && record.status === 'draft',
                  },
                ]}
              />
            ),
          },
        ]
      },
      buildRequestFilters,
      buildTableNode: ({
        columns,
        dataSource,
        loading,
        pagination,
        tableClassName,
        tableSize,
        virtualScroll,
      }) => (
        <Table<ContentRecord>
          className={tableClassName}
          columns={columns}
          dataSource={dataSource}
          loading={loading}
          pagination={pagination}
          rowKey="id"
          size={tableSize}
          virtual={virtualScroll.enabled}
          scroll={virtualScroll.enabled ? virtualScroll.scroll : { x: 'max-content' }}
        />
      ),
      cardTitle: label,
      createAction: {
        label: kind === 'page' ? t('New page') : t('New article'),
        permission: 'content.write',
      },
      filterFields: fields,
      formRoute,
      initialFilters: {},
      formatError: (error) => localizeApiError(error, t),
      refreshChannel: contentRefreshChannel(kind),
      pageTitle: label,
      pagination: { includeAllDataOption: false, maxPageSize: 100 },
      request,
      selectItems: (response) => response?.data ?? [],
      stateCopy: {
        loadingTitle: kind === 'page' ? t('Loading pages…') : t('Loading articles…'),
        emptyDescription:
          kind === 'page'
            ? t('No pages match these filters.')
            : t('No articles match these filters.'),
        partialTitle: t('Refresh failed. Showing previously loaded data.'),
        errorTitle: t('Content could not be loaded'),
      },
      tableId: `content-${kind}s`,
      toFilters,
    }),
    [canPublish, canWrite, fields, formRoute, kind, label, request, t]
  )
  return <StandardListPageRecipe spec={spec} />
}

export const ContentPagesListPage = () => <ContentList kind="page" />
export const ContentArticlesListPage = () => <ContentList kind="article" />
