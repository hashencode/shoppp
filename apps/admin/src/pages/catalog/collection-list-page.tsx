import React, { useCallback, useMemo, useState } from 'react'
import { Button, Space, Table, Tag } from 'antd'
import dayjs from 'dayjs'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { useLocalizedApiError } from '../../shared/i18n/api-error'
import { fetchCatalogCollections, type CatalogCollection } from '../../services/catalog/api'
import { ListRowActions } from '../../shared/components/list-row-actions'
import { useI18n } from '../../shared/contexts/i18n-context'
import {
  StandardListPageRecipe,
  type StandardListPageSpec,
  type TemplateListFilterField,
} from '../../shared/template-kit/list'

import { CollectionDetailsDrawer } from './collection-details-drawer'
import { openAppPathInNewWindow } from '../../shared/utils/app-base'
import {
  collectionFormPath,
  collectionRefreshChannel,
  productReturnPath,
} from './collection-navigation'

void React

type SearchValues = { query?: string; status?: CatalogCollection['status'] }
type RequestFilters = SearchValues & { page?: number; pageSize?: number; productId?: string }
type Response = { data: CatalogCollection[]; total: number }

const statusStyle: Record<CatalogCollection['status'], { color: string; label: string }> = {
  draft: { color: 'default', label: 'Draft' },
  published: { color: 'success', label: 'Published' },
  archived: { color: 'warning', label: 'Archived' },
}

export const CollectionListPage = () => {
  const { t } = useI18n()
  const localizeError = useLocalizedApiError()
  const { role, permissions } = useAuth()
  const [viewed, setViewed] = useState<CatalogCollection | null>(null)
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const handoffProductId = searchParams.get('handoffProductId') || undefined
  const showAll = searchParams.get('show') === 'all'
  const returnTo = productReturnPath(searchParams)
  const canWrite = hasPermission(role, 'catalog.write', permissions)
  const fields = useMemo<TemplateListFilterField<SearchValues>[]>(
    () => [
      {
        inputProps: { placeholder: t('Search name or slug') },
        label: t('Collection'),
        name: 'query',
        type: 'input',
      },
      {
        label: t('Status'),
        name: 'status',
        options: Object.entries(statusStyle).map(([value, item]) => ({
          label: t(item.label),
          value,
        })),
        selectProps: { allowClear: true, placeholder: t('All statuses') },
        type: 'select',
      },
    ],
    [t]
  )
  const openFormPage = useCallback(
    (mode: 'add' | 'modify' | 'readonly', id?: string) => {
      const path = collectionFormPath(mode, searchParams, id)
      if (handoffProductId || searchParams.get('from') === 'setup-guide') void navigate(path)
      else openAppPathInNewWindow(path)
    },
    [handoffProductId, navigate, searchParams]
  )
  const spec = useMemo<
    StandardListPageSpec<
      SearchValues,
      RequestFilters,
      Response,
      CatalogCollection,
      { message: string }
    >
  >(
    () => ({
      buildColumns: ({ openFormPage: open, resolveActionColumnLayout }) => {
        const actionLayout = resolveActionColumnLayout(canWrite ? [[58, 58]] : [[58]])
        return [
          {
            dataIndex: 'name',
            key: 'name',
            title: t('Collection'),
            width: 220,
            render: (value: string, record) => (
              <Button type="link" className="!p-0" onClick={() => setViewed(record)}>
                {value}
              </Button>
            ),
          },
          { dataIndex: 'slug', key: 'slug', title: t('URL suffix'), width: 210 },
          {
            key: 'products',
            title: t('Products'),
            width: 220,
            ellipsis: true,
            render: (_, record) =>
              record.products.length ? record.products.map(({ name }) => name).join(', ') : '—',
          },
          {
            dataIndex: 'status',
            key: 'status',
            title: t('Status'),
            width: 120,
            render: (status: CatalogCollection['status']) => (
              <Tag color={statusStyle[status]?.color}>
                {t(statusStyle[status]?.label ?? 'Unknown')}
              </Tag>
            ),
          },
          {
            dataIndex: 'updatedAt',
            key: 'updatedAt',
            title: t('Updated'),
            width: 180,
            render: (value: string) =>
              value && dayjs(value).isValid() ? dayjs(value).format('YYYY-MM-DD HH:mm') : '—',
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
                    onClick: () => setViewed(record),
                  },
                  {
                    contentWidth: 58,
                    key: 'edit',
                    label: t('Edit'),
                    onClick: () => open('modify', record.id),
                    visible: canWrite,
                  },
                ]}
              />
            ),
          },
        ]
      },
      buildRequestFilters: ({ filters, current, pageSize }) => ({
        ...filters,
        page: current,
        pageSize,
        productId: showAll ? undefined : handoffProductId,
      }),
      buildTableNode: ({ columns, dataSource, loading, pagination, tableClassName, tableSize }) => (
        <Table<CatalogCollection>
          className={tableClassName}
          columns={columns}
          dataSource={dataSource}
          loading={loading}
          pagination={pagination}
          rowKey="id"
          size={tableSize}
        />
      ),
      cardTitle:
        handoffProductId && !showAll ? t('Collections containing this Product') : t('Collections'),
      refreshChannel: collectionRefreshChannel,
      createAction: { label: t('New collection'), permission: 'catalog.write' },
      filterFields: fields,
      formRoute: '/catalog/collections/form',
      initialFilters: {},
      mapError: (error) => ({
        get message() {
          return localizeError(error)
        },
      }),
      openFormPage,
      pageTitle: t('Product collections'),
      pagination: { includeAllDataOption: false, maxPageSize: 100 },
      request: fetchCatalogCollections,
      renderBeforeFilter: handoffProductId ? (
        <Space wrap>
          {returnTo && <Button onClick={() => navigate(returnTo)}>{t('Back to product')}</Button>}
          <Button
            onClick={() => {
              const params = new URLSearchParams(searchParams)
              if (showAll) params.delete('show')
              else params.set('show', 'all')
              void navigate(`/catalog/collections?${params}`, { replace: true })
            }}
          >
            {t(showAll ? 'Show matching Collections' : 'Show all Collections')}
          </Button>
        </Space>
      ) : undefined,
      selectItems: (response) => response?.data ?? [],
      stateCopy: {
        loadingTitle: t('Loading collections…'),
        partialTitle: t('Collections could not be refreshed'),
        emptyDescription: canWrite
          ? t('Reset the filters or create the first Collection.')
          : t('Reset the filters and search again.'),
        emptyTitle: t('No Collections match these filters'),
        errorTitle: t('Collections could not be loaded'),
      },
      tableId: 'catalog-collections',
      toFilters: (values) => ({
        productId: showAll ? undefined : handoffProductId,
        query: values.query?.trim() || undefined,
        status: values.status,
      }),
    }),
    [
      canWrite,
      fields,
      handoffProductId,
      localizeError,
      navigate,
      openFormPage,
      returnTo,
      searchParams,
      showAll,
      t,
    ]
  )
  return (
    <>
      <StandardListPageRecipe spec={spec} />
      <CollectionDetailsDrawer
        collection={viewed}
        status={viewed && <Tag color={statusStyle[viewed.status]?.color}>{t(statusStyle[viewed.status]?.label ?? 'Unknown')}</Tag>}
        onClose={() => setViewed(null)}
      />
    </>
  )
}
