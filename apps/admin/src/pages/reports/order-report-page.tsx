import type { ReportExport, ReportExportRequest, ReportOrderRow } from '@shoppp/contracts'
import { InfoCircleOutlined } from '@ant-design/icons'
import { Alert, App, Button, Form, Input, Modal, Select, Table, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import dayjs, { type Dayjs } from 'dayjs'
import utc from 'dayjs/plugin/utc'
import React, { useMemo, useRef, useState } from 'react'

import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import {
  createReportExport,
  fetchReportExport,
  fetchReportOrders,
  reportExportDownloadUrl,
  type ReportOrderFilters,
} from '../../services/reporting/api'
import { reportCurrencyOptions } from '../../services/reporting/currencies'
import { useI18n } from '../../shared/contexts/i18n-context'
import { useFormDialog } from '../../shared/hooks/use-form-dialog'
import { localizeApiError, useLocalizedApiError } from '../../shared/i18n/api-error'
import { formatMinorCurrency } from '../../shared/i18n/format-currency'
import {
  StandardListPageRecipe,
  type StandardListPageSpec,
  type TemplateListFilterField,
} from '../../shared/template-kit/list'
import {
  getTimeZoneOptions,
  isValidTimeZone,
  resolveDefaultTimeZone,
} from '../../shared/utils/time-zones'

import { reportDateRangeClassNames } from './report-date-range-layout'

void React
dayjs.extend(utc)

type ReportFilterValues = {
  query?: string
  currency: string
  timeZone: string
  dates: [Dayjs, Dayjs]
}
type ReportListResponse = Awaited<ReturnType<typeof fetchReportOrders>>

const buildReportRequestFilters = ({
  filters,
  current,
  pageSize,
}: {
  filters: ReportOrderFilters
  current: number
  pageSize: number
}): ReportOrderFilters => ({ ...filters, page: current, pageSize })

const selectReportRows = (response: ReportListResponse | null) => response?.data ?? []

const isDateOnly = (value: string | null): value is string => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  )
}

const parseEntryQuery = (): ReportFilterValues => {
  const params = new URLSearchParams(window.location.search)
  const currency = params.get('currency')?.toUpperCase()
  const startDate = params.get('startDate')
  const endDate = params.get('endDate')
  const timeZone = params.get('timeZone')

  const today = dayjs().startOf('day')
  const start = isDateOnly(startDate) ? dayjs(startDate) : today.subtract(29, 'day')
  const end = isDateOnly(endDate) ? dayjs(endDate) : today
  const days = end.diff(start, 'day')
  return {
    currency: reportCurrencyOptions.find(({ value }) => value === currency)?.value ?? 'USD',
    dates: days >= 0 && days <= 366 ? [start, end] : [today.subtract(29, 'day'), today],
    timeZone: isValidTimeZone(timeZone) ? timeZone : resolveDefaultTimeZone(),
  }
}

const toFilters = (values: ReportFilterValues): ReportOrderFilters => ({
  currency: values.currency,
  startDate: values.dates[0].format('YYYY-MM-DD'),
  endDate: values.dates[1].format('YYYY-MM-DD'),
  timeZone: values.timeZone,
  query: values.query?.trim() || undefined,
})

const bindCommittedCurrency = (
  columns: ColumnsType<ReportOrderRow>,
  currency: string,
  locale: string,
  t: (key: string, values?: Record<string, string | number>) => string
): ColumnsType<ReportOrderRow> => {
  const metrics = {
    gross: {
      label: t('Gross ({currency})', { currency }),
      name: t('Gross sales'),
      description: t('Paid order totals for orders created in the selected period.'),
    },
    refund: {
      label: t('Refunds ({currency})', { currency }),
      name: t('Refunds'),
      description: t(
        'Successful refunds counted by completion time, including orders created before the selected period.'
      ),
    },
    net: {
      label: t('Net ({currency})', { currency }),
      name: t('Net sales'),
      description: t(
        'Gross sales minus refunds completed in the selected period. This can be negative when refunds exceed sales.'
      ),
    },
  } as const

  return columns.map((column) => {
    const key = String(column.key)
    if (!['gross', 'refund', 'net'].includes(key)) return column
    const metric = metrics[key as keyof typeof metrics]
    return {
      ...column,
      title: (
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <span>{metric.label}</span>
          <Tooltip title={metric.description} trigger={['hover', 'focus']}>
            <Button
              type="text"
              size="small"
              aria-label={t('About {metric}', { metric: metric.name })}
              icon={<InfoCircleOutlined aria-hidden />}
            />
          </Tooltip>
        </span>
      ),
      render: (value: number) => formatMinorCurrency(value, currency, locale),
    }
  })
}

const ReportExportAction = ({
  appliedFilters,
  onCreated,
}: {
  appliedFilters: ReportOrderFilters
  onCreated: (reportExport: ReportExport) => void
}) => {
  const { message } = App.useApp()
  const { t } = useI18n()
  const localizeError = useLocalizedApiError()
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<{ reason: string }>()
  const attempt = useRef<{ body: string; key: string } | null>(null)
  const exportDialog = useFormDialog({ open, form, onClose: () => setOpen(false) })

  const submitExport = async ({ reason }: { reason: string }) => {
    try {
      const input: ReportExportRequest = {
        currency: appliedFilters.currency,
        startDate: appliedFilters.startDate,
        endDate: appliedFilters.endDate,
        timeZone: appliedFilters.timeZone,
        ...(appliedFilters.query ? { query: appliedFilters.query } : {}),
        confirm: true,
        reason: reason.trim(),
      }
      const body = JSON.stringify(input)
      if (attempt.current?.body !== body) {
        attempt.current = { body, key: `report-export-${crypto.randomUUID()}` }
      }
      const created = await createReportExport(input, attempt.current.key)
      if (!exportDialog.isCurrent()) return
      attempt.current = null
      onCreated(created)
      exportDialog.complete()
    } catch (error) {
      if (exportDialog.isCurrent()) void message.error(localizeError(error))
    }
  }

  return (
    <>
      <Button
        onClick={() => {
          form.resetFields()
          setOpen(true)
        }}
      >
        {t('Export CSV')}
      </Button>
      <Modal
        title={t('Export scoped order report')}
        open={open}
        okText={t('Confirm export')}
        confirmLoading={exportDialog.busy}
        destroyOnHidden
        onCancel={exportDialog.requestClose}
        footer={(_, { OkBtn }) => <OkBtn />}
        mask={{ closable: !exportDialog.busy }}
        keyboard={!exportDialog.busy}
        onOk={() => form.submit()}
      >
        <Alert
          className="mb-4"
          type="warning"
          title={t(
            'The CSV contains customer email addresses. Access is audited and expires after 24 hours.'
          )}
        />
        <Form
          form={form}
          layout="vertical"
          onFinish={() => void exportDialog.submit(submitExport)}
          disabled={exportDialog.busy}
        >
          <Form.Item
            name="reason"
            label={t('Reason')}
            rules={[
              {
                min: 3,
                max: 500,
                required: true,
                transform: (value: string) => value?.trim(),
                message: t('Enter 3–500 characters'),
              },
            ]}
          >
            <Input.TextArea aria-label={t('Export reason')} maxLength={500} rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}

const exportStatusMessage: Record<ReportExport['status'], string> = {
  pending: 'Report export is being prepared in the background.',
  processing: 'Report export is being prepared in the background.',
  ready: 'Report export is ready.',
  expired: 'Report export expired. Export again to download.',
  failed: 'Report export failed. Try exporting again.',
}

function ReportExportResult({ initialExport }: { initialExport: ReportExport }) {
  const { t } = useI18n()
  const localizeError = useLocalizedApiError()
  const [record, setRecord] = useState(initialExport)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const pending = record.status === 'pending' || record.status === 'processing'
  const ready = record.status === 'ready'
  const checkStatus = async () => {
    setChecking(true)
    try {
      setRecord(await fetchReportExport(record.id))
      setError(null)
    } catch (cause) {
      setError(cause)
    } finally {
      setChecking(false)
    }
  }
  return (
    <Alert
      type={error || record.status === 'failed' ? 'error' : ready ? 'success' : 'info'}
      showIcon
      title={error ? localizeError(error) : t(exportStatusMessage[record.status])}
      action={
        pending ? (
          <Button onClick={() => void checkStatus()} loading={checking}>
            {t('Check export status')}
          </Button>
        ) : undefined
      }
      description={
        ready ? (
          <a href={reportExportDownloadUrl(record.id)}>
            {t('Download export ({count} rows)', { count: record.rowCount ?? 0 })}
          </a>
        ) : undefined
      }
    />
  )
}

export const OrderReportPage = () => {
  const { role, permissions } = useAuth()
  const { locale, t } = useI18n()
  const [entryBaseline] = useState<ReportFilterValues>(parseEntryQuery)
  const [reportExport, setReportExport] = useState<ReportExport | null>(null)
  const canExport = hasPermission(role, 'reporting.export', permissions)

  const filterFields = useMemo<TemplateListFilterField<ReportFilterValues>[]>(
    () => [
      {
        type: 'input',
        name: 'query',
        label: t('Order'),
        inputProps: {
          'aria-label': t('Search report orders'),
          placeholder: t('Order reference or customer email'),
          type: 'search',
        },
      },
      {
        type: 'select',
        name: 'currency',
        label: t('Currency'),
        colProps: { xl: 4 },
        options: reportCurrencyOptions,
        selectProps: { 'aria-label': t('Report currency'), showSearch: true },
      },
      {
        type: 'date-range',
        name: 'dates',
        label: t('Date range'),
        colProps: { xl: 8 },
        formItemProps: {
          labelCol: { flex: 'none' },
          wrapperCol: { flex: 'auto' },
          rules: [{ required: true }],
        },
        datePickerProps: {
          allowClear: false,
          classNames: reportDateRangeClassNames,
          format: 'YYYY-MM-DD',
          placeholder: [t('Start date'), t('End date')],
          disabledDate: (date, { from }) => !!from && Math.abs(date.diff(from, 'day')) > 366,
        },
      },
    ],
    [t]
  )

  const spec = useMemo<
    StandardListPageSpec<
      ReportFilterValues,
      ReportOrderFilters,
      ReportListResponse,
      ReportOrderRow,
      Error
    >
  >(
    () => ({
      pageTitle: t('Revenue report'),
      cardTitle: t('Revenue report'),
      tableId: 'order-revenue-report-list',
      initialFilters: toFilters(entryBaseline),
      initialFormValues: entryBaseline,
      toFilters,
      pagination: {
        defaultPageSize: 20,
        includeAllDataOption: false,
        maxPageSize: 100,
        pageSizeOptions: [20, 50, 100],
      },
      buildRequestFilters: buildReportRequestFilters,
      request: fetchReportOrders,
      selectItems: selectReportRows,
      formatError: (error) => localizeApiError(error, t),
      filterFields,
      searchSettingsContent: (
        <Form.Item name="timeZone" label={t('Time zone')} layout="vertical" className="!mb-0">
          <Select
            aria-label={t('Report time zone')}
            showSearch
            options={getTimeZoneOptions(entryBaseline.timeZone)}
            getPopupContainer={(trigger) => trigger.parentElement!}
          />
        </Form.Item>
      ),
      renderBetweenFilterAndContent:
        reportExport && canExport ? (
          <ReportExportResult key={reportExport.id} initialExport={reportExport} />
        ) : null,
      toolbarExtra: ({ appliedFilters }) =>
        canExport ? (
          <ReportExportAction appliedFilters={appliedFilters} onCreated={setReportExport} />
        ) : null,
      toolbarExtraVisible: canExport,
      buildColumns: () => [
        { dataIndex: 'publicReference', key: 'reference', title: t('Order'), width: 170 },
        {
          dataIndex: 'createdAt',
          key: 'created',
          title: t('Created (UTC)'),
          width: 190,
          render: (value: string) => dayjs.utc(value).format('YYYY-MM-DD HH:mm'),
        },
        { dataIndex: 'email', key: 'email', title: t('Customer'), width: 220 },
        {
          dataIndex: 'paymentStatus',
          key: 'payment',
          title: t('Payment'),
          width: 150,
          render: (value: string) => <Tag>{t(value)}</Tag>,
        },
        {
          dataIndex: 'orderStatus',
          key: 'orderStatus',
          title: t('Order status'),
          width: 150,
          render: (value: string) => t(value),
        },
        { dataIndex: 'grossContribution', key: 'gross', title: 'Gross', width: 180 },
        { dataIndex: 'refundContribution', key: 'refund', title: 'Refunds', width: 180 },
        { dataIndex: 'netContribution', key: 'net', title: 'Net', width: 180 },
      ],
      buildTableNode: ({
        columns,
        dataSource,
        loading,
        pagination,
        appliedFilters,
        tableClassName,
        tableSize,
        virtualScroll,
      }) => (
        <Table<ReportOrderRow>
          className={tableClassName}
          rowKey="publicReference"
          columns={bindCommittedCurrency(columns, appliedFilters.currency, locale, t)}
          dataSource={dataSource}
          loading={loading}
          size={tableSize}
          pagination={pagination}
          virtual={virtualScroll.enabled}
          scroll={virtualScroll.enabled ? virtualScroll.scroll : { x: 1420 }}
        />
      ),
      stateCopy: {
        loadingTitle: t('Loading revenue report…'),
        partialTitle: t('Refresh failed. Showing previously loaded data.'),
        errorTitle: t('List could not be loaded'),
        emptyTitle: t('No order events match this reporting window.'),
        emptyDescription: t('No order events match this reporting window.'),
      },
    }),
    [canExport, entryBaseline, filterFields, locale, reportExport, t]
  )

  return <StandardListPageRecipe spec={spec} />
}
