import { formatAdminRoleName, type AdminRole, type AdminUser } from '@shoppp/contracts'
import { Alert, Button, Form, Input, Select, App } from 'antd'
import React, { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import { fetchAdminRoles, fetchAdminUser, updateAdminUser } from '../../services/iam/api'
import { localizeApiError } from '../../shared/i18n/api-error'
import { useI18n } from '../../shared/contexts/i18n-context'

import { CrudFormDrawerRecipe } from '../../shared/template-kit/recipes/crud-form-drawer-recipe'
import { BasicCrudFormRecipe } from '../../shared/template-kit/recipes/basic-crud-form-recipe'
import { getFormModeViewModel } from '../../routes/form-route-contract'

void React

type UserValues = { displayName: string; roleId: string; status: 'active' | 'disabled' }

const invariantMessage = (code: string, fallback: string, t: (message: string) => string) => {
  if (code === 'last_admin_change_denied')
    return t(
      'This is the last enabled protected administrator. Create or enable another administrator first.'
    )
  if (code === 'self_user_change_denied') return t('You cannot change your own role or status.')
  if (code === 'protected_admin_change_denied')
    return t('Only a protected administrator can change this administrator.')
  return fallback
}

export const UserDetailPage = ({
  resourceId,
  onClose,
  onSaved,
}: { resourceId?: string; onClose?: () => void; onSaved?: () => Promise<void> } = {}) => {
  const { message, modal } = App.useApp()
  const { id: routeId = '' } = useParams()
  const id = resourceId ?? routeId
  const navigate = useNavigate()
  const { locale, t } = useI18n()
  const { permissions, role: roleKey, session } = useAuth()
  const canWrite = hasPermission(roleKey, 'iam.users.write', permissions)
  const canReadRoles = hasPermission(roleKey, 'iam.roles.read', permissions)
  const [loadedUser, setUser] = useState<AdminUser | null>(null)
  const user = loadedUser?.id === id ? loadedUser : null
  const [roles, setRoles] = useState<AdminRole[]>([])
  const [roleError, setRoleError] = useState<ApiError | null>(null)
  const [rolesReady, setRolesReady] = useState(false)
  const roleRequest = useRef(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const saveLock = useRef(false)
  const confirmationModal = useRef<ReturnType<typeof modal.confirm> | null>(null)
  const [confirming, setConfirming] = useState(false)
  const alive = useRef(true)
  const generation = useRef(0)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      generation.current += 1
      confirmationModal.current?.destroy()
    }
  }, [])
  const [detailError, setDetailError] = useState<ApiError | null>(null)
  const [writeError, setWriteError] = useState<ApiError | null>(null)
  const [reloadedConflict, setReloadedConflict] = useState(false)
  const [form] = Form.useForm<UserValues>()
  const detailsId = useId()

  const isSelf = session?.identityId === id

  const load = useCallback(async () => {
    const requestGeneration = ++generation.current
    setLoading(true)
    setDetailError(null)
    setWriteError(null)
    setReloadedConflict(false)
    try {
      const nextUser = await fetchAdminUser(id)
      if (!alive.current || requestGeneration !== generation.current) return false
      setUser(nextUser)
      return true
    } catch (cause) {
      if (alive.current && requestGeneration === generation.current) {
        setUser(null)
        setDetailError(normalizeApiError(cause))
      }
      return false
    } finally {
      if (alive.current && requestGeneration === generation.current) setLoading(false)
    }
  }, [id])

  const loadRoles = useCallback(async () => {
    const request = ++roleRequest.current
    setRoleError(null)
    setRolesReady(false)
    try {
      const result = await fetchAdminRoles({ page: 1, pageSize: 100 })
      if (!alive.current || roleRequest.current !== request) return
      setRoles(result.items)
      setRolesReady(true)
    } catch (cause) {
      if (alive.current && roleRequest.current === request) setRoleError(normalizeApiError(cause))
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const canSelectRole = canReadRoles && canWrite && !isSelf
  useEffect(() => {
    if (!canSelectRole) return
    const timer = window.setTimeout(() => void loadRoles(), 0)
    return () => {
      window.clearTimeout(timer)
      roleRequest.current += 1
    }
  }, [canSelectRole, loadRoles])

  useEffect(() => {
    if (!user) return
    form.setFieldsValue({
      displayName: user.displayName,
      roleId: user.role.id,
      status: user.status,
    })
  }, [form, user])

  const assignableRoles = roles.filter(
    (candidate) =>
      candidate.enabled &&
      (!candidate.protected || session?.role.protected === true) &&
      candidate.permissions.every((permission) => permissions?.includes(permission))
  )

  const save = async (values: UserValues) => {
    if (!alive.current || !user || !canWrite || isSelf || saveLock.current)
      return {
        success: false as const,
        error: normalizeApiError(new Error('This user cannot be edited.')),
      }
    saveLock.current = true
    setSaving(true)
    setWriteError(null)
    setReloadedConflict(false)
    try {
      const updated = await updateAdminUser(user.id, {
        displayName: values.displayName.trim(),
        enabled: values.status === 'active',
        expectedVersion: user.version,
        ...(values.roleId !== user.role.id ? { roleId: values.roleId } : {}),
      })
      setUser(updated)
      form.setFieldsValue({
        displayName: updated.displayName,
        roleId: updated.role.id,
        status: updated.status,
      })
      return { success: true as const }
    } catch (cause) {
      const apiError = normalizeApiError(cause)
      if (apiError.code === 'stale_user_version') {
        if (await load()) setReloadedConflict(true)
        return { cancelled: true as const }
      }
      if (!onClose) setWriteError(apiError)
      return { success: false as const, error: apiError }
    } finally {
      saveLock.current = false
      if (alive.current) setSaving(false)
    }
  }

  const details = user ? (
    <section>
      <h3 className="mb-4 text-sm font-medium">{t('Account details')}</h3>
      <Form.Item label={t('Email')} htmlFor={`${detailsId}-email`}>
        <Input id={`${detailsId}-email`} value={user.email} readOnly variant="filled" />
      </Form.Item>
      <Form.Item label={t('Updated')} htmlFor={`${detailsId}-updated`}>
        <Input
          id={`${detailsId}-updated`}
          value={new Date(user.updatedAt).toLocaleString(locale)}
          readOnly
          variant="filled"
        />
      </Form.Item>
    </section>
  ) : null
  const fields = (
    <>
      <Form.Item name="displayName" label={t('Display name')} rules={[{ required: true }]}>
        <Input />
      </Form.Item>
      <Form.Item name="roleId" label={t('Role')} rules={[{ required: true }]}>
        <Select
          disabled={!canSelectRole || !rolesReady}
          options={[
            ...(user
              ? [
                  {
                    label: formatAdminRoleName(user.role, locale),
                    value: user.role.id,
                    disabled: !assignableRoles.some((role) => role.id === user.role.id),
                  },
                ]
              : []),
            ...(canSelectRole && rolesReady
              ? assignableRoles
                  .filter((role) => role.id !== user?.role.id)
                  .map((role) => ({
                    label: formatAdminRoleName(role, locale),
                    value: role.id,
                  }))
              : []),
          ]}
        />
      </Form.Item>
      <Form.Item name="status" label={t('Status')} rules={[{ required: true }]}>
        <Select
          options={[
            { label: t('Active'), value: 'active' },
            { label: t('Disabled'), value: 'disabled' },
          ]}
        />
      </Form.Item>
    </>
  )
  const submit = async (values: UserValues) => {
    if (!alive.current || !user || !canWrite || isSelf || saveLock.current || confirming)
      return {
        success: false as const,
        error: normalizeApiError(new Error('This user cannot be edited.')),
      }
    if (values.roleId === user.role.id && values.status === user.status) return save(values)
    setConfirming(true)
    return new Promise<Awaited<ReturnType<typeof save>> | { cancelled: true }>((resolve) => {
      let result: Awaited<ReturnType<typeof save>> | { cancelled: true } = { cancelled: true }
      const confirmationGeneration = generation.current
      confirmationModal.current = modal.confirm({
        title: t('Confirm access change'),
        content: t('The new access applies the next time this staff member uses the admin.'),
        okText: t('Confirm change'),
        okButtonProps: { danger: values.status === 'disabled' },
        onOk: async () => {
          if (confirmationGeneration !== generation.current || !alive.current) return
          confirmationModal.current?.update({
            cancelButtonProps: { disabled: true },
            keyboard: false,
            mask: { closable: false },
          })
          result = await save(values)
        },
        afterClose: () => {
          confirmationModal.current = null
          if (alive.current) setConfirming(false)
          resolve(result)
        },
      })
    })
  }
  const baseline = user
    ? { displayName: user.displayName.trim(), roleId: user.role.id, status: user.status }
    : null
  const submission = (values: UserValues) => ({
    displayName: values.displayName?.trim() || '',
    roleId: values.roleId,
    status: values.status,
  })

  const alerts = (
    <div className="space-y-4">
      {isSelf ? (
        <Alert type="info" showIcon title={t('You cannot change your own role or status.')} />
      ) : null}
      {canWrite && !canReadRoles && !isSelf ? (
        <Alert
          type="info"
          showIcon
          title={t(
            'You can edit the name and status. Changing the role requires permission to view roles.'
          )}
        />
      ) : null}
      {canSelectRole && roleError ? (
        <Alert
          type="warning"
          showIcon
          title={t('Roles could not be loaded. You can still edit the name and status.')}
          action={<Button onClick={() => void loadRoles()}>{t('Retry')}</Button>}
        />
      ) : null}
      {user?.status === 'active' && user.role.protected && !isSelf ? (
        <Alert
          type="warning"
          showIcon
          title={t('Keep at least one administrator active before removing administrator access.')}
        />
      ) : null}
      {reloadedConflict ? (
        <Alert
          type="warning"
          showIcon
          title={t(
            'Another administrator updated this staff member. Review the latest details before saving again.'
          )}
        />
      ) : null}
      {writeError ? (
        <Alert
          type="error"
          showIcon
          title={invariantMessage(writeError.code, localizeApiError(writeError, t), t)}
          action={
            <Button onClick={() => void load()} disabled={saving || confirming}>
              {t('Reload')}
            </Button>
          }
        />
      ) : null}
    </div>
  )
  const isReadonly = !canWrite || isSelf
  const mode = isReadonly ? ('readonly' as const) : ('modify' as const)
  const shared = {
    parsedMode: { ok: true as const, mode, resourceKey: id },
    permissionDenied: false,
    detailLoading: loading && !user,
    detailError,
    saveLoading: saving,
    isReadonly,
    form,
    initialValues: { displayName: '', roleId: '', status: 'active' as const },
    onRetryDetail: () => void load(),
    onResetAll: () => {
      form.resetFields()
      if (baseline) form.setFieldsValue(baseline)
      setWriteError(null)
      setReloadedConflict(false)
    },
    renderFields: () => (
      <>
        {fields}
        {details}
      </>
    ),
    renderAfterForm: alerts,
  }
  if (onClose)
    return (
      <CrudFormDrawerRecipe<UserValues>
        spec={{
          ...shared,
          title: user?.displayName ?? t('Staff details'),
          successTitle: t('User access updated.'),
          nestedModalOpen: confirming,
          hasUnsavedChanges: () =>
            JSON.stringify(submission(form.getFieldsValue(true))) !== JSON.stringify(baseline),
          onClose,
          onSaved: onSaved ?? (async () => undefined),
          onSubmit: submit,
        }}
      />
    )

  return (
    <BasicCrudFormRecipe<UserValues>
      spec={{
        ...shared,
        title: t('Staff details'),
        modeView: getFormModeViewModel(mode),
        saveLoading: saving || confirming,
        stateCopy: { submitSuccessMessage: t('User access updated.') },
        onBackToList: () => navigate('/access/users'),
        onSubmit: async (values) => {
          const result = await submit(values)
          if ('success' in result && result.success) void message.success(t('User access updated.'))
        },
      }}
    />
  )
}
