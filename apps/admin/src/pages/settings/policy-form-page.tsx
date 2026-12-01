import type { PolicyAuthority, StorefrontContentSection } from '@shoppp/contracts'
import { Alert, App, Button, DatePicker, Form, Input, Select } from 'antd'
import dayjs from 'dayjs'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import { createPolicy, reviewPolicy, updatePolicy } from '../../services/platform/api'
import { parseFormModeParams } from '../../routes/form-route-contract'
import { StructuredContentEditor } from '../../shared/content/structured-content-editor'
import { suggestEnglishSlug } from '../../shared/content/suggest-english-slug'
import { useI18n } from '../../shared/contexts/i18n-context'
import { localizeApiError } from '../../shared/i18n/api-error'
import { BasicCrudFormRecipe, type BasicCrudFormSpec } from '../../shared/template-kit/form'
import {
  goBackOrCloseWindow,
  useFormModeAccess,
  useListRefreshChannel,
} from '../../shared/template-kit/hooks'
import { policyFormPath, policyRefreshChannel } from './policy-navigation'

void React

type Values = {
  effectiveDate: dayjs.Dayjs
  kind: PolicyAuthority['kind']
  sections: StorefrontContentSection[]
  slug: string
  title: string
}
const policyValues = (policy?: PolicyAuthority): Values => ({
  effectiveDate: policy ? dayjs(policy.effectiveDate) : dayjs(),
  kind: policy?.kind ?? 'privacy',
  sections: structuredClone(policy?.sections ?? []),
  slug: policy?.slug ?? '',
  title: policy?.title ?? '',
})

const PolicyForm = () => {
  const { t } = useI18n()
  const { modal } = App.useApp()
  const { role, permissions } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { parsedMode, modeView, isReadonly, permissionDenied } = useFormModeAccess({
    role,
    grantedPermissions: permissions,
    permissions: { read: 'policies.read', write: 'policies.write' },
    searchParams: params,
  })
  const id = parsedMode.ok ? parsedMode.resourceKey : undefined
  const fromGuide = params.get('from') === 'setup-guide'
  const denied = permissionDenied || !hasPermission(role, 'policies.read', permissions)
  const [form] = Form.useForm<Values>()
  const [defaults] = useState(() => policyValues())
  const [current, setCurrent] = useState<PolicyAuthority | undefined>()
  const [loading, setLoading] = useState(Boolean(id))
  const [readError, setReadError] = useState<ApiError | null>(null)
  const [writeError, setWriteError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)
  const alive = useRef(false)
  const lock = useRef(false)
  const { publishRefresh } = useListRefreshChannel(policyRefreshChannel)
  const conflict = writeError?.code === 'policy_conflict'
  const back = () =>
    goBackOrCloseWindow(`/settings/policies${fromGuide ? '?from=setup-guide' : ''}`)

  const load = useCallback(async () => {
    if (!id || denied) return
    setLoading(true)
    setReadError(null)
    try {
      const next = await reviewPolicy(id)
      if (alive.current) {
        setCurrent(next.current)
        setWriteError(null)
      }
    } catch (cause) {
      if (alive.current) setReadError(normalizeApiError(cause))
    } finally {
      if (alive.current) setLoading(false)
    }
  }, [denied, id])
  useEffect(() => {
    alive.current = true
    const timer = window.setTimeout(() => void load(), 0)
    return () => {
      alive.current = false
      window.clearTimeout(timer)
    }
  }, [load])
  useEffect(() => {
    if (current && !isReadonly) form.setFieldsValue(policyValues(current))
  }, [current, form, isReadonly])

  const save = async (values: Values) => {
    if (
      denied ||
      isReadonly ||
      lock.current ||
      !alive.current ||
      conflict ||
      (id && current?.id !== id)
    )
      return
    lock.current = true
    setBusy(true)
    setWriteError(null)
    try {
      const input = {
        effectiveDate: values.effectiveDate.format('YYYY-MM-DD'),
        kind: values.kind,
        reason: '',
        sections: values.sections,
        slug: values.slug,
        title: values.title,
      }
      const saved = current
        ? await updatePolicy(current.id, { ...input, expectedVersion: current.version })
        : await createPolicy(input)
      if (!alive.current) return
      publishRefresh()
      modal.success({
        title: t('Policy draft saved'),
        okText: t('Confirm'),
        closable: true,
        onOk: back,
      })
      if (current) {
        setCurrent(saved)
      } else void navigate(policyFormPath('modify', fromGuide, saved.id), { replace: true })
    } catch (cause) {
      if (!alive.current) return
      const error = normalizeApiError(cause)
      if (error.code === 'policy_slug_conflict') {
        form.setFields([{ name: 'slug', errors: [localizeApiError(error, t)] }])
        form.scrollToField('slug', { focus: true })
      } else setWriteError(error)
    } finally {
      lock.current = false
      if (alive.current) setBusy(false)
    }
  }

  const spec: BasicCrudFormSpec<Values> = {
    title: id ? t('Edit policy') : t('New policy'),
    form,
    initialValues: defaults,
    parsedMode,
    modeView,
    permissionDenied: denied,
    isReadonly: isReadonly || conflict,
    detailLoading: loading,
    detailError: readError,
    saveLoading: busy,
    stateCopy: { submitSuccessMessage: t('Policy draft saved') },
    onBackToList: () => {
      if (lock.current) return
      const baseline = current ? policyValues(current) : defaults
      const values = form.getFieldsValue(true)
      const dirty =
        !isReadonly &&
        !denied &&
        !loading &&
        !readError &&
        form.isFieldsTouched() &&
        (values.title !== baseline.title ||
          values.slug !== baseline.slug ||
          values.kind !== baseline.kind ||
          values.effectiveDate?.format('YYYY-MM-DD') !==
            baseline.effectiveDate.format('YYYY-MM-DD') ||
          JSON.stringify(values.sections) !== JSON.stringify(baseline.sections))
      if (!dirty) return back()
      modal.confirm({
        title: t('Unsaved changes'),
        content: t('Unsaved changes will be discarded.'),
        okText: t('Discard and leave'),
        cancelText: t('Continue editing'),
        onOk: back,
      })
    },
    onRetryDetail: () => void load(),
    onResetAll: () => {
      form.resetFields()
      form.setFieldsValue(policyValues(current))
      setWriteError((error) => (error?.code === 'policy_conflict' ? error : null))
    },
    onSubmit: save,
    contentWidthPreset: 'compact',
    renderFields: () => (
      <>
        <Form.Item name="kind" label={t('Policy type')} rules={[{ required: true }]}>
          <Select
            options={['privacy', 'returns', 'shipping', 'terms'].map((value) => ({
              value,
              label: t(value),
            }))}
          />
        </Form.Item>
        <Form.Item
          name="title"
          label={t('Title')}
          rules={[{ required: true, whitespace: true, max: 160 }]}
        >
          <Input
            onBlur={(event) => {
              if (id || form.isFieldTouched('slug') || form.getFieldValue('slug')) return
              const suggested = suggestEnglishSlug(event.target.value)
              if (suggested) form.setFieldValue('slug', suggested)
            }}
          />
        </Form.Item>
        <Form.Item
          name="slug"
          label={t('URL suffix')}
          rules={[
            { required: true, max: 160 },
            {
              pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
              message: t('Use lowercase URL-safe text.'),
            },
          ]}
        >
          <Input />
        </Form.Item>
        <Form.Item name="effectiveDate" label={t('Effective date')} rules={[{ required: true }]}>
          <DatePicker className="w-full" />
        </Form.Item>
        <Form.Item
          label={t('Structured content')}
          name="sections"
          rules={[{ required: true, type: 'array', min: 1, max: 40 }]}
        >
          <StructuredContentEditor disabled={busy || isReadonly || conflict} />
        </Form.Item>
      </>
    ),
    renderAfterForm: writeError && (
      <Alert
        type="error"
        showIcon
        title={localizeApiError(writeError, t)}
        action={
          writeError.code === 'policy_conflict' ? (
            <Button
              disabled={busy}
              onClick={() =>
                modal.confirm({
                  title: t('Reload and discard local edits'),
                  content: t('Unsaved changes will be discarded.'),
                  okText: t('Reload'),
                  cancelText: t('Cancel'),
                  onOk: load,
                })
              }
            >
              {t('Reload')}
            </Button>
          ) : undefined
        }
      />
    ),
  }
  return <BasicCrudFormRecipe spec={spec} />
}

export const PolicyFormPage = () => {
  const { search } = useLocation()
  const { role, permissions } = useAuth()
  const [params] = useSearchParams()
  const parsed = parseFormModeParams(params)
  if (parsed.ok && parsed.mode === 'readonly' && parsed.resourceKey) {
    const listParams = new URLSearchParams(params)
    listParams.delete('mode')
    listParams.delete('id')
    listParams.delete('resourceKey')
    listParams.set('review', parsed.resourceKey)
    return <Navigate replace to={`/settings/policies?${listParams}`} />
  }
  return <PolicyForm key={`${search}:${role}:${permissions?.join(',')}`} />
}
