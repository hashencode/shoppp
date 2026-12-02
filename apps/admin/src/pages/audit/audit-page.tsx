import { auditQuerySchema, type AuditEvent, type AuditQuery } from '@shoppp/contracts'
import { Button, Descriptions, Form, Modal, Space, Table, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import dayjs from 'dayjs'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import { fetchAuditEvents } from '../../services/platform/api'
import {
  buildListToolbarColumnSettingOptions,
  ListToolbarActions,
} from '../../shared/components/list-toolbar-actions'
import { useI18n } from '../../shared/contexts/i18n-context'
import { useTheme } from '../../shared/contexts/theme-context'
import { useListViewPreferences } from '../../shared/hooks/use-list-view-preferences'
import { useLocalizedApiError } from '../../shared/i18n/api-error'
import {
  buildSearchGridProps,
  STANDARD_LIST_TABLE_CLASS_NAME,
  TemplateListContent,
  TemplateListFilterForm,
  type TemplateListFilterField,
  useTemplateListController,
  useTemplateListFilters,
} from '../../shared/template-kit/list'
import { StandardListPageLayout } from '../../shared/template-kit/recipes/standard-list-page-recipe'
import { ListSearchSettingsDropdown } from '../../shared/components/list-search-settings-dropdown'
import { ListRowActions } from '../../shared/components/list-row-actions'
import { activityMessages, targetMessages } from './activity-labels'

void React

type AuditFilterValues = Pick<AuditQuery, 'action' | 'result' | 'targetType'>
type AuditResponse = Awaited<ReturnType<typeof fetchAuditEvents>>

const PAGE_SIZE = 25
const TABLE_ID = 'audit-events-list'

const actorMessages = {
  admin: 'Store staff',
  shopper: 'Customer',
  machine: 'Automated service',
  provider: 'Service provider',
}
const label = (messages: Readonly<Record<string, string>>, code: string, fallback: string) =>
  Object.hasOwn(messages, code) ? messages[code]! : fallback
const diagnosticReasons: Readonly<Record<string, string>> = {
  origin_or_fetch_metadata_mismatch: 'The source of the admin request could not be verified.',
  invalid_credentials_or_disabled_identity: 'The account could not sign in.',
  protected_admin_online_reset_forbidden: 'Online reset is disabled for protected administrators.',
  current_password_invalid: 'The current password is incorrect.',
  password_version_conflict: 'The password changed concurrently. Please try again.',
  role_unavailable: 'The selected role is unavailable.',
}
function diagnosticReason(event: AuditEvent) {
  if (event.result !== 'failed' && event.result !== 'denied') return undefined
  if (!event.reason || !/^[a-z][a-z0-9]*(?:[_-][a-z0-9]+)+$/.test(event.reason)) return undefined
  return label(diagnosticReasons, event.reason, 'See support details for the failure code.')
}
function displayedReason(event: AuditEvent, t: (message: string) => string) {
  const message = diagnosticReason(event)
  return message ? t(message) : (event.reason ?? '—')
}

const normalizeFilters = (values: AuditFilterValues): AuditFilterValues => ({
  action: values.action?.trim() || undefined,
  result: values.result,
  targetType: values.targetType?.trim() || undefined,
})

export const AuditPage = () => {
  const { t } = useI18n()
  const { searchCompactLayout, setSearchCompactLayout } = useTheme()
  const [details, setDetails] = useState<AuditEvent | null>(null)
  const localizeError = useLocalizedApiError()
  const [filterForm] = Form.useForm<AuditFilterValues>()
  const [cursorTrail, setCursorTrail] = useState<Array<string | undefined>>([undefined])
  const cursorIndex = cursorTrail.length - 1
  const resetCursor = useCallback(() => setCursorTrail([undefined]), [])
  const {
    filters: committedFilters,
    requestVersion,
    onSubmit: commitFilters,
    onReset: resetFilters,
  } = useTemplateListFilters<AuditFilterValues, AuditFilterValues>({
    form: filterForm,
    initialFilters: {},
    toFilters: normalizeFilters,
    onResetPage: resetCursor,
    autoApplyOnValuesChange: false,
  })

  const requestFilters = useMemo<AuditQuery>(
    () => ({
      ...committedFilters,
      pageSize: PAGE_SIZE,
      ...(cursorTrail.at(-1) ? { cursor: cursorTrail.at(-1) } : {}),
    }),
    [committedFilters, cursorTrail]
  )
  const controller = useTemplateListController<AuditQuery, AuditResponse, AuditEvent, ApiError>({
    filters: requestFilters,
    request: fetchAuditEvents,
    selectItems: (response) => response?.data ?? [],
    mapError: normalizeApiError,
  })
  const load = controller.load

  useEffect(() => {
    void load()
  }, [load, requestVersion])

  const goToFirstPage = resetCursor
  const goToPreviousPage = useCallback(() => {
    setCursorTrail((current) => (current.length > 1 ? current.slice(0, -1) : current))
  }, [])
  const goToNextPage = useCallback(() => {
    const nextCursor = controller.response?.nextCursor
    if (!nextCursor) return
    setCursorTrail((current) => [...current, nextCursor])
  }, [controller.response?.nextCursor])

  const columns = useMemo<ColumnsType<AuditEvent>>(
    () => [
      {
        key: 'created',
        title: t('Time'),
        dataIndex: 'createdAt',
        width: 180,
        render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm:ss'),
      },
      {
        key: 'action',
        title: t('Activity'),
        dataIndex: 'action',
        width: 220,
        render: (value: string) => t(label(activityMessages, value, 'Other activity')),
      },
      {
        key: 'result',
        title: t('Result'),
        dataIndex: 'result',
        width: 100,
        render: (value: AuditEvent['result']) => (
          <Tag color={value === 'failed' || value === 'denied' ? 'error' : 'success'}>
            {t(value)}
          </Tag>
        ),
      },
      {
        key: 'actor',
        title: t('Actor'),
        width: 160,
        render: (_, item) => item.actorDisplayName || t(actorMessages[item.actorType] ?? 'Unknown'),
      },
      {
        key: 'target',
        title: t('Related item'),
        width: 165,
        dataIndex: 'targetType',
        render: (value: string) => t(label(targetMessages, value, 'Other item')),
      },
      {
        key: 'reason',
        title: t('Reason'),
        dataIndex: 'reason',
        width: 240,
        render: (_, event) => displayedReason(event, t),
      },
      {
        key: 'details',
        title: t('Actions'),
        width: 90,
        fixed: 'right',
        render: (_, item) => (
          <ListRowActions
            actions={[{ key: 'details', label: t('Details'), onClick: () => setDetails(item) }]}
          />
        ),
      },
    ],
    [t]
  )
  const defaultColumnKeys = useMemo(
    () => columns.flatMap((column) => (typeof column.key === 'string' ? [column.key] : [])),
    [columns]
  )
  const {
    tableSize,
    selectedColumnKeys,
    columnOrder,
    hasCustomColumnOrder,
    setTableSize,
    setSelectedColumnKeys,
    setColumnOrder,
    clearColumnOrder,
  } = useListViewPreferences({
    tableId: TABLE_ID,
    defaultColumnKeys,
    defaultDensity: 'middle',
  })
  const orderedColumns = useMemo(() => {
    const byKey = new Map(
      columns.flatMap((column) =>
        typeof column.key === 'string' ? ([[column.key, column]] as const) : []
      )
    )
    const ordered = columnOrder
      .map((key) => byKey.get(key))
      .filter((column): column is ColumnsType<AuditEvent>[number] => Boolean(column))
    const orderedKeys = new Set(ordered.map((column) => String(column.key)))
    return [
      ...ordered,
      ...columns.filter((column) => typeof column.key !== 'string' || !orderedKeys.has(column.key)),
    ]
  }, [columnOrder, columns])
  const visibleColumns = useMemo(
    () =>
      orderedColumns.filter(
        (column) => typeof column.key !== 'string' || selectedColumnKeys.includes(column.key)
      ),
    [orderedColumns, selectedColumnKeys]
  )
  const filterFields = useMemo<TemplateListFilterField<AuditFilterValues>[]>(
    () => [
      {
        type: 'select',
        name: 'action',
        label: t('Activity'),
        options: Object.entries(activityMessages)
          .map(([value, message]) => ({ value, label: t(message) }))
          .sort((a, b) => a.label.localeCompare(b.label)),
        selectProps: {
          'aria-label': t('Filter audit action'),
          placeholder: t('All activities'),
          showSearch: { optionFilterProp: 'label' },
          allowClear: true,
        },
      },
      {
        type: 'select',
        name: 'targetType',
        label: t('Related item'),
        options: Object.entries(targetMessages)
          .map(([value, message]) => ({ value, label: t(message) }))
          .sort((a, b) => a.label.localeCompare(b.label)),
        selectProps: {
          'aria-label': t('Filter audit target'),
          placeholder: t('All items'),
          showSearch: { optionFilterProp: 'label' },
          allowClear: true,
        },
      },
      {
        type: 'select',
        name: 'result',
        label: t('Result'),
        options: auditQuerySchema.shape.result.unwrap().options.map((value) => ({
          label: t(value),
          value,
        })),
        selectProps: {
          'aria-label': t('Filter audit result'),
          placeholder: t('All results'),
          allowClear: true,
        },
      },
    ],
    [t]
  )
  const searchGridProps = useMemo(() => buildSearchGridProps(filterFields), [filterFields])
  const invalidCursor = controller.error?.code === 'invalid_audit_cursor'
  const retry = invalidCursor ? goToFirstPage : () => void load()
  const tableNode = (
    <Table<AuditEvent>
      className={STANDARD_LIST_TABLE_CLASS_NAME}
      rowKey="id"
      columns={visibleColumns}
      dataSource={controller.data}
      loading={controller.loading}
      size={tableSize}
      pagination={false}
      scroll={{ x: 1120 }}
    />
  )

  return (
    <StandardListPageLayout
      pageTitle={t('Activity log')}
      filter={
        <TemplateListFilterForm<AuditFilterValues>
          form={filterForm}
          formProps={{ initialValues: {} }}
          fields={filterFields}
          fieldColProps={searchGridProps.formItem}
          labelCol={searchGridProps.labelItem}
          wrapperCol={searchGridProps.inputItem}
          actionsColProps={searchGridProps.actions}
          compactLayout={searchCompactLayout}
          submitLoading={controller.loading}
          extraActionsPlacement="before-primary-actions"
          extraActions={
            <ListSearchSettingsDropdown
              compactLayout={{ enabled: searchCompactLayout, onChange: setSearchCompactLayout }}
            />
          }
          onSubmit={commitFilters}
          onReset={resetFilters}
        />
      }
      afterContent={
        <Modal
          title={t('Activity details')}
          width={640}
          open={!!details}
          onCancel={() => setDetails(null)}
          footer={null}
        >
          {details ? (
            <>
              <Descriptions
                column={1}
                items={[
                  {
                    key: 'action',
                    label: t('Activity'),
                    children: t(label(activityMessages, details.action, 'Other activity')),
                  },
                  {
                    key: 'target',
                    label: t('Related item'),
                    children: t(label(targetMessages, details.targetType, 'Other item')),
                  },
                  {
                    key: 'actor',
                    label: t('Actor'),
                    children:
                      details.actorDisplayName || t(actorMessages[details.actorType] ?? 'Unknown'),
                  },
                  { key: 'result', label: t('Result'), children: t(details.result) },
                  {
                    key: 'created',
                    label: t('Time'),
                    children: dayjs(details.createdAt).format('YYYY-MM-DD HH:mm:ss'),
                  },
                  ...(details.reason
                    ? [{ key: 'reason', label: t('Reason'), children: displayedReason(details, t) }]
                    : []),
                ]}
              />
              <details className="mt-4">
                <summary className="cursor-pointer">{t('Support details')}</summary>
                <Descriptions
                  className="mt-3"
                  column={1}
                  items={[
                    { key: 'code', label: t('Action code'), children: details.action },
                    ...(diagnosticReason(details)
                      ? [{ key: 'failure', label: t('Failure code'), children: details.reason }]
                      : []),
                    ...(details.actorId
                      ? [{ key: 'actor', label: t('Staff reference'), children: details.actorId }]
                      : []),
                    ...(details.targetId
                      ? [{ key: 'target', label: t('Item reference'), children: details.targetId }]
                      : []),
                    ...(details.requestId
                      ? [
                          {
                            key: 'request',
                            label: t('Request reference'),
                            children: details.requestId,
                          },
                        ]
                      : []),
                  ]}
                />
              </details>
            </>
          ) : null}
        </Modal>
      }
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Typography.Text strong>{t('Activity records')}</Typography.Text>
        <ListToolbarActions
          tableSize={tableSize}
          onTableSizeChange={setTableSize}
          onClearColumnSort={clearColumnOrder}
          clearColumnSortDisabled={!hasCustomColumnOrder}
          reloadLoading={controller.loading}
          onReload={() => void load()}
          columnSettingOptions={buildListToolbarColumnSettingOptions(orderedColumns)}
          selectedColumnKeys={selectedColumnKeys}
          onSelectedColumnKeysChange={setSelectedColumnKeys}
          onColumnSettingOrderChange={setColumnOrder}
        />
      </div>
      <TemplateListContent
        showInitialLoading={controller.showInitialLoading}
        showError={controller.showError}
        showPartial={controller.showPartial}
        showEmpty={controller.showEmpty}
        errorMessage={
          invalidCursor
            ? t('This page has expired. Return to the first page to continue.')
            : controller.error
              ? localizeError(controller.error)
              : undefined
        }
        partialMessage={controller.error ? localizeError(controller.error) : undefined}
        onRetry={retry}
        onReloadPartial={() => void load()}
        onResetEmpty={resetFilters}
        copy={{
          loadingTitle: t('Loading audit events…'),
          errorTitle: t('Audit events could not be loaded'),
          errorActionLabel: invalidCursor ? t('Restart') : t('Retry'),
          partialTitle: t('Audit events could not be refreshed'),
          emptyTitle: t('No audit events match these filters'),
          emptyDescription: t('Reset the filters and search again.'),
        }}
        tableNode={tableNode}
      />
      {controller.response && (controller.data.length > 0 || cursorIndex > 0) ? (
        <Space wrap className="mt-4">
          <Button disabled={cursorIndex === 0 || controller.loading} onClick={goToFirstPage}>
            {t('First page')}
          </Button>
          <Button disabled={cursorIndex === 0 || controller.loading} onClick={goToPreviousPage}>
            {t('Previous page')}
          </Button>
          <Button
            disabled={!controller.response.nextCursor || controller.loading}
            onClick={goToNextPage}
          >
            {t('Next page')}
          </Button>
        </Space>
      ) : null}
    </StandardListPageLayout>
  )
}
