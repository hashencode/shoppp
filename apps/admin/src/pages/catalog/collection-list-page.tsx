import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Button, Table, Tag } from 'antd'
import dayjs from 'dayjs'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import { fetchCatalogCollections, type CatalogCollection } from '../../services/catalog/api'
import { ListRowActions } from '../../shared/components/list-row-actions'
import { useI18n } from '../../shared/contexts/i18n-context'
import {
  StandardListPageRecipe,
  type StandardListPageSpec,
  type TemplateListFilterField,
} from '../../shared/template-kit/list'

import { CollectionFormPage } from './collection-form-page'

const CollectionReloadCapture = ({
  reload,
  capture,
}: {
  reload: () => Promise<void>
  capture: React.Dispatch<React.SetStateAction<(() => Promise<void>) | null>>
}) => {
  useEffect(() => capture(() => reload), [capture, reload])
  return null
}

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
  const [editorSearch, setEditorSearch] = useState<string | null>(null)
  const [reload, setReload] = useState<(() => Promise<void>) | null>(null)
  const { role, permissions } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const handoffProductId = searchParams.get('handoffProductId') || undefined
  const showAll = searchParams.get('show') === 'all'
  const returnTo = searchParams.get('returnTo') || undefined
  const canWrite = hasPermission(role, 'catalog.write', permissions)
  const canPublish = hasPermission(role, 'catalog.publish', permissions)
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
      const params = new URLSearchParams({ mode })
      if (id) params.set('id', id)
      if (handoffProductId) params.set('handoffProductId', handoffProductId)
      if (returnTo) params.set('returnTo', returnTo)
      setEditorSearch((current) => current ?? params.toString())
    },
    [handoffProductId, returnTo]
  )
  const spec = useMemo<
    StandardListPageSpec<SearchValues, RequestFilters, Response, CatalogCollection, ApiError>
  >(
    () => ({
      buildColumns: ({ openFormPage: open, resolveActionColumnLayout }) => {
        const actionLayout = resolveActionColumnLayout([[58], [58, 58], [58, 58, 70]])
        return [
          {
            dataIndex: 'name',
            key: 'name',
            title: t('Collection'),
            width: 220,
            render: (value: string, record) => (
              <Button type="link" className="!p-0" onClick={() => open('readonly', record.id)}>
                {value}
              </Button>
            ),
          },
          { dataIndex: 'slug', key: 'slug', title: t('Slug'), width: 210 },
          {
            key: 'products',
            title: t('Products'),
            width: 220,
            render: (_, record) =>
              record.products.length ? record.products.map(({ name }) => name).join(', ') : '—',
          },
          {
            dataIndex: 'status',
            key: 'status',
            title: t('Status'),
            width: 120,
            render: (status: CatalogCollection['status']) => (
              <Tag color={statusStyle[status].color}>{t(statusStyle[status].label)}</Tag>
            ),
          },
          {
            dataIndex: 'updatedAt',
            key: 'updatedAt',
            title: t('Updated'),
            width: 180,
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
                    onClick: () => open('modify', record.id),
                    visible: canWrite && canPublish && record.status === 'draft',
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
      toolbarExtra: ({ reload }) => <CollectionReloadCapture reload={reload} capture={setReload} />,
      toolbarExtraVisible: false,
      createAction: { label: t('New collection'), permission: 'catalog.write' },
      filterFields: fields,
      formRoute: '/catalog/collections/form',
      initialFilters: {},
      mapError: normalizeApiError,
      openFormPage,
      pageTitle: t('Product collections'),
      pagination: { includeAllDataOption: false, maxPageSize: 100 },
      request: fetchCatalogCollections,
      renderBeforeFilter: handoffProductId ? (
        <Alert
          type="info"
          title={
            showAll
              ? t('Choose any Collection to add the selected Product')
              : t('Showing Collections that contain the selected Product')
          }
          action={
            <Button
              onClick={() => {
                const params = new URLSearchParams({ handoffProductId })
                if (returnTo) params.set('returnTo', returnTo)
                if (!showAll) params.set('show', 'all')
                navigate(`/catalog/collections?${params.toString()}`)
              }}
            >
              {t(showAll ? 'Show matching Collections' : 'Show all Collections')}
            </Button>
          }
        />
      ) : undefined,
      selectItems: (response) => response?.data ?? [],
      stateCopy: {
        emptyDescription: t('Reset the filters or create the first Collection.'),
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
    [canPublish, canWrite, fields, handoffProductId, navigate, openFormPage, returnTo, showAll, t]
  )
  return (
    <>
      <StandardListPageRecipe spec={spec} />
      {editorSearch !== null ? (
        <CollectionFormPage
          key={editorSearch}
          drawer={{
            search: editorSearch,
            onClose: () => setEditorSearch(null),
            onSaved: reload ?? (async () => undefined),
          }}
        />
      ) : null}
    </>
  )
}
