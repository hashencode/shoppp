import { formatAdminRoleName, type AdminPermission, type AdminRole } from '@shoppp/contracts'
import { Button, Form, Input, Space, Table, Tag } from 'antd'
import React, { useMemo, useState } from 'react'

import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import { createAdminRole, fetchAdminRoles, type IamPage } from '../../services/iam/api'
import { useI18n } from '../../shared/contexts/i18n-context'
import { ListRowActions } from '../../shared/components/list-row-actions'
import {
  StandardListPageRecipe,
  type StandardListPageSpec,
  type TemplateListFilterField,
} from '../../shared/template-kit/list'
import { PermissionTree } from './permission-tree'
import { CrudFormDrawerRecipe } from '../../shared/template-kit/recipes/crud-form-drawer-recipe'
import { RoleDetailPage } from './role-detail-page'
import { formatRoleDescription } from './role-description'

void React

type RoleValues = {
  description?: string | null
  name: string
  permissions: AdminPermission[]
}

type RoleSearchValues = {
  search?: string
}

type RoleListFilters = NonNullable<Parameters<typeof fetchAdminRoles>[0]>

const toFilters = (values: RoleSearchValues): RoleListFilters => ({
  search: values.search?.trim() || undefined,
})

const buildRoleRequestFilters: StandardListPageSpec<
  RoleSearchValues,
  RoleListFilters,
  IamPage<AdminRole>,
  AdminRole,
  ApiError
>['buildRequestFilters'] = ({ filters, current, pageSize }) => ({
  ...filters,
  page: current,
  pageSize,
})

const CreateRoleAction = ({
  permitted,
  reload,
}: {
  permitted: readonly AdminPermission[]
  reload: () => Promise<void>
}) => {
  const { t } = useI18n()
  const [roleKey, setRoleKey] = useState<string | null>(null)
  const [form] = Form.useForm<RoleValues>()
  const toPayload = (values: RoleValues) => ({
    description: values.description?.trim() || null,
    name: values.name?.trim() || '',
    permissions: [...(values.permissions ?? [])].sort(),
  })
  return (
    <>
      <Button
        type="primary"
        disabled={Boolean(roleKey)}
        onClick={() => {
          if (roleKey) return
          form.resetFields()
          setRoleKey(`custom_${crypto.randomUUID().replaceAll('-', '')}`)
        }}
      >
        {t('New role')}
      </Button>
      {roleKey ? (
        <CrudFormDrawerRecipe<RoleValues>
          spec={{
            title: t('New role'),
            successTitle: t('Role created.'),
            parsedMode: { ok: true, mode: 'add' },
            permissionDenied: false,
            detailLoading: false,
            detailError: null,
            saveLoading: false,
            isReadonly: false,
            form,
            initialValues: { permissions: [] },
            onRetryDetail: () => undefined,
            onResetAll: () => form.resetFields(),
            hasUnsavedChanges: () =>
              JSON.stringify(toPayload(form.getFieldsValue(true))) !==
              JSON.stringify(toPayload({ name: '', permissions: [] })),
            onClose: () => setRoleKey(null),
            onSaved: reload,
            onSubmit: async (values) => {
              const payload = toPayload(values)
              try {
                await createAdminRole({ ...payload, key: roleKey })
                return { success: true }
              } catch (cause) {
                const error = normalizeApiError(cause)
                if (error.code === 'role_key_conflict') {
                  const roles = await fetchAdminRoles({ search: roleKey })
                  const saved = roles.items.find((role) => role.key === roleKey)
                  if (
                    saved?.enabled &&
                    JSON.stringify(toPayload(saved)) === JSON.stringify(payload)
                  )
                    return { success: true }
                }
                return { success: false, error }
              }
            },
            renderFields: () => (
              <>
                <Form.Item
                  name="name"
                  label={t('Role name')}
                  rules={[{ required: true, whitespace: true, max: 120 }]}
                >
                  <Input autoComplete="off" />
                </Form.Item>
                <Form.Item name="description" label={t('Description')} rules={[{ max: 500 }]}>
                  <Input.TextArea rows={2} />
                </Form.Item>
                <Form.Item name="permissions" label={t('Permissions')}>
                  <PermissionTree permitted={permitted} />
                </Form.Item>
              </>
            ),
          }}
        />
      ) : null}
    </>
  )
}

const RoleToolbar = ({
  canWrite,
  permitted,
  reload,
  capture,
}: {
  canWrite: boolean
  permitted: readonly AdminPermission[]
  reload: () => Promise<void>
  capture: React.Dispatch<React.SetStateAction<(() => Promise<void>) | null>>
}) => {
  React.useEffect(() => capture(() => reload), [capture, reload])
  return canWrite ? <CreateRoleAction permitted={permitted} reload={reload} /> : null
}

export const RolesPage = () => {
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null)
  const [reload, setReload] = useState<(() => Promise<void>) | null>(null)
  const { locale, t } = useI18n()
  const { permissions, role: roleKey } = useAuth()
  const canWrite = hasPermission(roleKey, 'iam.roles.write', permissions)

  const filterFields = useMemo<TemplateListFilterField<RoleSearchValues>[]>(
    () => [
      {
        type: 'input',
        name: 'search',
        label: t('Role'),
        inputProps: {
          'aria-label': t('Search roles'),
          placeholder: t('Search by role name'),
        },
      },
    ],
    [t]
  )

  const spec = useMemo<
    StandardListPageSpec<RoleSearchValues, RoleListFilters, IamPage<AdminRole>, AdminRole, ApiError>
  >(
    () => ({
      pageTitle: t('Roles and permissions'),
      cardTitle: t('Roles'),
      tableId: 'iam-roles-list',
      initialFilters: {},
      toFilters,
      pagination: {
        defaultPageSize: 25,
        includeAllDataOption: false,
        maxPageSize: 100,
        pageSizeOptions: [25, 50, 100],
      },
      buildRequestFilters: buildRoleRequestFilters,
      request: fetchAdminRoles,
      selectItems: (response) => response?.items ?? [],
      mapError: normalizeApiError,
      filterFields,
      toolbarExtra: ({ reload }) => (
        <RoleToolbar
          canWrite={canWrite}
          permitted={permissions ?? []}
          reload={reload}
          capture={setReload}
        />
      ),
      toolbarExtraVisible: canWrite,
      buildColumns: () => [
        {
          key: 'role',
          title: t('Role'),
          render: (_: unknown, role) => (
            <Space wrap>
              <Button
                type="link"
                className="!h-auto !p-0"
                onClick={() => setSelectedRoleId(role.id)}
              >
                {formatAdminRoleName(role, locale)}
              </Button>
              {role.protected ? <Tag color="gold">{t('Protected')}</Tag> : null}
              {role.system && !role.protected ? <Tag>{t('System role')}</Tag> : null}
              {!role.enabled ? <Tag color="default">{t('Archived')}</Tag> : null}
            </Space>
          ),
        },
        {
          key: 'description',
          title: t('Description'),
          render: (_, role) => formatRoleDescription(role, t) || '—',
        },
        {
          key: 'permissions',
          title: t('Permissions'),
          render: (_: unknown, role) => role.permissions.length,
        },
        {
          key: 'actions',
          title: t('Actions'),
          width: 100,
          render: (_: unknown, role) => (
            <ListRowActions
              actions={[
                { key: 'inspect', label: t('Inspect'), onClick: () => setSelectedRoleId(role.id) },
              ]}
            />
          ),
        },
      ],
      buildTableNode: ({
        columns,
        dataSource,
        loading,
        pagination,
        tableClassName,
        tableSize,
        virtualScroll,
      }) => (
        <Table<AdminRole>
          className={tableClassName}
          rowKey="id"
          columns={columns}
          dataSource={dataSource}
          loading={loading}
          size={tableSize}
          pagination={pagination}
          virtual={virtualScroll.enabled}
          scroll={virtualScroll.enabled ? virtualScroll.scroll : { x: 720 }}
        />
      ),
      stateCopy: {
        errorTitle: t('List could not be loaded'),
        emptyTitle: t('No roles match these filters.'),
        emptyDescription: t('No roles match these filters.'),
      },
    }),
    [canWrite, filterFields, locale, permissions, t]
  )

  return (
    <>
      <StandardListPageRecipe spec={spec} />
      {selectedRoleId ? (
        <RoleDetailPage
          key={selectedRoleId}
          resourceId={selectedRoleId}
          onClose={() =>
            setSelectedRoleId((current) => (current === selectedRoleId ? null : current))
          }
          onSaved={reload ?? (async () => undefined)}
        />
      ) : null}
    </>
  )
}
