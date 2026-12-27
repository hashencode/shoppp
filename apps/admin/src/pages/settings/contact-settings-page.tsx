import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import {
  contactSocialPlatformLabels,
  type ContactProfile,
  type ContactSettings,
} from '@shoppp/contracts'
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  Select,
  Switch,
  Typography,
} from 'antd'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import { getFormModeViewModel } from '../../routes/form-route-contract'
import { fetchContactSettings, updateContactSettings } from '../../services/platform/api'
import { FormSubmitToolbar } from '../../shared/components/form-submit-toolbar'
import { useCurrentTranslate, useI18n } from '../../shared/contexts/i18n-context'
import { useLocalizedApiError } from '../../shared/i18n/api-error'
import { FORM_ERROR_SCROLL_OPTIONS, TemplateFormStateGate } from '../../shared/template-kit/form'
import { FORM_CARD_BODY_WIDTH_CLASS_NAME } from '../../shared/template-kit/form/form-content-width'
import { SettingsFormLayout } from './settings-form-layout'
import { ContactRowActions } from './contact-row-actions'
import { ContactLocationsField } from './contact-location-drawer'
import { getTimeZoneOptions } from '../../shared/utils/time-zones'

void React

type FormValues = {
  supportEmail: string
  privacyContactEmail: string
  profile: ContactProfile
}

const optional = (value: string | null | undefined) => value?.trim() || null
const phonePattern = /^\+[1-9]\d{1,14}$/
const httpsRule = (message: string) => ({
  validator: (_: unknown, value: string | null | undefined) => {
    if (!value) return Promise.resolve()
    try {
      const url = new URL(value)
      if (url.protocol === 'https:' && !url.username && !url.password) return Promise.resolve()
    } catch {
      /* The validation message below covers malformed URLs. */
    }
    return Promise.reject(new Error(message))
  },
})
const weekdayOptions = [
  ['monday', 'Monday'],
  ['tuesday', 'Tuesday'],
  ['wednesday', 'Wednesday'],
  ['thursday', 'Thursday'],
  ['friday', 'Friday'],
  ['saturday', 'Saturday'],
  ['sunday', 'Sunday'],
] as const
const socialPlatformOptions = Object.entries(contactSocialPlatformLabels).map(([value, label]) => ({
  label,
  value,
}))
type SocialPlatform = ContactProfile['socials'][number]['platform']
const newServiceRange = (): Extract<
  NonNullable<ContactProfile['serviceHours']>,
  { kind: 'weekly' }
>['ranges'][number] => ({
  id: crypto.randomUUID(),
  startDay: 'monday',
  endDay: 'friday',
  startTime: '09:00',
  endTime: '18:00',
})
const newSocial = (platform: SocialPlatform): ContactProfile['socials'][number] => ({
  id: crypto.randomUUID(),
  platform,
  label: contactSocialPlatformLabels[platform],
  url: '',
  visible: false,
})

const formatServiceHours = (serviceHours: ContactProfile['serviceHours']) => {
  if (!serviceHours) return '—'
  if (serviceHours.kind === 'legacy') return serviceHours.text
  return serviceHours.ranges
    .map((range) => {
      const startDay = weekdayOptions.find(([value]) => value === range.startDay)?.[1]
      const endDay = weekdayOptions.find(([value]) => value === range.endDay)?.[1]
      return `${startDay}–${endDay}, ${range.startTime}–${range.endTime}`
    })
    .join('; ')
}

export const ContactSettingsPage = () => {
  const { message } = App.useApp()
  const { t } = useI18n()
  const translateNow = useCurrentTranslate()
  const localizeError = useLocalizedApiError()
  const navigate = useNavigate()
  const { role, permissions } = useAuth()
  const canRead = hasPermission(role, 'settings.read', permissions)
  const canWrite = hasPermission(role, 'settings.write', permissions)
  const [form] = Form.useForm<FormValues>()
  const [locationEditing, setLocationEditing] = useState(false)
  const [serviceHours, setServiceHours] = useState<ContactProfile['serviceHours']>(null)
  const socials = Form.useWatch(['profile', 'socials'], form) ?? []
  const replaceServiceHours = (value: ContactProfile['serviceHours']) => {
    setServiceHours(value)
    const profile = form.getFieldValue('profile')
    form.setFieldsValue({
      profile: {
        ...profile,
        serviceHours: value,
        timeZone: value ? profile.timeZone : null,
      },
    })
  }
  const [settings, setSettings] = useState<ContactSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const mutationLock = useRef(false)
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [saveError, setSaveError] = useState<ApiError | null>(null)
  const [latest, setLatest] = useState<ContactSettings | null>(null)
  const [comparing, setComparing] = useState(false)
  const request = useRef(0)

  const load = useCallback(async () => {
    const current = ++request.current
    setLoading(true)
    setLoadError(null)
    try {
      const result = await fetchContactSettings()
      if (current !== request.current) return
      setSettings(result)
      setServiceHours(result.profile.serviceHours)
      setSaveError(null)
      setLatest(null)
      form.setFieldsValue({
        profile: result.profile,
        supportEmail: result.supportEmail,
        privacyContactEmail: result.privacyContactEmail,
      })
    } catch (error) {
      if (current === request.current) setLoadError(normalizeApiError(error))
    } finally {
      if (current === request.current) setLoading(false)
    }
  }, [form])

  const compareLatest = async () => {
    setComparing(true)
    try {
      setLatest(await fetchContactSettings())
    } catch (error) {
      setSaveError(normalizeApiError(error))
    } finally {
      setComparing(false)
    }
  }

  const replaceWithLatest = () => {
    if (!latest) return
    setSettings(latest)
    setServiceHours(latest.profile.serviceHours)
    form.setFieldsValue({
      profile: latest.profile,
      supportEmail: latest.supportEmail,
      privacyContactEmail: latest.privacyContactEmail,
    })
    setLatest(null)
    setSaveError(null)
  }

  useEffect(() => {
    if (!canRead) return
    const timer = window.setTimeout(() => void load(), 0)
    return () => {
      window.clearTimeout(timer)
      request.current += 1
    }
  }, [canRead, load])

  const save = async (values: FormValues) => {
    if (!canWrite || !settings || saving || mutationLock.current || locationEditing) return
    mutationLock.current = true
    setSaving(true)
    setSaveError(null)
    const profile: ContactProfile = {
      ...values.profile,
      publicPhone: optional(values.profile.publicPhone),
      serviceHours: values.profile.serviceHours ?? null,
      timeZone: optional(values.profile.timeZone),
      locations: (values.profile.locations ?? []).map((location) => ({
        ...location,
        phone: optional(location.phone),
        email: optional(location.email),
        mapUrl: optional(location.mapUrl),
      })),
      socials: (values.profile.socials ?? []).map((social) => ({
        ...social,
        label: contactSocialPlatformLabels[social.platform],
      })),
    }
    try {
      const updated = await updateContactSettings({
        profile,
        supportEmail: values.supportEmail,
        privacyContactEmail: values.privacyContactEmail,
        expectedLaunchVersion: settings.launchVersion,
        expectedProfileVersion: settings.profileVersion,
      })
      setSettings(updated)
      setServiceHours(updated.profile.serviceHours)
      setLatest(null)
      form.setFieldsValue({
        profile: updated.profile,
        supportEmail: updated.supportEmail,
        privacyContactEmail: updated.privacyContactEmail,
      })
      void message.success(translateNow('Contact settings saved and audited.'))
    } catch (error) {
      setSaveError(normalizeApiError(error))
    } finally {
      mutationLock.current = false
      setSaving(false)
    }
  }

  const mode = canWrite ? 'modify' : 'readonly'
  const modeView = getFormModeViewModel(mode)

  return (
    <SettingsFormLayout>
      <TemplateFormStateGate
        parsedMode={{ ok: true, mode, resourceKey: 'contact-settings' }}
        modeView={modeView}
        permissionDenied={!canRead}
        detailLoading={loading}
        detailError={loadError}
        onBackToList={() => navigate('/')}
        onRetryDetail={() => void load()}
      >
        {settings ? (
          <Form<FormValues>
            form={form}
            layout="vertical"
            className="space-y-4"
            onFinish={(values) => void save(values)}
            onFinishFailed={({ errorFields }) => {
              const firstInvalid = [...errorFields].sort((left, right) => {
                const leftField = document.getElementById(left.name.join('_'))
                const rightField = document.getElementById(right.name.join('_'))
                if (!leftField || !rightField) return 0
                if (leftField === rightField) return 0
                return leftField.compareDocumentPosition(rightField) &
                  Node.DOCUMENT_POSITION_FOLLOWING
                  ? -1
                  : 1
              })[0]?.name
              if (firstInvalid) form.scrollToField(firstInvalid, FORM_ERROR_SCROLL_OPTIONS)
            }}
            disabled={!canWrite || saving}
          >
            <Card
              title={t('Contact channels')}
              classNames={{ body: FORM_CARD_BODY_WIDTH_CLASS_NAME.compact }}
            >
              <div className="space-y-6">
                {(
                  [
                    [
                      'supportEmail',
                      'Support email',
                      'publishSupportEmail',
                      'Show support email publicly',
                    ],
                    [
                      'privacyContactEmail',
                      'Privacy contact email',
                      'publishPrivacyEmail',
                      'Show privacy email publicly',
                    ],
                  ] as const
                ).map(([name, label, visibility, visibilityLabel]) => (
                  <div key={name} className="space-y-2">
                    <Form.Item
                      name={name}
                      label={t(label)}
                      rules={[{ required: true, type: 'email' }]}
                      className="!mb-0"
                    >
                      <Input type="email" />
                    </Form.Item>
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <Form.Item name={['profile', visibility]} valuePropName="checked" noStyle>
                        <Switch />
                      </Form.Item>
                      {t(visibilityLabel)}
                    </label>
                  </div>
                ))}
                <Form.Item
                  name={['profile', 'publicPhone']}
                  className="!mb-0"
                  label={t('Public phone')}
                  rules={[
                    {
                      pattern: phonePattern,
                      message: t('Use an international phone number, such as +12025550123.'),
                    },
                  ]}
                >
                  <Input type="tel" placeholder="+12025550123" />
                </Form.Item>
              </div>
            </Card>
            <Card
              title={t('Service hours')}
              classNames={{ body: FORM_CARD_BODY_WIDTH_CLASS_NAME.compact }}
            >
              <div className="flex flex-col gap-6">
                {serviceHours?.kind === 'legacy' ? (
                  <Alert
                    className="mb-4"
                    type="info"
                    showIcon
                    title={t('Saved service hours')}
                    description={serviceHours.text}
                    action={
                      canWrite ? (
                        <Button
                          onClick={() => {
                            replaceServiceHours({
                              kind: 'weekly',
                              ranges: [newServiceRange()],
                            })
                          }}
                        >
                          {t('Set a weekly schedule')}
                        </Button>
                      ) : undefined
                    }
                  />
                ) : serviceHours?.kind === 'weekly' ? (
                  <>
                    <Form.Item name={['profile', 'serviceHours', 'kind']} hidden>
                      <Input />
                    </Form.Item>
                    <Form.List name={['profile', 'serviceHours', 'ranges']}>
                      {(fields, { add, remove }) => (
                        <div className="space-y-5">
                          {fields.map((field, index) => (
                            <div
                              key={field.key}
                              className="space-y-4 border-0 border-b border-solid border-[var(--ant-color-border-secondary)] pb-5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <Typography.Text strong>
                                  {t('Service window {number}', { number: index + 1 })}
                                </Typography.Text>
                                {canWrite ? (
                                  <Button
                                    type="text"
                                    danger
                                    icon={<DeleteOutlined />}
                                    aria-label={t('Remove service window')}
                                    onClick={() => {
                                      if (fields.length === 1) replaceServiceHours(null)
                                      else remove(field.name)
                                    }}
                                  />
                                ) : null}
                              </div>
                              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-x-4 gap-y-4">
                                <Form.Item name={[field.name, 'id']} hidden>
                                  <Input />
                                </Form.Item>
                                <Form.Item
                                  name={[field.name, 'startDay']}
                                  className="!mb-0"
                                  label={t('Start weekday')}
                                  rules={[{ required: true }]}
                                >
                                  <Select
                                    options={weekdayOptions.map(([value, label]) => ({
                                      value,
                                      label: t(label),
                                    }))}
                                  />
                                </Form.Item>
                                <Form.Item
                                  name={[field.name, 'endDay']}
                                  className="!mb-0"
                                  label={t('End weekday')}
                                  dependencies={[
                                    ['profile', 'serviceHours', 'ranges', field.name, 'startDay'],
                                  ]}
                                  rules={[
                                    { required: true },
                                    ({ getFieldValue }) => ({
                                      validator: (_, value) => {
                                        const start = getFieldValue([
                                          'profile',
                                          'serviceHours',
                                          'ranges',
                                          field.name,
                                          'startDay',
                                        ])
                                        const order = weekdayOptions.map(([day]) => day)
                                        return order.indexOf(value) >= order.indexOf(start)
                                          ? Promise.resolve()
                                          : Promise.reject(
                                              new Error(
                                                t(
                                                  'The ending weekday must not be before the starting weekday.'
                                                )
                                              )
                                            )
                                      },
                                    }),
                                  ]}
                                >
                                  <Select
                                    options={weekdayOptions.map(([value, label]) => ({
                                      value,
                                      label: t(label),
                                    }))}
                                  />
                                </Form.Item>
                                <Form.Item
                                  name={[field.name, 'startTime']}
                                  className="!mb-0"
                                  label={t('Start time')}
                                  rules={[{ required: true }]}
                                >
                                  <Input type="time" />
                                </Form.Item>
                                <Form.Item
                                  name={[field.name, 'endTime']}
                                  className="!mb-0"
                                  label={t('End time')}
                                  dependencies={[
                                    ['profile', 'serviceHours', 'ranges', field.name, 'startTime'],
                                  ]}
                                  rules={[
                                    { required: true },
                                    ({ getFieldValue }) => ({
                                      validator: (_, value) =>
                                        value !==
                                        getFieldValue([
                                          'profile',
                                          'serviceHours',
                                          'ranges',
                                          field.name,
                                          'startTime',
                                        ])
                                          ? Promise.resolve()
                                          : Promise.reject(
                                              new Error(
                                                t('The start and end times must be different.')
                                              )
                                            ),
                                    }),
                                  ]}
                                >
                                  <Input type="time" />
                                </Form.Item>
                              </div>
                            </div>
                          ))}
                          <Button
                            type="dashed"
                            block
                            icon={<PlusOutlined aria-hidden="true" />}
                            onClick={() => add(newServiceRange())}
                          >
                            {t('Add service window')}
                          </Button>
                        </div>
                      )}
                    </Form.List>
                  </>
                ) : (
                  <Button
                    type="dashed"
                    block
                    icon={<PlusOutlined aria-hidden="true" />}
                    onClick={() => {
                      replaceServiceHours({
                        kind: 'weekly',
                        ranges: [newServiceRange()],
                      })
                    }}
                  >
                    {t('Add service hours')}
                  </Button>
                )}
                {serviceHours ? (
                  <Form.Item
                    name={['profile', 'timeZone']}
                    required
                    className="!mb-0"
                    label={t('Time zone')}
                    dependencies={[['profile', 'serviceHours']]}
                    rules={[
                      ({ getFieldValue }) => ({
                        validator: (_, value) =>
                          Boolean(value) === Boolean(getFieldValue(['profile', 'serviceHours']))
                            ? Promise.resolve()
                            : Promise.reject(
                                new Error(t('Choose a time zone when adding service hours.'))
                              ),
                      }),
                    ]}
                  >
                    <Select
                      allowClear
                      showSearch
                      optionFilterProp="label"
                      options={getTimeZoneOptions(settings.profile.timeZone)}
                      placeholder={t('Select a time zone')}
                    />
                  </Form.Item>
                ) : null}
              </div>
            </Card>
            <Card
              title={t('Physical locations')}
              classNames={{ body: FORM_CARD_BODY_WIDTH_CLASS_NAME.compact }}
            >
              <Form.Item name={['profile', 'locations']} className="!mb-0">
                <ContactLocationsField
                  readOnly={!canWrite}
                  busy={saving}
                  onEditingChange={setLocationEditing}
                />
              </Form.Item>
            </Card>
            <Card
              title={t('Social links')}
              classNames={{ body: FORM_CARD_BODY_WIDTH_CLASS_NAME.compact }}
            >
              <Typography.Paragraph type="secondary">
                {t('Only published HTTPS links appear to shoppers, in this order.')}
              </Typography.Paragraph>
              <Form.List name={['profile', 'socials']}>
                {(fields, { add, remove, move }) => (
                  <div className="space-y-5">
                    {fields.map((field, index) => (
                      <div
                        key={field.key}
                        className="space-y-4 border-0 border-b border-solid border-[var(--ant-color-border-secondary)] pb-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <Typography.Text strong>
                            {t('Social link {number}', { number: index + 1 })}
                          </Typography.Text>
                          {canWrite ? (
                            <ContactRowActions
                              index={index}
                              count={fields.length}
                              disabled={saving}
                              removeLabel={t('Remove social link')}
                              onMove={(offset) => move(index, index + offset)}
                              onRemove={() => remove(field.name)}
                            />
                          ) : null}
                        </div>
                        <Form.Item name={[field.name, 'id']} hidden>
                          <Input />
                        </Form.Item>
                        <div className="space-y-4">
                          <Form.Item
                            name={[field.name, 'platform']}
                            className="!mb-0"
                            label={t('Platform')}
                            rules={[
                              { required: true },
                              ({ getFieldValue }) => ({
                                validator: (_, value) => {
                                  const values = getFieldValue(['profile', 'socials']) ?? []
                                  return values.filter(
                                    (social: ContactProfile['socials'][number]) =>
                                      social.platform === value
                                  ).length <= 1
                                    ? Promise.resolve()
                                    : Promise.reject(
                                        new Error(t('Each social platform can only be added once.'))
                                      )
                                },
                              }),
                            ]}
                          >
                            <Select options={socialPlatformOptions} />
                          </Form.Item>
                          <Form.Item name={[field.name, 'label']} hidden>
                            <Input />
                          </Form.Item>
                          <Form.Item
                            name={[field.name, 'url']}
                            className="!mb-0"
                            label={t('Destination URL')}
                            rules={[{ required: true }, httpsRule(t('Enter an HTTPS URL.'))]}
                          >
                            <Input type="url" />
                          </Form.Item>
                          <label className="inline-flex cursor-pointer items-center gap-2">
                            <Form.Item
                              name={[field.name, 'visible']}
                              valuePropName="checked"
                              noStyle
                            >
                              <Switch />
                            </Form.Item>
                            {t('Publish social link')}
                          </label>
                        </div>
                      </div>
                    ))}
                    <Button
                      type="dashed"
                      block
                      icon={<PlusOutlined aria-hidden="true" />}
                      disabled={fields.length >= socialPlatformOptions.length}
                      onClick={() => {
                        const used = new Set(socials.map((social) => social.platform))
                        const available = socialPlatformOptions.find(
                          ({ value }) => !used.has(value as SocialPlatform)
                        )?.value as SocialPlatform | undefined
                        if (available) add(newSocial(available))
                      }}
                    >
                      {t('Add social link')}
                    </Button>
                  </div>
                )}
              </Form.List>
            </Card>
            {saveError || latest || !canWrite ? (
              <Card classNames={{ body: FORM_CARD_BODY_WIDTH_CLASS_NAME.compact }}>
                {saveError ? (
                  <Alert
                    className="mb-4"
                    type={saveError.status === 409 ? 'warning' : 'error'}
                    showIcon
                    title={t(
                      saveError.status === 409
                        ? 'Contact settings changed since you opened this page.'
                        : 'Contact settings could not be saved.'
                    )}
                    description={t(
                      saveError.status === 409
                        ? 'Your edits are still here. Compare the latest values before replacing this form.'
                        : localizeError(saveError)
                    )}
                    action={
                      saveError.status === 409 ? (
                        <Button loading={comparing} onClick={() => void compareLatest()}>
                          {t('Compare current values')}
                        </Button>
                      ) : undefined
                    }
                  />
                ) : null}
                {latest ? (
                  <Alert
                    className="mb-4"
                    type="info"
                    showIcon
                    title={t('Current saved contact values')}
                    description={
                      <div className="space-y-3">
                        <Descriptions
                          size="small"
                          column={1}
                          styles={{ content: { overflowWrap: 'anywhere' } }}
                          items={[
                            {
                              key: 'support',
                              label: t('Support email'),
                              children: latest.supportEmail,
                            },
                            {
                              key: 'privacy',
                              label: t('Privacy contact email'),
                              children: latest.privacyContactEmail,
                            },
                            {
                              key: 'phone',
                              label: t('Public phone'),
                              children: latest.profile.publicPhone || '—',
                            },
                            {
                              key: 'hours',
                              label: t('Service hours'),
                              children: formatServiceHours(latest.profile.serviceHours),
                            },
                            {
                              key: 'timeZone',
                              label: t('Time zone'),
                              children: latest.profile.timeZone || '—',
                            },
                          ]}
                        />
                        {latest.profile.locations.map((location) => (
                          <p key={location.id}>
                            {t('Location name')}: {location.name} — {location.address};{' '}
                            {location.phone || '—'}; {location.email || '—'};{' '}
                            {location.mapUrl || '—'}
                          </p>
                        ))}
                        {latest.profile.socials.map((social) => (
                          <p key={social.id}>
                            {t('Platform')}: {social.platform} — {social.label}: {social.url}
                          </p>
                        ))}
                        <Button onClick={replaceWithLatest}>
                          {t('Replace my edits with current values')}
                        </Button>
                      </div>
                    }
                  />
                ) : null}
                {!canWrite ? (
                  <Typography.Paragraph type="secondary">
                    {t('You can view these settings but cannot change them.')}
                  </Typography.Paragraph>
                ) : null}
              </Card>
            ) : null}
            {modeView.showActions ? (
              <FormSubmitToolbar
                submitLabel={t('Save contact settings')}
                submitHtmlType="submit"
                submitLoading={saving}
                submitDisabled={saving || !canWrite || locationEditing}
                resetLabel={t('Reset changes')}
                resetDisabled={saving || !canWrite || locationEditing}
                onReset={() => {
                  if (saving || locationEditing) return
                  setServiceHours(settings.profile.serviceHours)
                  form.setFieldsValue({
                    profile: settings.profile,
                    supportEmail: settings.supportEmail,
                    privacyContactEmail: settings.privacyContactEmail,
                  })
                }}
              />
            ) : null}
          </Form>
        ) : (
          <Alert
            type="error"
            showIcon
            title={t('Contact settings could not be loaded.')}
            action={<Button onClick={() => void load()}>{t('Retry')}</Button>}
          />
        )}
      </TemplateFormStateGate>
    </SettingsFormLayout>
  )
}
