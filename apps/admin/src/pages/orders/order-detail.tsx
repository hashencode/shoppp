import type { AdminOrderDetail, FulfillmentTransitionRequest } from '@shoppp/contracts'
import { Alert, App, Button, Card, Form, Input, InputNumber, Modal, Space } from 'antd'
import React, { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import {
  cancelOrder,
  fetchOrderDetail,
  refundOrder,
  transitionFulfillment,
} from '../../services/orders/api'
import { PageHeaderWithBack } from '../../shared/components/form-page-header'
import { QueryStateBlock } from '../../shared/components/query-state-block'
import { useCurrentTranslate, useI18n } from '../../shared/contexts/i18n-context'
import { useFormDialog } from '../../shared/hooks/use-form-dialog'
import { useLocalizedApiError } from '../../shared/i18n/api-error'
import { formatMinorCurrency, getCurrencyFormatter } from '../../shared/i18n/format-currency'
import { OrderFacts } from './order-facts'

void React

type Action =
  | { type: 'cancel' }
  | { type: 'refund' }
  | { toStatus: FulfillmentTransitionRequest['toStatus']; type: 'fulfill' }

type ActionValues = {
  amount?: string
  carrier?: string
  reason: string
  trackingNumber?: string
}

const fulfillmentAction = {
  picking: 'Start picking',
  packed: 'Mark as packed',
  shipped: 'Add shipment',
  delivered: 'Mark as delivered',
}

const actionTitle = (action: Action) =>
  action.type === 'fulfill'
    ? fulfillmentAction[action.toStatus]
    : action.type === 'refund'
      ? 'Issue refund'
      : 'Cancel and refund order'

const toRefundMinorAmount = (value: string | undefined, digits: number) => {
  if (!value || !/^\d+(\.\d+)?$/.test(value)) return NaN
  const [whole, fraction = ''] = value.split('.')
  if (fraction.length > digits) return NaN
  return Number(whole + fraction.padEnd(digits, '0'))
}

export const OrderDetailPage = () => {
  const { reference = '' } = useParams()
  return <OrderDetail key={reference} reference={reference} />
}

const OrderDetail = ({ reference }: { reference: string }) => {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { role, permissions } = useAuth()
  const { locale, t } = useI18n()
  const translateNow = useCurrentTranslate()
  const localizeError = useLocalizedApiError()
  const [detail, setDetail] = useState<AdminOrderDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [readVersion, setReadVersion] = useState(0)
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [action, setAction] = useState<Action | null>(null)
  const [form] = Form.useForm<ActionValues>()
  const attempt = useRef<{ body: string; key: string } | null>(null)
  const actionDialog = useFormDialog({
    open: Boolean(action),
    form,
    onClose: () => setAction(null),
  })

  useEffect(() => {
    let active = true
    void fetchOrderDetail(reference)
      .then((result) => {
        if (active) {
          setDetail(result)
          setLoadError(null)
        }
      })
      .catch((cause) => {
        if (!active) return
        const error = normalizeApiError(cause)
        if (error.status && error.status >= 400 && error.status < 500) setDetail(null)
        setLoadError(error)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reference, readVersion])

  const reload = () => {
    setLoading(true)
    setReadVersion((version) => version + 1)
  }
  const back = () => {
    const from = params.get('from')
    navigate(
      from === 'fulfillment'
        ? '/fulfillment'
        : from === 'setup-guide'
          ? '/orders?from=setup-guide'
          : '/orders'
    )
  }
  const header = (
    <PageHeaderWithBack title={detail?.facts.publicReference ?? reference} onBack={back} />
  )

  if (!detail) {
    return (
      <div className="space-y-4">
        {header}
        <Card variant="borderless">
          {loading ? (
            <QueryStateBlock state="loading" title={t('Loading order…')} />
          ) : (
            <QueryStateBlock
              state="error"
              title={
                loadError?.status === 404 ? t('Order not found') : t('Order could not be loaded')
              }
              description={loadError ? localizeError(loadError) : undefined}
              primaryActionLabel={t('Retry')}
              onPrimaryAction={reload}
            />
          )}
        </Card>
      </div>
    )
  }

  const openAction = (next: Action) => {
    form.resetFields()
    setAction(next)
  }
  const { currency } = detail.facts
  const { fractionDigits, divisor } = getCurrencyFormatter(locale, currency)
  const { refundMaximum } = detail.allowedActions
  const canFulfill = hasPermission(role, 'orders.fulfill', permissions)
  const canRefund = hasPermission(role, 'orders.refund', permissions) && refundMaximum > 0
  const canCancel =
    hasPermission(role, 'orders.cancel', permissions) && detail.allowedActions.cancel
  const writesDisabled = Boolean(loadError) || loading

  const submitAction = async (values: ActionValues) => {
    if (!action || writesDisabled) return
    const keyFor = (input: object) => {
      const body = JSON.stringify([action.type, input])
      if (attempt.current?.body !== body) attempt.current = { body, key: crypto.randomUUID() }
      return attempt.current.key
    }
    const common = { confirm: true as const, reason: values.reason.trim() }
    try {
      let updated: AdminOrderDetail
      if (action.type === 'refund' && canRefund) {
        const amount = toRefundMinorAmount(values.amount, fractionDigits)
        if (!Number.isSafeInteger(amount) || amount <= 0 || amount > refundMaximum) return
        const input = { ...common, amount }
        updated = await refundOrder(reference, input, keyFor(input))
      } else if (action.type === 'cancel' && canCancel) {
        updated = await cancelOrder(reference, common, keyFor(common))
      } else if (
        action.type === 'fulfill' &&
        canFulfill &&
        detail.allowedActions.fulfill.includes(action.toStatus)
      ) {
        const input = {
          ...common,
          toStatus: action.toStatus,
          ...(action.toStatus === 'shipped' && {
            carrier: values.carrier?.trim(),
            trackingNumber: values.trackingNumber?.trim(),
          }),
        }
        updated = await transitionFulfillment(reference, input, keyFor(input))
      } else return
      if (!actionDialog.isCurrent()) return
      attempt.current = null
      setDetail(updated)
      actionDialog.complete()
      void message.success(translateNow('Order operation recorded.'))
    } catch (error) {
      if (actionDialog.isCurrent()) void message.error(localizeError(error))
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {header}
        <Space wrap>
          <Button loading={loading} onClick={reload}>
            {t('Refresh')}
          </Button>
          {canFulfill &&
            detail.allowedActions.fulfill.map((toStatus) => (
              <Button
                key={toStatus}
                type="primary"
                disabled={writesDisabled}
                onClick={() => openAction({ type: 'fulfill', toStatus })}
              >
                {t(fulfillmentAction[toStatus])}
              </Button>
            ))}
          {canRefund && (
            <Button disabled={writesDisabled} onClick={() => openAction({ type: 'refund' })}>
              {t('Refund')}
            </Button>
          )}
          {canCancel && (
            <Button danger disabled={writesDisabled} onClick={() => openAction({ type: 'cancel' })}>
              {t('Cancel order')}
            </Button>
          )}
        </Space>
      </div>
      {loadError && (
        <Alert
          type="warning"
          showIcon
          title={t('Order could not be refreshed')}
          description={localizeError(loadError)}
        />
      )}
      <OrderFacts detail={detail} />
      <Modal
        title={action ? t(actionTitle(action)) : undefined}
        open={Boolean(action)}
        okText={t('Confirm operation')}
        cancelText={t('Cancel')}
        okButtonProps={{ danger: action?.type === 'cancel' || action?.type === 'refund' }}
        cancelButtonProps={{ disabled: actionDialog.busy }}
        confirmLoading={actionDialog.busy}
        destroyOnHidden
        onCancel={actionDialog.requestClose}
        mask={{ closable: !actionDialog.busy }}
        keyboard={!actionDialog.busy}
        onOk={() => form.submit()}
      >
        {action?.type === 'cancel' && (
          <Alert
            className="mb-4"
            type="warning"
            showIcon
            title={t('Cancel this order and refund the remaining balance?')}
          />
        )}
        <Form<ActionValues>
          form={form}
          layout="vertical"
          onFinish={() => void actionDialog.submit(submitAction)}
          disabled={actionDialog.busy}
        >
          {action?.type === 'refund' && (
            <Form.Item
              name="amount"
              label={t('Refund amount ({currency})', { currency })}
              extra={t('Available to refund: {amount}', {
                amount: formatMinorCurrency(refundMaximum, currency, locale),
              })}
              rules={[
                { required: true, message: t('Enter a refund amount.') },
                {
                  validator: (_, value: string | undefined) => {
                    if (!value) return Promise.resolve()
                    const amount = toRefundMinorAmount(value, fractionDigits)
                    return Number.isSafeInteger(amount) && amount > 0 && amount <= refundMaximum
                      ? Promise.resolve()
                      : Promise.reject(
                          new Error(t('Enter a valid amount within the refundable balance.'))
                        )
                  },
                },
              ]}
            >
              <InputNumber stringMode step={1 / divisor} className="w-full" />
            </Form.Item>
          )}
          {action?.type === 'fulfill' && action.toStatus === 'shipped' && (
            <>
              <Form.Item
                name="carrier"
                label={t('Carrier')}
                rules={[{ required: true, whitespace: true, message: t('Enter the carrier.') }]}
              >
                <Input maxLength={120} />
              </Form.Item>
              <Form.Item
                name="trackingNumber"
                label={t('Tracking number')}
                rules={[
                  { required: true, whitespace: true, message: t('Enter the tracking number.') },
                ]}
              >
                <Input maxLength={160} />
              </Form.Item>
            </>
          )}
          <Form.Item
            name="reason"
            label={t('Reason')}
            rules={[
              { required: true, whitespace: true, message: t('Enter a reason.') },
              {
                min: 3,
                transform: (value: string) => value?.trim(),
                message: t('Use at least 3 characters.'),
              },
              { max: 500, message: t('Use at most 500 characters.') },
            ]}
          >
            <Input.TextArea rows={3} maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
