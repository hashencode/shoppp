import type { AdminOrder } from '@shoppp/contracts'
import { Result, Table, Tag } from 'antd'
import React from 'react'
import { useNavigate } from 'react-router-dom'

import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { fetchOrders, type OrderFilters } from '../../services/orders/api'
import { ListRowActions } from '../../shared/components/list-row-actions'
import { useI18n } from '../../shared/contexts/i18n-context'
import { localizeApiError } from '../../shared/i18n/api-error'
import { StandardListPageRecipe, type StandardListPageSpec } from '../../shared/template-kit/list'
import { orderStatusLabel } from '../orders/order-timeline-messages'

void React

type SearchValues = Pick<OrderFilters, 'query' | 'fulfillmentStatus'>
type FulfillmentSpec = StandardListPageSpec<
  SearchValues,
  OrderFilters,
  Awaited<ReturnType<typeof fetchOrders>>,
  AdminOrder,
  { message: string }
>

// A queue row has one action. Reserve its label width in both locales at every density.
const actionWidths = { view: 85 } as const
const queueStatuses = ['unfulfilled', 'picking', 'packed', 'shipped'] as const

const buildRequestFilters: FulfillmentSpec['buildRequestFilters'] = ({
  filters,
  current,
  pageSize,
}) => ({
  ...filters,
  queue: 'fulfillment',
  page: current,
  pageSize,
})

export const FulfillmentPage = () => {
  const navigate = useNavigate()
  const { t } = useI18n()
  const { role, permissions } = useAuth()

  if (!hasPermission(role, 'orders.read', permissions)) {
    return (
      <Result
        status="403"
        title={t('Order fulfillment')}
        subTitle={t(
          'Ask your administrator for permission to view orders in the fulfillment queue.'
        )}
      />
    )
  }

  const spec: FulfillmentSpec = {
    pageTitle: t('Order fulfillment'),
    cardTitle: t('Orders to fulfill'),
    tableId: 'fulfillment-list',
    initialFilters: {},
    filterFields: [
      {
        type: 'input',
        name: 'query',
        label: t('Order'),
        inputProps: {
          'aria-label': t('Search orders'),
          placeholder: t('Order reference or customer email'),
          maxLength: 160,
        },
      },
      {
        type: 'select',
        name: 'fulfillmentStatus',
        label: t('Fulfillment status'),
        selectProps: { allowClear: true, placeholder: t('All statuses') },
        options: queueStatuses.map((value) => ({ value, label: orderStatusLabel(value, t) })),
      },
    ],
    toFilters: (values) => ({
      query: values.query?.trim() || undefined,
      fulfillmentStatus: values.fulfillmentStatus,
    }),
    buildRequestFilters,
    pagination: {
      defaultPageSize: 20,
      includeAllDataOption: false,
      maxPageSize: 100,
      pageSizeOptions: [20, 50, 100],
    },
    request: fetchOrders,
    selectItems: (response) => response?.data ?? [],
    formatError: (error) => localizeApiError(error, t),
    buildColumns: ({ resolveActionColumnLayout }) => {
      const layout = resolveActionColumnLayout([[actionWidths.view]])
      return [
        { key: 'reference', title: t('Order'), dataIndex: 'publicReference', width: 180 },
        { key: 'customer', title: t('Customer'), dataIndex: 'email', width: 240, ellipsis: true },
        {
          key: 'status',
          title: t('Fulfillment status'),
          dataIndex: 'fulfillmentStatus',
          width: 150,
          render: (value: AdminOrder['fulfillmentStatus']) => (
            <Tag>{orderStatusLabel(value, t)}</Tag>
          ),
        },
        {
          key: 'action',
          title: t('Actions'),
          width: layout.columnWidth,
          render: (_, order) => (
            <ListRowActions
              layoutMode={layout.mode}
              maxRowContentWidth={layout.maxRowContentWidth}
              actions={[
                {
                  key: 'view',
                  label: t('View order'),
                  contentWidth: actionWidths.view,
                  disabled: !order.publicReference,
                  onClick: () =>
                    navigate(
                      `/orders/${encodeURIComponent(order.publicReference)}?from=fulfillment`
                    ),
                },
              ]}
            />
          ),
        },
      ]
    },
    buildTableNode: ({
      columns,
      dataSource,
      loading,
      pagination,
      tableClassName,
      tableSize,
      virtualScroll,
    }) => (
      <Table<AdminOrder>
        className={tableClassName}
        rowKey="publicReference"
        loading={loading}
        size={tableSize}
        pagination={pagination}
        columns={columns}
        dataSource={dataSource}
        virtual={virtualScroll.enabled}
        scroll={virtualScroll.enabled ? virtualScroll.scroll : { x: 740 }}
      />
    ),
    stateCopy: {
      loadingTitle: t('Loading orders'),
      errorTitle: t('Orders to fulfill could not be loaded'),
      partialTitle: t('Refresh failed. Showing previously loaded data.'),
      emptyDescription: t('No orders to fulfill match these filters.'),
    },
  }
  return <StandardListPageRecipe spec={spec} />
}
