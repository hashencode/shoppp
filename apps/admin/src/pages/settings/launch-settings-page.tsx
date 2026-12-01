import type {
  LaunchConfiguration,
  LaunchConfigurationStatus,
  OperationalHealth,
  ShippingZoneConfiguration,
} from '@shoppp/contracts'
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Select,
  Space,
  Switch,
  Tag,
  App,
} from 'antd'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import { ForbiddenPage } from '../forbidden-page'
import { QueryStateBlock } from '../../shared/components/query-state-block'
import { fetchShippingZones } from '../../services/shipping/api'
import {
  fetchLaunchConfiguration,
  fetchOperationalHealth,
  updateLaunchConfiguration,
} from '../../services/platform/api'
import { useCurrentTranslate, useI18n } from '../../shared/contexts/i18n-context'
import { useLocalizedApiError } from '../../shared/i18n/api-error'
import { FormSubmitToolbar } from '../../shared/components/form-submit-toolbar'
import { FORM_ERROR_SCROLL_OPTIONS } from '../../shared/template-kit/form'
import { FORM_CARD_BODY_WIDTH_CLASS_NAME } from '../../shared/template-kit/form/form-content-width'
import { SettingsFormLayout } from './settings-form-layout'

void React

type FormValues = LaunchConfiguration & { reason: string }
const HEALTH_FAILURE_LABEL: Record<keyof OperationalHealth['failures'], string> = {
  catalogBuilds: 'Failed catalog updates',
  deadLetterJobs: 'Tasks requiring attention',
  paymentEvents: 'Failed payment updates',
  reportExports: 'Report export failures',
}
const SECTION_IDS = ['sales', 'payment', 'policies']

export const LaunchSettingsPage = () => {
  const { message, modal } = App.useApp()
  const { t } = useI18n()
  const translateNow = useCurrentTranslate()
  const localizeError = useLocalizedApiError()
  const { role, permissions } = useAuth()
  const canRead = hasPermission(role, 'settings.read', permissions)
  const canWrite = hasPermission(role, 'settings.write', permissions)
  const canReadPolicies = hasPermission(role, 'policies.read', permissions)
  const location = useLocation()
  const navigate = useNavigate()
  const [form] = Form.useForm<FormValues>()
  const [status, setStatus] = useState<LaunchConfigurationStatus | null>(null)
  const [health, setHealth] = useState<OperationalHealth | null>(null)
  const [loading, setLoading] = useState(true)
  const [healthLoading, setHealthLoading] = useState(true)
  const [configurationError, setConfigurationError] = useState<ApiError | null>(null)
  const [healthError, setHealthError] = useState<ApiError | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const mutationLock = useRef(false)
  const [zones, setZones] = useState<ShippingZoneConfiguration[] | null>(null)
  const [shippingLoading, setShippingLoading] = useState(true)
  const [shippingError, setShippingError] = useState(false)
  const shippingRequest = useRef(0)
  const configurationRequest = useRef(0)
  const healthRequest = useRef(0)
  const hasUserEdits = useRef(false)

  const loadConfiguration = useCallback(async () => {
    const request = ++configurationRequest.current
    setLoading(true)
    setConfigurationError(null)
    setStatus(null)
    try {
      const configuration = await fetchLaunchConfiguration()
      if (request !== configurationRequest.current) return
      setStatus(configuration)
      form.setFieldsValue({ ...configuration.configuration, reason: '' })
      hasUserEdits.current = false
    } catch (error) {
      if (request === configurationRequest.current) setConfigurationError(normalizeApiError(error))
    } finally {
      if (request === configurationRequest.current) setLoading(false)
    }
  }, [form])
  const loadHealth = useCallback(async () => {
    const request = ++healthRequest.current
    setHealthLoading(true)
    setHealthError(null)
    setHealth(null)
    try {
      const result = await fetchOperationalHealth()
      if (request === healthRequest.current) setHealth(result)
    } catch (error) {
      if (request === healthRequest.current) setHealthError(normalizeApiError(error))
    } finally {
      if (request === healthRequest.current) setHealthLoading(false)
    }
  }, [])
  const loadShipping = useCallback(async () => {
    const request = ++shippingRequest.current
    setShippingLoading(true)
    setShippingError(false)
    try {
      const nextZones = await fetchShippingZones()
      if (request === shippingRequest.current) setZones(nextZones)
    } catch {
      if (request === shippingRequest.current) {
        setShippingError(true)
        setZones(null)
      }
    } finally {
      if (request === shippingRequest.current) setShippingLoading(false)
    }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (canRead) {
        void loadConfiguration()
        void loadHealth()
        void loadShipping()
      }
    }, 0)
    return () => {
      window.clearTimeout(timer)
      configurationRequest.current += 1
      healthRequest.current += 1
      shippingRequest.current += 1
    }
  }, [canRead, loadConfiguration, loadHealth, loadShipping])
  useEffect(() => {
    if (loading || !status) return
    const id = location.hash.slice(1)
    if (SECTION_IDS.includes(id)) document.getElementById(id)?.scrollIntoView?.({ block: 'start' })
  }, [loading, status, location.hash])

  const ownerLink = (path: string, label: string) => (
    <Link
      to={{ pathname: path, search: location.search }}
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey)
          return
        if (!hasUserEdits.current || !status) return
        const changed = Object.entries(form.getFieldsValue()).some(([key, value]) =>
          key === 'policies'
            ? Object.entries(value as LaunchConfiguration['policies']).some(
                ([policy, url]) =>
                  status.configuration.policies[policy as keyof LaunchConfiguration['policies']] !==
                  url
              )
            : JSON.stringify(value) !==
              JSON.stringify(
                key === 'reason' ? '' : status.configuration[key as keyof LaunchConfiguration]
              )
        )
        if (!changed) return
        event.preventDefault()
        modal.confirm({
          title: t('Leave with unsaved business settings?'),
          content: t('Continuing discards your unsaved business settings.'),
          okText: t('Discard changes and continue'),
          onOk: () => navigate({ pathname: path, search: location.search }),
        })
      }}
    >
      {t(label)}
    </Link>
  )

  const methods = (zones ?? []).flatMap((zone) =>
    zone.methods.map((method) => ({
      value: method.id,
      label: t('{method} ({zone})', { method: method.name, zone: zone.name }),
      available: zone.status === 'active' && method.status === 'active',
    }))
  )

  return (
    <SettingsFormLayout>
      {!canRead ? (
        <ForbiddenPage />
      ) : loading ? (
        <QueryStateBlock state="loading" title={t('Loading business settings…')} />
      ) : configurationError ? (
        <QueryStateBlock
          state={configurationError.status === 404 ? 'empty' : 'error'}
          title={t(
            configurationError.status === 404
              ? 'Business settings have not been set up.'
              : 'Business settings could not be loaded.'
          )}
          description={
            configurationError.status === 404 ? undefined : localizeError(configurationError)
          }
          primaryActionLabel={t('Retry')}
          onPrimaryAction={() => void loadConfiguration()}
        />
      ) : (
        <Form<FormValues>
          form={form}
          layout="vertical"
          initialValues={{}}
          className="space-y-4"
          disabled={!canWrite || submitting}
          scrollToFirstError={FORM_ERROR_SCROLL_OPTIONS}
          onValuesChange={() => {
            hasUserEdits.current = true
          }}
          onFinish={async ({ reason, ...configuration }) => {
            if (!canRead || !canWrite || submitting || !status || mutationLock.current) return
            mutationLock.current = true
            setSubmitting(true)
            try {
              const updated = await updateLaunchConfiguration(
                { ...status.configuration, ...configuration },
                reason
              )
              setStatus(updated)
              form.setFieldsValue({ ...updated.configuration, reason: '' })
              hasUserEdits.current = false
              void message.success(translateNow('Business settings saved.'))
            } catch (error) {
              void message.error(localizeError(error))
            } finally {
              mutationLock.current = false
              setSubmitting(false)
            }
          }}
        >
          <Card
            title={<span id="sales">{t('Sales and inventory')}</span>}
            classNames={{ body: FORM_CARD_BODY_WIDTH_CLASS_NAME.compact }}
          >
            <Form.Item
              name="defaultCurrency"
              label={t('Default currency')}
              rules={[{ required: true }]}
            >
              <Input maxLength={3} />
            </Form.Item>
            <Form.Item
              name="orderNumberPrefix"
              label={t('Order prefix')}
              rules={[{ required: true }]}
            >
              <Input maxLength={12} />
            </Form.Item>
            <Form.Item
              name="sellableCurrencies"
              label={t('Sellable currencies')}
              rules={[{ required: true }]}
            >
              <Select mode="tags" tokenSeparators={[',']} />
            </Form.Item>
            <Form.Item
              name="shippingCountries"
              label={t('Shipping countries')}
              rules={[{ required: true }]}
            >
              <Select mode="tags" tokenSeparators={[',']} />
            </Form.Item>
            <Form.Item
              name="shippingMethodIds"
              label={t('Available shipping methods')}
              rules={[{ required: true }]}
              extra={
                <Space wrap>
                  {shippingError && <span>{t('Shipping methods could not be loaded.')}</span>}
                  {shippingError && (
                    <Button size="small" disabled={false} onClick={() => void loadShipping()}>
                      {t('Retry')}
                    </Button>
                  )}
                  {ownerLink('/settings/shipping', 'Manage shipping methods')}
                </Space>
              }
            >
              <Select
                mode="multiple"
                virtual={false}
                loading={shippingLoading}
                disabled={!canWrite || submitting || !zones}
                options={methods.filter((method) => method.available)}
                showSearch={{ optionFilterProp: 'label' }}
                notFoundContent={t('No available shipping methods.')}
                labelRender={({ value }) => {
                  const method = methods.find((item) => item.value === value)
                  if (method?.available) return method.label
                  if (method) return t('{method} (disabled)', { method: method.label })
                  if (!zones) return t('Previously selected method')
                  return t('Unavailable shipping method')
                }}
              />
            </Form.Item>
            <Form.Item name="oversellPolicy" label={t('Oversell policy')}>
              <Select options={['deny', 'limited'].map((value) => ({ label: t(value), value }))} />
            </Form.Item>
            <Form.Item
              name="reservationTtlMinutes"
              label={t('Stock reservation (minutes)')}
              rules={[{ required: true }]}
            >
              <InputNumber min={5} max={120} className="w-full" />
            </Form.Item>
            <Form.Item name="taxMode" label={t('Tax mode')}>
              <Select disabled options={[{ label: t('zero'), value: 'zero' }]} />
            </Form.Item>
          </Card>
          <Card
            title={<span id="payment">{t('Payments')}</span>}
            classNames={{ body: FORM_CARD_BODY_WIDTH_CLASS_NAME.compact }}
          >
            <Form.Item name="paymentProvider" hidden>
              <Input />
            </Form.Item>
            <Form.Item name="providerConfigured" hidden valuePropName="checked">
              <Switch />
            </Form.Item>
            <Form.Item name="webhookConfigured" hidden valuePropName="checked">
              <Switch />
            </Form.Item>
            <Form.Item name="paymentMode" label={t('Payment mode')}>
              <Select options={['test', 'live'].map((value) => ({ label: t(value), value }))} />
            </Form.Item>
            <Space wrap>
              <span>
                {t('Payment provider connection')}:{' '}
                <Tag>{t(status?.configuration.providerConfigured ? 'configured' : 'missing')}</Tag>
              </span>
              <span>
                {t('Payment notifications')}:{' '}
                <Tag>{t(status?.configuration.webhookConfigured ? 'configured' : 'missing')}</Tag>
              </span>
            </Space>
          </Card>
          <Card
            title={<span id="policies">{t('Policies')}</span>}
            classNames={{ body: FORM_CARD_BODY_WIDTH_CLASS_NAME.compact }}
          >
            {(['privacy', 'terms', 'shipping', 'returns', 'contact', 'cookies'] as const).map(
              (policy) => (
                <Form.Item
                  key={policy}
                  name={['policies', policy]}
                  label={t('{policy} policy URL', { policy: t(policy) })}
                  extra={
                    policy === 'contact'
                      ? ownerLink('/settings/contact', 'Manage contact information')
                      : undefined
                  }
                  rules={[{ required: true, type: 'url' }]}
                >
                  <Input />
                </Form.Item>
              )
            )}
            <Form.Item
              name="legalApproved"
              label={t('Legal approval')}
              valuePropName="checked"
              extra={
                canReadPolicies ? ownerLink('/settings/policies', 'Edit policy content') : undefined
              }
            >
              <Switch />
            </Form.Item>
          </Card>
          <Card classNames={{ body: FORM_CARD_BODY_WIDTH_CLASS_NAME.compact }}>
            <Form.Item
              name="reason"
              label={t('Change reason')}
              extra={canWrite ? t('Changes apply to future checkouts.') : undefined}
              rules={[{ required: true, min: 3, max: 500 }]}
            >
              <Input.TextArea rows={3} maxLength={500} />
            </Form.Item>
          </Card>
          {canWrite ? (
            <FormSubmitToolbar
              submitHtmlType="submit"
              submitLoading={submitting}
              submitDisabled={submitting || !canWrite}
              onReset={() => {
                if (canWrite && status) {
                  form.setFieldsValue({ ...status.configuration, reason: '' })
                  hasUserEdits.current = false
                }
              }}
            />
          ) : null}
        </Form>
      )}
      {canRead ? (
        <Card
          title={t('Checkout status')}
          classNames={{ body: FORM_CARD_BODY_WIDTH_CLASS_NAME.compact }}
        >
          {healthLoading ? (
            <p>{t('Checking checkout status…')}</p>
          ) : healthError ? (
            <Alert
              type="warning"
              showIcon
              title={t('Checkout status could not be loaded')}
              description={localizeError(healthError)}
              action={<Button onClick={() => void loadHealth()}>{t('Retry status check')}</Button>}
            />
          ) : health ? (
            <Descriptions
              size="small"
              column={1}
              items={[
                {
                  key: 'status',
                  label: t('Status'),
                  children: (
                    <Tag color={health.status === 'ok' ? 'success' : 'error'}>
                      {t(health.status === 'ok' ? 'Healthy' : 'Degraded')}
                    </Tag>
                  ),
                },
                ...Object.entries(health.failures).map(([key, value]) => ({
                  key,
                  label: t(HEALTH_FAILURE_LABEL[key as keyof OperationalHealth['failures']]),
                  children: value,
                })),
              ]}
            />
          ) : null}
        </Card>
      ) : null}
    </SettingsFormLayout>
  )
}
