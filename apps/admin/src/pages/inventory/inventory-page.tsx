import { Alert, App, Form, Input, InputNumber, Modal, Table, Tag, Typography } from 'antd'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import {
  adjustInventory,
  fetchInventory,
  type InventoryListItem,
} from '../../services/inventory/api'
import { useCurrentTranslate, useI18n } from '../../shared/contexts/i18n-context'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import { localizeApiError } from '../../shared/i18n/api-error'
import { ListRowActions } from '../../shared/components/list-row-actions'
import {
  StandardListPageRecipe,
  type StandardListPageSpec,
  type TemplateListFilterField,
} from '../../shared/template-kit/list'

import { InventoryHistory } from './inventory-history'
import { useFormDialog } from '../../shared/hooks/use-form-dialog'

void React

type AdjustmentValues = {
  quantityDelta: number
  reason: string
}

type InventorySearchValues = {
  query?: string
}

type InventoryFilters = Parameters<typeof fetchInventory>[0]
type InventoryListResponse = Awaited<ReturnType<typeof fetchInventory>>

const ACTION_CONTENT_WIDTHS = { history: 56, adjust: 56 } as const
const ACTION_LAYOUT_COMBINATIONS = [
  [ACTION_CONTENT_WIDTHS.history],
  [ACTION_CONTENT_WIDTHS.history, ACTION_CONTENT_WIDTHS.adjust],
] as const

const toFilters = (values: InventorySearchValues): InventoryFilters => ({
  query: values.query?.trim() || undefined,
})

const buildInventoryRequestFilters: StandardListPageSpec<
  InventorySearchValues,
  InventoryFilters,
  InventoryListResponse,
  InventoryListItem,
  { message: string }
>['buildRequestFilters'] = ({ filters, current, pageSize }) => ({
  ...filters,
  page: current,
  pageSize,
})

const ReloadBridge = ({
  reload,
  capture,
}: {
  reload: () => Promise<void>
  capture: (reload: () => Promise<void>) => void
}) => {
  useEffect(() => capture(reload), [capture, reload])
  return null
}

export const InventoryPage = () => {
  const { message } = App.useApp()
  const { role, permissions } = useAuth()
  const { t } = useI18n()
  const translateNow = useCurrentTranslate()
  const canAdjust = hasPermission(role, 'inventory.adjust', permissions)
  const [selected, setSelected] = useState<InventoryListItem | null>(null)
  const [history, setHistory] = useState<{ item: InventoryListItem; key: string } | null>(null)
  const [adjustmentError, setAdjustmentError] = useState<ApiError | null>(null)
  const lastAdjustment = useRef<{ input: AdjustmentValues; key: string } | null>(null)
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [form] = Form.useForm<AdjustmentValues>()
  const adjustmentDialog = useFormDialog({
    open: adjustOpen,
    form,
    onClose: () => setAdjustOpen(false),
  })
  const reloadRef = useRef<() => Promise<void>>(async () => undefined)
  const captureReload = useCallback((reload: () => Promise<void>) => {
    reloadRef.current = reload
  }, [])

  const openAdjustment = useCallback(
    (item: InventoryListItem) => {
      setSelected(item)
      setAdjustmentError(null)
      lastAdjustment.current = null
      form.resetFields()
      setAdjustOpen(true)
    },
    [form]
  )

  const filterFields = useMemo<TemplateListFilterField<InventorySearchValues>[]>(
    () => [
      {
        type: 'input',
        name: 'query',
        label: t('Product'),
        inputProps: {
          'aria-label': t('Search inventory'),
          placeholder: t('Search product, variant or SKU'),
          maxLength: 160,
        },
      },
    ],
    [t]
  )

  const spec = useMemo<
    StandardListPageSpec<
      InventorySearchValues,
      InventoryFilters,
      InventoryListResponse,
      InventoryListItem,
      { message: string }
    >
  >(
    () => ({
      pageTitle: t('Inventory'),
      cardTitle: t('Inventory'),
      tableId: 'inventory-list',
      initialFilters: {},
      toFilters,
      pagination: {
        defaultPageSize: 20,
        includeAllDataOption: false,
        maxPageSize: 100,
        pageSizeOptions: [20, 50, 100],
      },
      buildRequestFilters: buildInventoryRequestFilters,
      request: fetchInventory,
      selectItems: (response) => response?.data ?? [],
      formatError: (error) => localizeApiError(error, t),
      filterFields,
      buildColumns: ({ resolveActionColumnLayout }) => {
        const actionLayout = resolveActionColumnLayout(ACTION_LAYOUT_COMBINATIONS)
        return [
          {
            key: 'product',
            title: t('Product / variant'),
            width: 260,
            render: (_: unknown, item) => (
              <>
                <div>{item.productName}</div>
                <Typography.Text type="secondary" className="text-sm">
                  {item.variantName} · {item.sku}
                </Typography.Text>
              </>
            ),
          },
          { key: 'warehouse', title: t('Warehouse'), dataIndex: 'warehouseName', width: 160 },
          { key: 'onHand', title: t('On hand'), dataIndex: 'onHand', width: 110 },
          { key: 'reserved', title: t('Reserved'), dataIndex: 'reserved', width: 110 },
          {
            key: 'available',
            title: t('Available'),
            dataIndex: 'available',
            width: 110,
            render: (value: number) => <Tag color={value > 0 ? 'success' : 'error'}>{value}</Tag>,
          },
          {
            key: 'adjusted',
            title: t('Manual adjustments'),
            dataIndex: 'adjusted',
            width: 110,
            render: (value: number) => (value > 0 ? `+${value}` : value),
          },
          {
            key: 'actions',
            title: t('Actions'),
            width: actionLayout.columnWidth,
            render: (_: unknown, item) => (
              <ListRowActions
                layoutMode={actionLayout.mode}
                maxRowContentWidth={actionLayout.maxRowContentWidth}
                actions={[
                  {
                    key: 'history',
                    label: t('History'),
                    contentWidth: ACTION_CONTENT_WIDTHS.history,
                    onClick: () => setHistory({ item, key: crypto.randomUUID() }),
                  },
                  {
                    key: 'adjust',
                    label: t('Adjust'),
                    contentWidth: ACTION_CONTENT_WIDTHS.adjust,
                    visible: canAdjust,
                    onClick: () => openAdjustment(item),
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
        reload,
        tableClassName,
        tableSize,
        virtualScroll,
      }) => {
        return (
          <>
            <ReloadBridge reload={reload} capture={captureReload} />
            <Table<InventoryListItem>
              className={tableClassName}
              rowKey={(item) => `${item.variantId}:${item.warehouseId}`}
              columns={columns}
              dataSource={dataSource}
              loading={loading}
              size={tableSize}
              pagination={pagination}
              virtual={virtualScroll.enabled}
              scroll={virtualScroll.enabled ? virtualScroll.scroll : { x: 1040 }}
            />
          </>
        )
      },
      stateCopy: {
        loadingTitle: t('Loading inventory…'),
        errorTitle: t('Inventory could not be loaded'),
        partialTitle: t('Inventory could not be refreshed'),
        emptyTitle: t('No data matches the current filters'),
        emptyDescription: t('No inventory matches these filters.'),
      },
    }),
    [canAdjust, captureReload, filterFields, openAdjustment, t]
  )

  return (
    <>
      <StandardListPageRecipe spec={spec} />

      <Modal
        title={
          history
            ? t('Inventory history · {sku}', { sku: history.item.sku })
            : t('Inventory history')
        }
        open={Boolean(history)}
        destroyOnHidden
        footer={null}
        width={760}
        onCancel={() => setHistory(null)}
      >
        {history && <InventoryHistory key={history.key} item={history.item} />}
      </Modal>

      <Modal
        title={
          selected ? t('Adjust inventory · {sku}', { sku: selected.sku }) : t('Adjust inventory')
        }
        open={adjustOpen}
        okText={t('Apply adjustment')}
        confirmLoading={adjustmentDialog.busy}
        onCancel={adjustmentDialog.requestClose}
        footer={(_, { OkBtn }) => <OkBtn />}
        mask={{ closable: !adjustmentDialog.busy }}
        keyboard={!adjustmentDialog.busy}
        onOk={() => form.submit()}
      >
        {selected && (
          <Typography.Paragraph type="secondary">
            {t('{product} · {warehouse} · {quantity} on hand', {
              product: selected.productName,
              warehouse: selected.warehouseName,
              quantity: selected.onHand,
            })}
          </Typography.Paragraph>
        )}
        {adjustmentError && (
          <Alert
            type="error"
            showIcon
            className="mb-4"
            title={localizeApiError(adjustmentError, t)}
          />
        )}
        <Form<AdjustmentValues>
          form={form}
          layout="vertical"
          onFinish={() =>
            void adjustmentDialog.submit(async (values) => {
              if (!selected || !canAdjust) return

              const input = { quantityDelta: values.quantityDelta, reason: values.reason.trim() }
              const previous = lastAdjustment.current
              const key =
                previous?.input.quantityDelta === input.quantityDelta &&
                previous.input.reason === input.reason
                  ? previous.key
                  : `inventory-adjust-${crypto.randomUUID()}`
              lastAdjustment.current = { input, key }
              try {
                await adjustInventory(selected.variantId, selected.warehouseId, input, key)
                if (!adjustmentDialog.isCurrent()) return
                void message.success(translateNow('Inventory adjustment recorded.'))
                adjustmentDialog.complete()
                void reloadRef.current().catch(() => undefined)
              } catch (error) {
                if (!adjustmentDialog.isCurrent()) return
                const failure = normalizeApiError(error)
                if (
                  failure.status &&
                  failure.status < 500 &&
                  failure.code !== 'idempotency_in_progress' &&
                  failure.code !== 'idempotency_unavailable'
                ) {
                  lastAdjustment.current = null
                }
                setAdjustmentError(failure)
              }
            })
          }
          disabled={adjustmentDialog.busy}
        >
          <Form.Item
            name="quantityDelta"
            label={t('Quantity change')}
            rules={[
              { required: true, message: t('Enter a quantity delta.') },
              {
                type: 'integer',
                min: Number.MIN_SAFE_INTEGER,
                max: Number.MAX_SAFE_INTEGER,
                message: t('Enter a whole number within the allowed range.'),
              },
              {
                validator: (_, value) =>
                  value === 0
                    ? Promise.reject(new Error(t('Quantity delta cannot be zero.')))
                    : Promise.resolve(),
              },
            ]}
          >
            <InputNumber
              precision={0}
              step={1}
              className="w-full"
              placeholder={t('Use a negative value to remove stock')}
            />
          </Form.Item>
          <Form.Item
            name="reason"
            label={t('Reason')}
            rules={[
              { required: true, whitespace: true, message: t('Enter an adjustment reason.') },
              {
                min: 3,
                transform: (value: string) => value?.trim(),
                message: t('Use at least 3 characters.'),
              },
              { max: 500, message: t('Use at most 500 characters.') },
            ]}
          >
            <Input.TextArea
              rows={3}
              maxLength={500}
              placeholder={t('Cycle count, damage, receipt…')}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}
