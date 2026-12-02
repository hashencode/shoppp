import {
  notificationJobSchema,
  notificationJobStatusSchema,
  type NotificationJob,
  type NotificationJobStatus,
} from '@shoppp/contracts'
import { Alert, App, Button, Form, Input, Modal, Table, Tag } from 'antd'
import dayjs from 'dayjs'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { normalizeApiError } from '../../../infrastructure/http/api-client'
import { hasPermission } from '../../../infrastructure/auth/permissions'
import { useAuth } from '../../../infrastructure/auth/use-auth'
import {
  fetchNotificationJobs,
  replayNotification,
  type NotificationJobFilters,
} from '../../../services/operations/notifications-api'
import { useCurrentTranslate, useI18n } from '../../../shared/contexts/i18n-context'
import { useLocalizedApiError } from '../../../shared/i18n/api-error'
import {
  StandardListPageRecipe,
  type StandardListPageSpec,
  type TemplateListFilterField,
} from '../../../shared/template-kit/list'

import { useFormDialog } from '../../../shared/hooks/use-form-dialog'

void React

const statusColors: Record<NotificationJobStatus, string> = {
  dead_letter: 'error',
  failed: 'warning',
  pending: 'processing',
  processing: 'blue',
  sent: 'success',
}

const statusLabels: Record<NotificationJobStatus, string> = {
  dead_letter: 'Needs attention',
  failed: 'Waiting to retry',
  pending: 'Queued',
  processing: 'In progress',
  sent: 'Finished',
}

const typeLabels: Record<NotificationJob['type'], string> = {
  order_receipt: 'Order receipt',
  payment_failed: 'Payment failure notification',
  cancellation: 'Cancellation notification',
  refund: 'Refund notification',
  shipment: 'Shipment notification',
  payment_reconciliation: 'Payment reconciliation',
  admin_invitation: 'Staff invitation',
  admin_password_reset: 'Password reset email',
}

const attemptLabels: Record<NotificationJob['attempts'][number]['result'], string> = {
  sent: 'Finished',
  retryable_failure: 'Will retry',
  permanent_failure: 'Stopped',
  exhausted: 'Retry limit reached',
}

const notificationStatuses = notificationJobStatusSchema.options
const notificationTypes = notificationJobSchema.shape.type.options

type NotificationJobFilterValues = {
  query?: string
  status?: NotificationJobStatus
  type?: NotificationJob['type']
}

type NotificationJobListResponse = Awaited<ReturnType<typeof fetchNotificationJobs>>

const toFilters = (values: NotificationJobFilterValues): NotificationJobFilters => ({
  query: values.query?.trim() || undefined,
  status: values.status,
  type: values.type,
})

const buildNotificationJobRequestFilters: StandardListPageSpec<
  NotificationJobFilterValues,
  NotificationJobFilters,
  NotificationJobListResponse,
  NotificationJob,
  Error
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

export const NotificationJobsPage = () => {
  const { message } = App.useApp()
  const { role, permissions } = useAuth()
  const { t } = useI18n()
  const translateNow = useCurrentTranslate()
  const localizeError = useLocalizedApiError()
  const [replayJob, setReplayJob] = useState<NotificationJob | null>(null)
  const [replayError, setReplayError] = useState<Error | null>(null)
  const replayRequest = useRef<{ reason: string; key: string } | null>(null)
  const [form] = Form.useForm<{ reason: string }>()
  const replayDialog = useFormDialog({
    open: Boolean(replayJob),
    form,
    onClose: () => setReplayJob(null),
  })
  const reloadRef = useRef<() => Promise<void>>(async () => undefined)
  const canReplay = hasPermission(role, 'operations.replay', permissions)
  const captureReload = useCallback((reload: () => Promise<void>) => {
    reloadRef.current = reload
  }, [])

  const filterFields = useMemo<TemplateListFilterField<NotificationJobFilterValues>[]>(
    () => [
      {
        type: 'input',
        name: 'query',
        label: t('Search tasks'),
        inputProps: {
          'aria-label': t('Search notification jobs'),
          placeholder: t('Order number or support reference'),
          type: 'search',
        },
      },
      {
        type: 'select',
        name: 'status',
        label: t('Status'),
        options: notificationStatuses.map((value) => ({ label: t(statusLabels[value]), value })),
        selectProps: {
          'aria-label': t('Filter notification status'),
          allowClear: true,
        },
      },
      {
        type: 'select',
        name: 'type',
        label: t('Job type'),
        options: notificationTypes.map((value) => ({ label: t(typeLabels[value]), value })),
        selectProps: {
          'aria-label': t('Filter notification type'),
          allowClear: true,
        },
      },
    ],
    [t]
  )

  const spec = useMemo<
    StandardListPageSpec<
      NotificationJobFilterValues,
      NotificationJobFilters,
      NotificationJobListResponse,
      NotificationJob,
      Error
    >
  >(
    () => ({
      pageTitle: t('Task recovery'),
      cardTitle: t('Tasks'),
      tableId: 'notification-jobs-list',
      initialFilters: {},
      toFilters,
      pagination: {
        defaultPageSize: 20,
        includeAllDataOption: false,
        maxPageSize: 100,
        pageSizeOptions: [20, 50, 100],
      },
      buildRequestFilters: buildNotificationJobRequestFilters,
      request: fetchNotificationJobs,
      selectItems: (response) => response?.data ?? [],
      mapError: normalizeApiError,
      formatError: localizeError,
      filterFields,
      buildColumns: ({ resolveActionColumnWidth }) => [
        {
          key: 'type',
          title: t('Job type'),
          dataIndex: 'type',
          width: 155,
          render: (value: NotificationJob['type']) => t(typeLabels[value]),
        },
        {
          key: 'status',
          title: t('Status'),
          dataIndex: 'status',
          width: 122,
          render: (value: NotificationJobStatus) => (
            <Tag color={statusColors[value]}>{t(statusLabels[value])}</Tag>
          ),
        },
        {
          key: 'order',
          title: t('Order'),
          dataIndex: 'orderReference',
          width: 132,
          render: (value: string | null) => value ?? '—',
        },
        {
          key: 'recipient',
          title: t('Recipient'),
          dataIndex: 'recipient',
          width: 182,
          render: (value: string, job) => {
            if (job.kind === 'provider_recovery') {
              const provider = value.replace(/^Provider · /, '')
              return provider && provider !== 'unknown'
                ? t('Payment service · {name}', { name: provider })
                : t('Payment service')
            }
            return value === 'unavailable' ? '—' : value
          },
        },
        {
          key: 'attempts',
          title: t('Attempts'),
          width: 95,
          dataIndex: 'attemptCount',
        },
        {
          key: 'updated',
          title: t('Updated'),
          dataIndex: 'updatedAt',
          width: 160,
          render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
        },
        ...(canReplay
          ? [
              {
                key: 'actions',
                title: t('Actions'),
                width: resolveActionColumnWidth(90),
                fixed: 'right' as const,
                render: (_: unknown, job: NotificationJob) =>
                  job.status === 'dead_letter' ? (
                    <Button
                      type="link"
                      className="!px-0"
                      onClick={() => {
                        replayRequest.current = null
                        setReplayError(null)
                        form.resetFields()
                        setReplayJob(job)
                      }}
                    >
                      {t('Retry task')}
                    </Button>
                  ) : null,
              },
            ]
          : []),
      ],
      buildTableNode: ({
        columns,
        dataSource,
        loading,
        pagination,
        reload,
        tableClassName,
        tableSize,
        virtualScroll,
      }) => (
        <>
          <ReloadBridge reload={reload} capture={captureReload} />
          <Table<NotificationJob>
            className={tableClassName}
            rowKey="id"
            columns={columns}
            dataSource={dataSource}
            loading={loading}
            size={tableSize}
            pagination={pagination}
            virtual={virtualScroll.enabled}
            scroll={virtualScroll.enabled ? virtualScroll.scroll : { x: 970 }}
            expandable={{
              expandedRowRender: (job) => (
                <div className="grid gap-3">
                  <dl className="flex flex-wrap gap-x-8 gap-y-2">
                    <div>
                      <dt>{t('Support reference')}</dt>
                      <dd className="break-all font-medium">{job.id}</dd>
                    </div>
                    <div>
                      <dt>{t('Attempt limit per run')}</dt>
                      <dd className="font-medium">{job.maxAttempts}</dd>
                    </div>
                    {job.lastErrorCode && (
                      <div>
                        <dt>{t('Last error code')}</dt>
                        <dd className="break-all font-medium">{job.lastErrorCode}</dd>
                      </div>
                    )}
                  </dl>
                  <Table
                    rowKey="id"
                    pagination={false}
                    dataSource={job.attempts}
                    locale={{ emptyText: t('No attempts recorded yet.') }}
                    scroll={{ x: 690 }}
                    columns={[
                      {
                        key: 'number',
                        title: t('Attempt'),
                        dataIndex: 'attemptNumber',
                        width: 72,
                      },
                      {
                        key: 'result',
                        title: t('Result'),
                        dataIndex: 'result',
                        width: 144,
                        render: (value: keyof typeof attemptLabels) => t(attemptLabels[value]),
                      },
                      {
                        key: 'error',
                        title: t('Error code'),
                        dataIndex: 'errorCode',
                        width: 165,
                        render: (value?: string | null) => value ?? '—',
                      },
                      {
                        key: 'provider',
                        title: t('Provider reference'),
                        dataIndex: 'providerMessageId',
                        width: 160,
                        render: (value?: string | null) => value ?? '—',
                      },
                      {
                        key: 'completed',
                        title: t('Completed'),
                        dataIndex: 'completedAt',
                        width: 180,
                        render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
                      },
                    ]}
                  />
                </div>
              ),
            }}
          />
        </>
      ),
      stateCopy: {
        loadingTitle: t('Loading tasks…'),
        errorTitle: t('Tasks could not be loaded'),
        partialTitle: t('Tasks could not be refreshed'),
        emptyTitle: t('No tasks to show'),
        emptyDescription: t(
          'Notifications and payment checks appear here. Clear any filters to see all tasks.'
        ),
      },
    }),
    [canReplay, captureReload, filterFields, form, localizeError, t]
  )

  const submitReplay = async ({ reason }: { reason: string }) => {
    if (!replayJob || !canReplay) return

    const note = reason.trim()
    if (replayRequest.current?.reason !== note) {
      replayRequest.current = { reason: note, key: `notification-replay-${crypto.randomUUID()}` }
    }
    setReplayError(null)
    try {
      await replayNotification(
        replayJob.id,
        { confirm: true, reason: note },
        replayRequest.current.key
      )
      if (!replayDialog.isCurrent()) return
      replayDialog.complete()
      void message.success(translateNow('Task queued for retry.'))
      void reloadRef.current().catch(() => undefined)
    } catch (error) {
      if (replayDialog.isCurrent()) setReplayError(normalizeApiError(error))
    }
  }

  return (
    <>
      <StandardListPageRecipe spec={spec} />
      <Modal
        title={t('Retry task')}
        open={Boolean(replayJob)}
        okText={t('Confirm retry')}
        confirmLoading={replayDialog.busy}
        destroyOnHidden
        onCancel={replayDialog.requestClose}
        cancelText={t('Cancel')}
        cancelButtonProps={{ disabled: replayDialog.busy }}
        mask={{ closable: !replayDialog.busy }}
        keyboard={!replayDialog.busy}
        onOk={() => form.submit()}
      >
        {replayJob && (
          <p className="mb-4">
            {[t(typeLabels[replayJob.type]), replayJob.orderReference].filter(Boolean).join(' · ')}
          </p>
        )}
        {replayError && (
          <Alert className="mb-4" type="error" showIcon title={localizeError(replayError)} />
        )}
        <Form
          form={form}
          layout="vertical"
          onFinish={() => void replayDialog.submit(submitReplay)}
          disabled={replayDialog.busy}
        >
          <Form.Item
            name="reason"
            label={t('Reason')}
            rules={[
              {
                required: true,
                whitespace: true,
                message: t('Enter a reason for retrying this task.'),
              },
              { min: 3, message: t('Use at least 3 characters.') },
              { max: 500, message: t('Use at most 500 characters.') },
            ]}
          >
            <Input.TextArea rows={3} maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}
