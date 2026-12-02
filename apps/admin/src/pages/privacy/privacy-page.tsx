import {
  privacyDecisionSchema,
  privacyRequestTypeSchema,
  type CreatePrivacyRequest,
  type PrivacyRequest,
  type PrivacyRequestListQuery,
} from '@shoppp/contracts'
import {
  Alert,
  App,
  Button,
  Descriptions,
  Drawer,
  Form,
  Input,
  Modal,
  Select,
  Table,
  Typography,
} from 'antd'
import dayjs from 'dayjs'
import React, { useRef, useState } from 'react'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import {
  createPrivacyRequest,
  downloadPrivacyExport,
  fetchPrivacyRequests,
} from '../../services/platform/api'
import { ListRowActions } from '../../shared/components/list-row-actions'
import { useCurrentTranslate, useI18n } from '../../shared/contexts/i18n-context'
import { useFormDialog } from '../../shared/hooks/use-form-dialog'
import { useLocalizedApiError } from '../../shared/i18n/api-error'
import { StandardListPageRecipe, type StandardListPageSpec } from '../../shared/template-kit/list'

void React

type FormValues = Omit<CreatePrivacyRequest, 'confirm' | 'correction'> & {
  correctionField?: 'email' | 'shipping_address'
  requestedValue?: string
}
type Filters = Pick<PrivacyRequestListQuery, 'type' | 'decision'>
const requestTypes: Record<PrivacyRequest['type'], string> = {
  access: 'Access personal data',
  correction: 'Correct personal data',
  deletion: 'Delete personal data',
}
const decisions: Record<PrivacyRequest['decision'], string> = {
  export_created: 'Export file created',
  retained_immutable_financial_records: 'Financial records retained',
  no_matching_records: 'No matching records',
}
const selectItems = (response: Awaited<ReturnType<typeof fetchPrivacyRequests>> | null) =>
  response?.data ?? []
const buildRequestFilters = ({
  filters,
  current,
  pageSize,
}: {
  filters: Filters
  current: number
  pageSize: number
}) => ({
  ...filters,
  page: current,
  pageSize,
})
const displayTime = (value: string | null) =>
  value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '—'

export const PrivacyPage = () => {
  const { message } = App.useApp()
  const { t } = useI18n()
  const translateNow = useCurrentTranslate()
  const localizeError = useLocalizedApiError()
  const [open, setOpen] = useState(false)
  const [details, setDetails] = useState<PrivacyRequest | null>(null)
  const [writeError, setWriteError] = useState<ApiError | null>(null)
  const [form] = Form.useForm<FormValues>()
  const privacyDialog = useFormDialog({ open, form, onClose: () => setOpen(false) })
  const type = Form.useWatch('type', form)
  const reload = useRef<(() => Promise<void>) | null>(null)
  const intent = useRef<{ signature: string; key: string } | null>(null)

  async function download(request: PrivacyRequest) {
    try {
      await downloadPrivacyExport(request)
    } catch (cause) {
      const error = normalizeApiError(cause)
      void message.error(
        error.status === 410
          ? translateNow('This export is no longer available.')
          : localizeError(error)
      )
    }
  }

  const spec: StandardListPageSpec<
    Filters,
    Partial<PrivacyRequestListQuery>,
    Awaited<ReturnType<typeof fetchPrivacyRequests>>,
    PrivacyRequest,
    ApiError
  > = {
    pageTitle: t('Privacy requests'),
    cardTitle: t('Recorded requests'),
    tableId: 'privacy-requests-list',
    initialFilters: {},
    toFilters: ({ type, decision }) => ({ type, decision }),
    buildRequestFilters,
    request: fetchPrivacyRequests,
    selectItems,
    mapError: normalizeApiError,
    formatError: localizeError,
    filterFields: [
      {
        type: 'select',
        name: 'type',
        label: t('Request type'),
        selectProps: { allowClear: true, placeholder: t('All types') },
        options: privacyRequestTypeSchema.options.map((value) => ({
          value,
          label: t(requestTypes[value]),
        })),
      },
      {
        type: 'select',
        name: 'decision',
        label: t('Decision'),
        selectProps: { allowClear: true, placeholder: t('All results') },
        options: privacyDecisionSchema.options.map((value) => ({
          value,
          label: t(decisions[value]),
        })),
      },
    ],
    pagination: { maxPageSize: 100, includeAllDataOption: false },
    toolbarExtraVisible: true,
    toolbarExtra: ({ reload: refresh }) => (
      <Button
        type="primary"
        onClick={() => {
          reload.current = refresh
          intent.current = null
          setWriteError(null)
          form.resetFields()
          setOpen(true)
        }}
      >
        {t('Record verified request')}
      </Button>
    ),
    buildColumns: ({ resolveActionColumnLayout }) => {
      const rowLayout = resolveActionColumnLayout([[58, 76]])
      return [
        {
          key: 'created',
          title: t('Completed'),
          dataIndex: 'completedAt',
          width: 170,
          render: displayTime,
        },
        {
          key: 'type',
          title: t('Request type'),
          dataIndex: 'type',
          width: 170,
          render: (value: PrivacyRequest['type']) => t(requestTypes[value] ?? 'Unknown'),
        },
        {
          key: 'decision',
          title: t('Decision'),
          dataIndex: 'decision',
          width: 225,
          render: (value: PrivacyRequest['decision']) => t(decisions[value] ?? 'Unknown'),
        },
        {
          key: 'expires',
          title: t('Export expiry'),
          dataIndex: 'expiresAt',
          width: 170,
          render: (value: string | null) =>
            value && !dayjs(value).isAfter(dayjs())
              ? `${displayTime(value)} · ${t('Expired')}`
              : displayTime(value),
        },
        {
          key: 'actions',
          title: t('Actions'),
          fixed: 'right',
          width: rowLayout.columnWidth,
          render: (_, item) => (
            <ListRowActions
              layoutMode={rowLayout.mode}
              maxRowContentWidth={rowLayout.maxRowContentWidth}
              actions={[
                {
                  key: 'details',
                  label: t('Details'),
                  contentWidth: 58,
                  onClick: () => setDetails(item),
                },
                {
                  key: 'download',
                  label: t('Download'),
                  contentWidth: 76,
                  visible:
                    item.decision === 'export_created' &&
                    !!item.expiresAt &&
                    dayjs(item.expiresAt).isAfter(dayjs()),
                  onClick: () => download(item),
                },
              ]}
            />
          ),
        },
      ]
    },
    stateCopy: {
      loadingTitle: t('Loading privacy requests'),
      errorTitle: t('List could not be loaded'),
      partialTitle: t('Refresh failed. Showing previously loaded data.'),
      emptyTitle: t('No privacy requests found'),
      emptyDescription: t('No privacy requests found'),
    },
    buildTableNode: ({ columns, dataSource, loading, tableSize, tableClassName, pagination }) => (
      <Table<PrivacyRequest>
        className={tableClassName}
        columns={columns}
        dataSource={dataSource}
        rowKey="id"
        loading={loading}
        size={tableSize}
        pagination={pagination}
        scroll={{ x: 920 }}
      />
    ),
  }
  return (
    <>
      <StandardListPageRecipe spec={spec} />
      <Drawer
        size={720}
        title={t('Request details')}
        open={!!details}
        onClose={() => setDetails(null)}
      >
        {details ? (
          <Descriptions
            column={1}
            items={[
              {
                key: 'type',
                label: t('Request type'),
                children: t(requestTypes[details.type] ?? 'Unknown'),
              },
              {
                key: 'decision',
                label: t('Decision'),
                children: t(decisions[details.decision] ?? 'Unknown'),
              },
              {
                key: 'completed',
                label: t('Completed'),
                children: displayTime(details.completedAt),
              },
              {
                key: 'reference',
                label: t('Customer reference'),
                children: details.subjectReference,
              },
              ...(details.expiresAt
                ? [
                    {
                      key: 'expires',
                      label: t('Export expiry'),
                      children: displayTime(details.expiresAt),
                    },
                  ]
                : []),
            ]}
          />
        ) : null}
      </Drawer>
      <Modal
        title={t('Record verified privacy request')}
        open={open}
        okText={t('Confirm and execute')}
        confirmLoading={privacyDialog.busy}
        onCancel={privacyDialog.requestClose}
        cancelText={t('Cancel')}
        mask={{ closable: !privacyDialog.busy }}
        keyboard={!privacyDialog.busy}
        onOk={() => form.submit()}
      >
        {writeError ? (
          <Alert type="error" showIcon title={localizeError(writeError)} className="mb-4" />
        ) : null}
        <Typography.Paragraph type="secondary">
          {t("Before proceeding, confirm that the requester's identity has been verified.")}
        </Typography.Paragraph>
        <Form<FormValues>
          name="verified-privacy-request"
          form={form}
          layout="vertical"
          onFinish={() =>
            void privacyDialog.submit(async (values) => {
              try {
                const payload: CreatePrivacyRequest = {
                  confirm: true,
                  email: values.email,
                  reason: values.reason,
                  type: values.type,
                  ...(values.type === 'correction'
                    ? {
                        correction: {
                          field: values.correctionField!,
                          requestedValue: values.requestedValue!,
                        },
                      }
                    : {}),
                }
                const signature = JSON.stringify(payload)
                if (intent.current?.signature !== signature)
                  intent.current = { signature, key: `privacy-request-${crypto.randomUUID()}` }
                setWriteError(null)
                await createPrivacyRequest(payload, intent.current.key)
                if (!privacyDialog.isCurrent()) return
                privacyDialog.complete()
                void reload.current?.()
                void message.success(translateNow('Privacy request completed.'))
              } catch (error) {
                if (privacyDialog.isCurrent()) setWriteError(normalizeApiError(error))
              }
            })
          }
          disabled={privacyDialog.busy}
        >
          <Form.Item
            name="email"
            label={t('Verified customer email')}
            rules={[{ required: true, type: 'email' }]}
          >
            <Input />
          </Form.Item>
          <Form.Item name="type" label={t('Request type')} rules={[{ required: true }]}>
            <Select
              options={['access', 'correction', 'deletion'].map((value) => ({
                label: t(requestTypes[value as PrivacyRequest['type']]),
                value,
              }))}
            />
          </Form.Item>
          {type === 'correction' ? (
            <>
              <Form.Item
                name="correctionField"
                label={t('Correction field')}
                rules={[{ required: true }]}
              >
                <Select
                  options={['email', 'shipping_address'].map((value) => ({
                    label: t(value === 'email' ? 'Email' : 'Shipping address'),
                    value,
                  }))}
                />
              </Form.Item>
              <Form.Item
                name="requestedValue"
                label={t('Requested value')}
                rules={[{ required: true, max: 500 }]}
              >
                <Input.TextArea rows={3} maxLength={500} />
              </Form.Item>
            </>
          ) : null}
          <Form.Item
            name="reason"
            label={t('Verification and action reason')}
            rules={[{ required: true, min: 3, max: 500 }]}
          >
            <Input.TextArea rows={3} maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}
