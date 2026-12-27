import {
  ADMIN_PERMISSION_CATALOG,
  formatAdminRoleName,
  type AdminPermission,
  type AdminRole,
} from '@shoppp/contracts'
import { Alert, Button, Form, Input, Popconfirm, Space, Tag, App, Typography } from 'antd'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import { fetchAdminRole, updateAdminRole } from '../../services/iam/api'
import { PermissionTree } from './permission-tree'
import { useI18n } from '../../shared/contexts/i18n-context'
import { getFormModeViewModel } from '../../routes/form-route-contract'
import { BasicCrudFormRecipe } from '../../shared/template-kit/recipes/basic-crud-form-recipe'
import { CrudFormDrawerRecipe } from '../../shared/template-kit/recipes/crud-form-drawer-recipe'
import { formatRoleDescription } from './role-description'
import { localizeApiError } from '../../shared/i18n/api-error'

void React

type RoleValues = { description?: string; name: string; permissions: AdminPermission[] }
type DependencyDetails = { identities?: number; pendingInvitations?: number }

export const RoleDetailPage = ({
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
  const canWrite = hasPermission(roleKey, 'iam.roles.write', permissions)
  const [role, setRole] = useState<AdminRole | null>(null)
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
  const [error, setError] = useState<ApiError | null>(null)
  const [detailError, setDetailError] = useState<ApiError | null>(null)
  const [form] = Form.useForm<RoleValues>()

  const isOwnRole = session?.role.id === id
  const isWithinAuthority =
    role?.permissions.every((permission) => permissions?.includes(permission)) ?? false
  const canEdit = canWrite && role?.id === id && !role.protected && !isOwnRole && isWithinAuthority
  const canArchive = canEdit && role?.system === false && role.enabled

  const load = useCallback(async () => {
    const requestGeneration = ++generation.current
    if (!id) return
    setLoading(true)
    setDetailError(null)
    setError(null)
    try {
      const nextRole = await fetchAdminRole(id)
      if (!alive.current || requestGeneration !== generation.current) return
      setRole(nextRole)
    } catch (cause) {
      if (!alive.current || requestGeneration !== generation.current) return
      setDetailError(normalizeApiError(cause))
    } finally {
      if (alive.current && requestGeneration === generation.current) setLoading(false)
    }
  }, [id])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    if (!role) return
    form.setFieldsValue({
      description: role.description ?? '',
      name: role.name,
      permissions: role.permissions,
    })
  }, [form, role])

  const explainError = useCallback(
    async (cause: unknown) => {
      if (!alive.current) return
      const apiError = normalizeApiError(cause)
      if (apiError.code === 'stale_role_version') await load()
      if (alive.current) setError(apiError)
    },
    [load]
  )

  const save = async (values: RoleValues) => {
    if (!alive.current || !role || !canEdit || saveLock.current)
      return {
        success: false as const,
        error: normalizeApiError(new Error('This role cannot be edited.')),
      }
    saveLock.current = true
    setSaving(true)
    setError(null)
    try {
      const updated = await updateAdminRole(role.id, {
        description: values.description?.trim() || null,
        expectedVersion: role.version,
        name: values.name.trim(),
        permissions: values.permissions,
      })
      if (!alive.current) return { cancelled: true as const }
      setRole(updated)
      form.setFieldsValue({
        description: updated.description ?? '',
        name: updated.name,
        permissions: updated.permissions,
      })
      return { success: true as const }
    } catch (cause) {
      const apiError = normalizeApiError(cause)
      if (
        !onClose ||
        apiError.code === 'stale_role_version' ||
        apiError.code === 'self_role_edit_denied'
      ) {
        await explainError(cause)
        return { cancelled: true as const }
      }
      return { success: false as const, error: apiError }
    } finally {
      saveLock.current = false
      if (alive.current) setSaving(false)
    }
  }

  const submit = async (values: RoleValues) => {
    if (!alive.current || !canEdit || saveLock.current || confirming || confirmationModal.current)
      return {
        success: false as const,
        error: normalizeApiError(new Error('This role cannot be edited.')),
      }
    const removesPermissions =
      role?.permissions.some((permission) => !values.permissions.includes(permission)) ?? false
    if (!removesPermissions) return save(values)
    setConfirming(true)
    return new Promise<Awaited<ReturnType<typeof save>> | { cancelled: true }>((resolve) => {
      let result: Awaited<ReturnType<typeof save>> | { cancelled: true } = { cancelled: true }
      const confirmationGeneration = generation.current
      confirmationModal.current = modal.confirm({
        title: t('Confirm permission reduction'),
        content: t('Staff with this role will lose the selected permissions on their next action.'),
        okText: t('Confirm reduction'),
        okButtonProps: { danger: true },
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
  const roleValues: RoleValues = {
    description: role?.description ?? '',
    name: role?.name ?? '',
    permissions: role?.permissions ?? [],
  }
  const mode = canEdit ? 'modify' : 'readonly'
  const visiblePermissions = canEdit
    ? (permissions ?? [])
    : role?.protected
      ? ADMIN_PERMISSION_CATALOG.map((entry) => entry.key)
      : [...new Set([...(permissions ?? []), ...(role?.permissions ?? [])])]

  const baseline = role
    ? {
        description: role.description?.trim() || null,
        name: role.name.trim(),
        permissions: [...role.permissions].sort(),
      }
    : null
  const submission = (values: RoleValues) => ({
    description: values.description?.trim() || null,
    name: values.name?.trim() || '',
    permissions: [...(values.permissions ?? [])].sort(),
  })

  const reset = () => {
    form.resetFields()
    form.setFieldsValue(roleValues)
    setError(null)
  }
  const dirty = () =>
    canEdit && JSON.stringify(submission(form.getFieldsValue(true))) !== JSON.stringify(baseline)
  const roleName = role ? formatAdminRoleName(role, locale) : t('Role')
  const errorText = () => {
    if (!error) return ''
    if (error.code === 'stale_role_version')
      return t(
        'This role changed by another administrator. The latest state has been loaded; review it before retrying.'
      )
    if (error.code === 'role_has_dependencies') {
      const details = (error.details ?? {}) as DependencyDetails
      return t(
        'Before archiving, reassign the {identities} accounts using this role and revoke its {invitations} pending invitations.',
        {
          identities: details.identities ?? 0,
          invitations: details.pendingInvitations ?? 0,
        }
      )
    }
    if (error.code === 'self_role_edit_denied') return t('You cannot change your own role.')
    if (error.code === 'system_role_archive_denied')
      return t('System roles can be edited but cannot be archived.')
    return localizeApiError(error, t)
  }
  const fields = (
    <div className="[container-type:inline-size]">
      {error && (
        <Alert
          className={onClose ? 'mb-4' : 'm-6'}
          type="error"
          showIcon
          title={errorText()}
          action={
            <Button
              onClick={() => {
                if (!dirty()) return void load()
                modal.confirm({
                  title: t('Reload and discard local edits'),
                  content: t('Unsaved changes will be discarded.'),
                  okText: t('Reload'),
                  onOk: load,
                })
              }}
            >
              {t('Reload')}
            </Button>
          }
        />
      )}
      <div
        className={
          onClose
            ? 'space-y-6'
            : 'grid grid-cols-1 [@container(min-width:900px)]:grid-cols-[360px_minmax(0,1fr)]'
        }
      >
        <section
          aria-label={t('Basic information')}
          className={onClose ? 'min-w-0 space-y-4' : 'min-w-0 space-y-4 p-6'}
        >
          <Space wrap>
            <Typography.Title level={5} className="!mb-0">
              {t('Basic information')}
            </Typography.Title>
            {role?.protected ? (
              <Tag color="gold" disabled={false}>
                {t('Protected')}
              </Tag>
            ) : null}
            {role?.system && !role.protected ? (
              <Tag disabled={false}>{t('System role')}</Tag>
            ) : null}
            {role && !role.enabled ? <Tag disabled={false}>{t('Archived')}</Tag> : null}
          </Space>
          <div>
            <Form.Item
              name="name"
              label={t('Role name')}
              rules={[{ required: true, whitespace: true, max: 120 }]}
              getValueProps={(name: string) => ({
                value: role && name ? formatAdminRoleName({ ...role, name }, locale) : name,
              })}
            >
              <Input />
            </Form.Item>
            <Form.Item
              name="description"
              label={t('Description')}
              rules={[{ max: 500 }]}
              getValueProps={(description: string) => ({
                value: role ? formatRoleDescription({ ...role, description }, t) : description,
              })}
            >
              <Input.TextArea rows={3} />
            </Form.Item>
          </div>
          {!role?.protected && isOwnRole ? (
            <Typography.Paragraph type="secondary">
              {t('You cannot change your own role.')}
            </Typography.Paragraph>
          ) : role && !role.protected && !isWithinAuthority ? (
            <Alert
              type="warning"
              showIcon
              title={t('Only someone who can grant all of these permissions can edit this role.')}
            />
          ) : null}
        </section>
        <section
          aria-label={t('Role permissions')}
          className={
            onClose
              ? 'min-w-0 space-y-4 border-0 border-t border-solid border-[var(--ant-color-border-secondary)] pt-6'
              : 'min-w-0 space-y-4 border-0 border-t border-solid border-[var(--ant-color-border-secondary)] p-6 [@container(min-width:900px)]:border-l [@container(min-width:900px)]:border-t-0'
          }
        >
          <Space wrap>
            <Typography.Title level={5} className="!mb-0">
              {t('Role permissions')}
            </Typography.Title>
            {role?.protected ? <Tag disabled={false}>{t('Read only')}</Tag> : null}
          </Space>
          {role?.protected ? (
            <Typography.Paragraph type="secondary">
              {t('Admin has all permissions. This role cannot be edited.')}
            </Typography.Paragraph>
          ) : null}
          <Form.Item name="permissions" className="!mb-0">
            <PermissionTree
              permitted={visiblePermissions}
              disabled={!canEdit || saving || confirming}
            />
          </Form.Item>
        </section>
      </div>
    </div>
  )
  const renderFeedback = (complete?: () => void) => (
    <>
      {canArchive ? (
        <Popconfirm
          title={t('Archive this role?')}
          description={t(
            'Reassign any accounts and revoke outstanding invitations for this role first.'
          )}
          okText={t('Confirm archive')}
          onConfirm={async () => {
            if (!alive.current || !role || !canArchive || saveLock.current) return
            saveLock.current = true
            setSaving(true)
            setError(null)
            try {
              await updateAdminRole(role.id, {
                enabled: false,
                expectedVersion: role.version,
              })
              if (!alive.current) return
              void message.success(t('Role archived.'))
              if (complete) complete()
              else await load()
            } catch (cause) {
              await explainError(cause)
            } finally {
              saveLock.current = false
              if (alive.current) setSaving(false)
            }
          }}
        >
          <Button danger disabled={saving || confirming}>
            {t('Archive role')}
          </Button>
        </Popconfirm>
      ) : null}
    </>
  )
  if (onClose)
    return (
      <CrudFormDrawerRecipe<RoleValues>
        spec={{
          title: roleName,
          successTitle: t('Role updated. The new permissions apply on the next action.'),
          parsedMode: { ok: true, mode: canEdit ? 'modify' : 'readonly', resourceKey: id },
          permissionDenied: false,
          detailLoading: loading,
          detailError,
          saveLoading: saving,
          nestedModalOpen: confirming,
          isReadonly: !canEdit,
          form,
          initialValues: roleValues,
          onRetryDetail: () => void load(),
          onResetAll: reset,
          hasUnsavedChanges: dirty,
          onClose,
          onSaved: onSaved ?? (async () => undefined),
          onSubmit: submit,
          renderFields: () => fields,
          renderAfterForm: ({ complete }) => renderFeedback(complete),
        }}
      />
    )

  return (
    <div className="[&_.ant-card-body]:!p-0 [&_.ant-card-body>.ant-form]:mt-0">
      <BasicCrudFormRecipe<RoleValues>
        spec={{
          parsedMode: id
            ? { ok: true, mode, resourceKey: id }
            : {
                ok: false,
                errorCode: 'ROUTE_PARAM_MISSING_ID',
                message: 'Modify and readonly modes require an id or resourceKey.',
              },
          modeView: getFormModeViewModel(mode),
          permissionDenied: false,
          detailLoading: loading,
          detailError,
          saveLoading: saving || confirming,
          isReadonly: !canEdit,
          form,
          initialValues: roleValues,
          title: t('Role details'),
          contentWidthPreset: 'wide',
          stateCopy: {
            submitSuccessMessage: t('Role updated. The new permissions apply on the next action.'),
          },
          onBackToList: () => {
            const back = () => navigate('/access/roles')
            if (!dirty()) return back()
            modal.confirm({
              title: t('Unsaved changes'),
              content: t('Unsaved changes will be discarded.'),
              okText: t('Discard changes and close'),
              onOk: back,
            })
          },
          onRetryDetail: () => void load(),
          onResetAll: reset,
          onSubmit: async (values) => {
            const result = await submit(values)
            if ('success' in result && result.success && alive.current)
              void message.success(t('Role updated. The new permissions apply on the next action.'))
          },
          renderFields: () => fields,
          renderAfterForm: canArchive ? (
            <div className="border-0 border-t border-solid border-[var(--ant-color-border-secondary)] p-6">
              {renderFeedback()}
            </div>
          ) : null,
        }}
      />
    </div>
  )
}
