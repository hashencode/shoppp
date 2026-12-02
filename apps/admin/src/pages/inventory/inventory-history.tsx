import { Table, Typography } from 'antd'
import dayjs from 'dayjs'
import React from 'react'

import {
  fetchInventoryDetail,
  type InventoryHistoryEntry,
  type InventoryListItem,
} from '../../services/inventory/api'
import { useI18n } from '../../shared/contexts/i18n-context'
import { useLocalizedApiError } from '../../shared/i18n/api-error'
import { ModalListPageRecipe } from '../../shared/template-kit/list'

void React

export const InventoryHistory = ({ item }: { item: InventoryListItem }) => {
  const { t } = useI18n()
  const localizeError = useLocalizedApiError()

  return (
    <ModalListPageRecipe
      spec={{
        pageTitle: t('Inventory history'),
        tableId: 'inventory-history',
        paginationMode: 'local',
        initialFilters: {},
        toFilters: () => ({}),
        filterFields: [],
        request: () => fetchInventoryDetail(item.variantId, item.warehouseId),
        selectItems: (detail) => detail?.history ?? [],
        mapError: (error) => ({
          get message() {
            return localizeError(error)
          },
        }),
        renderBeforeFilter: (
          <Typography.Text type="secondary">
            {t('{product} · {warehouse}', {
              product: item.productName,
              warehouse: item.warehouseName,
            })}
          </Typography.Text>
        ),
        buildColumns: () => [
          {
            key: 'created',
            title: t('Time'),
            dataIndex: 'created_at',
            width: 160,
            render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
          },
          {
            key: 'delta',
            title: t('Stock change'),
            dataIndex: 'quantity_delta',
            width: 105,
            render: (value: number) => (value > 0 ? `+${value}` : value),
          },
          {
            key: 'reason',
            title: t('Reason'),
            dataIndex: 'reason',
            render: (reason: string, entry: InventoryHistoryEntry) =>
              entry.reference_type === 'reservation_confirmation' &&
              reason === 'Paid checkout inventory confirmation'
                ? t('Order payment')
                : reason,
          },
          {
            key: 'actor',
            title: t('Actor'),
            dataIndex: 'actor_name',
            width: 130,
            render: (name: string | null, entry: InventoryHistoryEntry) =>
              name || (entry.reference_type === 'reservation_confirmation' ? t('Automatic') : '—'),
          },
        ],
        buildTableNode: ({
          columns,
          dataSource,
          loading,
          pagination,
          tableClassName,
          tableSize,
        }) => (
          <Table<InventoryHistoryEntry>
            className={tableClassName}
            columns={columns}
            dataSource={dataSource}
            loading={loading}
            pagination={pagination}
            rowKey="id"
            scroll={{ x: 630 }}
            size={tableSize}
          />
        ),
        stateCopy: {
          loadingTitle: t('Loading inventory history…'),
          errorTitle: t('Inventory history could not be loaded'),
          emptyDescription: t('No stock changes recorded yet.'),
          emptyActionLabel: '',
        },
      }}
    />
  )
}
