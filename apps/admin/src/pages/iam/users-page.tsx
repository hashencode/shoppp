import {
  adminInvitationStatusSchema,
  adminUserStatusSchema,
  formatAdminRoleName,
  type AdminInvitation,
  type AdminInvitationStatus,
  type AdminRole,
  type AdminUser,
  type AdminUserStatus,
} from '@shoppp/contracts'
import { Alert, App, Button, Form, Input, Select, Table, Tag, Typography } from 'antd'
import type { ColumnsType, TablePaginationConfig } from 'antd/es/table'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import {
  createAdminInvitation,
  fetchAdminInvitations,
  fetchAdminRoles,
  fetchAdminUsers,
  resendAdminInvitation,
  revokeAdminInvitation,
  type IamPage,
} from '../../services/iam/api'
import {
  buildListToolbarColumnSettingOptions,
  ListToolbarActions,
} from '../../shared/components/list-toolbar-actions'
import { ListRowActions } from '../../shared/components/list-row-actions'
import { useI18n } from '../../shared/contexts/i18n-context'
import { useTheme } from '../../shared/contexts/theme-context'
import { useListViewPreferences } from '../../shared/hooks/use-list-view-preferences'
import { useStandardPagination } from '../../shared/hooks/use-standard-pagination'
import { StandardListPageLayout } from '../../shared/template-kit/recipes/standard-list-page-recipe'
import { CrudFormDrawerRecipe } from '../../shared/template-kit/recipes/crud-form-drawer-recipe'
import { ListSearchSettingsDropdown } from '../../shared/components/list-search-settings-dropdown'
import { localizeApiError, useLocalizedApiError } from '../../shared/i18n/api-error'
import {
  buildSearchGridProps,
  buildStandardListPagination,
  resolveActionColumnLayout,
  STANDARD_LIST_TABLE_CLASS_NAME,
  TemplateListContent,
  TemplateListFilterForm,
  type TemplateListFilterField,
  useTemplateListController,
} from '../../shared/template-kit/list'
import { UserDetailPage } from './user-detail-page'

void React

type InviteValues = { displayName?: string; email: string; roleId: string }
type Translate = (message: string) => string
type ActiveTab = 'users' | 'invitations'
type FilterValues = {
  search?: string
  userStatus?: AdminUserStatus
  invitationStatus?: AdminInvitationStatus
}
type UserFilters = {
  page: number
  pageSize: number
  search?: string
  status?: AdminUserStatus
}
type InvitationFilters = {
  page: number
  pageSize: number
  search?: string
  status?: AdminInvitationStatus
}

const PAGE_SIZE = 25
const PAGE_SIZE_OPTIONS = [25, 50, 100]
const ROLE_FILTERS = { page: 1, pageSize: 100 } as const
const INVITATION_ACTION_CONTENT_WIDTHS = { resend: 56, revoke: 56 } as const
const INVITATION_ACTION_LAYOUT = resolveActionColumnLayout(
  [[INVITATION_ACTION_CONTENT_WIDTHS.resend, INVITATION_ACTION_CONTENT_WIDTHS.revoke]],
  'large'
)

const newIdempotencyKey = (prefix: string) =>
  `${prefix}-${typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-request`}`

const statusTag = (status: AdminUserStatus | AdminInvitationStatus, t: Translate) => {
  const labels = {
    accepted: 'Accepted',
    active: 'Active',
    disabled: 'Disabled',
    expired: 'Expired',
    pending: 'Pending',
    revoked: 'Revoked',
  } as const
  const colors = {
    accepted: 'success',
    active: 'success',
    disabled: 'default',
    expired: 'warning',
    pending: 'processing',
    revoked: 'error',
  } as const
  return <Tag color={colors[status]}>{t(labels[status])}</Tag>
}

const deliveryTag = (invitation: AdminInvitation, t: Translate) => {
  if (!invitation.delivery) return <Tag>{t('Not queued')}</Tag>
  const labels = {
    dead_letter: 'Delivery failed',
    failed: 'Retry scheduled',
    pending: 'Queued',
    processing: 'Sending',
    sent: 'Sent',
  } as const
  const colors = {
    dead_letter: 'error',
    failed: 'warning',
    pending: 'processing',
    processing: 'processing',
    sent: 'success',
  } as const
  return (
    <Tag color={colors[invitation.delivery.status]}>{t(labels[invitation.delivery.status])}</Tag>
  )
}

type IndependentListContentProps<TItem> = {
  inviteButton: React.ReactNode
  loadingTitle: string
  tableId: string
  columns: ColumnsType<TItem>
  rowKey: string
  queryState: {
    data: TItem[]
    loading: boolean
    error: ApiError | null
    showInitialLoading: boolean
    showError: boolean
    showEmpty: boolean
    showPartial: boolean
  }
  pagination: TablePaginationConfig
  scrollX: number
  emptyTitle: string
  onReload: () => void
  onResetEmpty: () => void
}

const IndependentListContent = <TItem extends object>({
  inviteButton,
  loadingTitle,
  tableId,
  columns,
  rowKey,
  queryState,
  pagination,
  scrollX,
  emptyTitle,
  onReload,
  onResetEmpty,
}: IndependentListContentProps<TItem>) => {
  const { t } = useI18n()
  const { data, error, loading, showEmpty, showError, showInitialLoading, showPartial } = queryState
  const defaultColumnKeys = useMemo(
    () =>
      columns
        .filter((column) => typeof column.key === 'string')
        .map((column) => String(column.key)),
    [columns]
  )
  const {
    tableSize,
    selectedColumnKeys,
    columnOrder,
    hasCustomColumnOrder,
    setTableSize,
    setSelectedColumnKeys,
    setColumnOrder,
    clearColumnOrder,
  } = useListViewPreferences({
    tableId,
    defaultColumnKeys,
    defaultDensity: 'middle',
  })
  const orderedColumns = useMemo(() => {
    if (columnOrder.length === 0) return columns
    const byKey = new Map(
      columns
        .filter((column) => typeof column.key === 'string')
        .map((column) => [String(column.key), column])
    )
    const ordered = columnOrder
      .map((key) => byKey.get(key))
      .filter((column): column is ColumnsType<TItem>[number] => Boolean(column))
    const orderedKeys = new Set(ordered.map((column) => String(column.key)))
    return [
      ...ordered,
      ...columns.filter(
        (column) => typeof column.key !== 'string' || !orderedKeys.has(String(column.key))
      ),
    ]
  }, [columnOrder, columns])
  const visibleColumns = useMemo(
    () =>
      orderedColumns.filter(
        (column) =>
          typeof column.key !== 'string' || selectedColumnKeys.includes(String(column.key))
      ),
    [orderedColumns, selectedColumnKeys]
  )
  const tableNode = (
    <Table<TItem>
      className={STANDARD_LIST_TABLE_CLASS_NAME}
      rowKey={rowKey}
      columns={visibleColumns}
      dataSource={data}
      loading={loading}
      size={tableSize}
      pagination={pagination}
      scroll={{ x: scrollX }}
    />
  )

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
        {inviteButton}
        <ListToolbarActions
          showLeadingDivider={Boolean(inviteButton)}
          tableSize={tableSize}
          onTableSizeChange={setTableSize}
          onClearColumnSort={clearColumnOrder}
          clearColumnSortDisabled={!hasCustomColumnOrder}
          reloadLoading={loading}
          onReload={onReload}
          columnSettingOptions={buildListToolbarColumnSettingOptions(orderedColumns)}
          selectedColumnKeys={selectedColumnKeys}
          onSelectedColumnKeysChange={setSelectedColumnKeys}
          onColumnSettingOrderChange={setColumnOrder}
        />
      </div>
      <TemplateListContent
        showInitialLoading={showInitialLoading}
        showError={showError}
        showPartial={showPartial}
        showEmpty={showEmpty}
        errorMessage={error ? localizeApiError(error, t) : undefined}
        partialMessage={error ? localizeApiError(error, t) : undefined}
        onRetry={onReload}
        onReloadPartial={onReload}
        onResetEmpty={onResetEmpty}
        copy={{
          errorTitle: t('List could not be loaded'),
          loadingTitle,
          emptyDescription: emptyTitle,
        }}
        tableNode={tableNode}
      />
    </>
  )
}

export const UsersPage = () => {
  const { message } = App.useApp()
  const [selectedUser, setSelectedUser] = useState<{ id: string; key: number } | null>(null)
  const nextDrawer = useRef(0)
  const { locale, t } = useI18n()
  const { searchCompactLayout, setSearchCompactLayout } = useTheme()
  const formatError = useLocalizedApiError()
  const { permissions, role: roleKey, session } = useAuth()
  const canWrite = hasPermission(roleKey, 'iam.users.write', permissions)
  const canReadRoles = hasPermission(roleKey, 'iam.roles.read', permissions)
  const canInvite = canWrite && canReadRoles
  const [activeTab, setActiveTab] = useState<ActiveTab>('users')
  const [filterForm] = Form.useForm<FilterValues>()
  const [committedSearch, setCommittedSearch] = useState<string | undefined>()
  const [committedUserStatus, setCommittedUserStatus] = useState<AdminUserStatus | undefined>()
  const [committedInvitationStatus, setCommittedInvitationStatus] = useState<
    AdminInvitationStatus | undefined
  >()
  const [userRequestVersion, setUserRequestVersion] = useState(0)
  const [invitationRequestVersion, setInvitationRequestVersion] = useState(0)
  const [userTotal, setUserTotal] = useState(0)
  const [invitationTotal, setInvitationTotal] = useState(0)
  const [inviteKey, setInviteKey] = useState<number | null>(null)
  const {
    current: userPage,
    pageSize: userPageSize,
    pagination: userPagination,
    resetPage: resetUserPage,
  } = useStandardPagination({
    total: userTotal,
    defaultPageSize: PAGE_SIZE,
    includeAllDataOption: false,
    maxPageSize: 100,
    pageSizeOptions: PAGE_SIZE_OPTIONS,
  })
  const {
    current: invitationPage,
    pageSize: invitationPageSize,
    pagination: invitationPagination,
    resetPage: resetInvitationPage,
  } = useStandardPagination({
    total: invitationTotal,
    defaultPageSize: PAGE_SIZE,
    includeAllDataOption: false,
    maxPageSize: 100,
    pageSizeOptions: PAGE_SIZE_OPTIONS,
  })
  const userFilters = useMemo<UserFilters>(
    () => ({
      page: userPage,
      pageSize: userPageSize,
      search: committedSearch,
      status: committedUserStatus,
    }),
    [committedSearch, committedUserStatus, userPage, userPageSize]
  )
  const invitationFilters = useMemo<InvitationFilters>(
    () => ({
      page: invitationPage,
      pageSize: invitationPageSize,
      search: committedSearch,
      status: committedInvitationStatus,
    }),
    [committedInvitationStatus, committedSearch, invitationPage, invitationPageSize]
  )

  const usersController = useTemplateListController<
    UserFilters,
    IamPage<AdminUser>,
    AdminUser,
    ApiError
  >({
    filters: userFilters,
    request: fetchAdminUsers,
    selectItems: (response) => response?.items ?? [],
    mapError: normalizeApiError,
    transformResponse: (response) => {
      setUserTotal(response.total)
      return response
    },
  })
  const invitationsController = useTemplateListController<
    InvitationFilters,
    IamPage<AdminInvitation>,
    AdminInvitation,
    ApiError
  >({
    filters: invitationFilters,
    request: fetchAdminInvitations,
    selectItems: (response) => response?.items ?? [],
    mapError: normalizeApiError,
    transformResponse: (response) => {
      setInvitationTotal(response.total)
      return response
    },
  })
  const rolesController = useTemplateListController<
    typeof ROLE_FILTERS,
    IamPage<AdminRole>,
    AdminRole,
    ApiError
  >({
    filters: ROLE_FILTERS,
    request: fetchAdminRoles,
    selectItems: (response) => response?.items ?? [],
    mapError: normalizeApiError,
    enableAutoRefresh: false,
  })
  const loadUsers = usersController.load
  const loadInvitations = invitationsController.load
  const loadRoles = rolesController.load

  useEffect(() => {
    void loadUsers()
  }, [loadUsers, userRequestVersion])
  useEffect(() => {
    void loadInvitations()
  }, [invitationRequestVersion, loadInvitations])
  useEffect(() => {
    if (canReadRoles) void loadRoles()
  }, [canReadRoles, loadRoles])

  const latestInvitationLoadRef = useRef(loadInvitations)
  useEffect(() => {
    latestInvitationLoadRef.current = loadInvitations
  }, [loadInvitations])
  const reloadLatestInvitations = useCallback(async () => {
    await latestInvitationLoadRef.current()
  }, [])

  const assignableRoles = rolesController.data.filter(
    (candidate) =>
      candidate.enabled &&
      (!candidate.protected || session?.role.protected === true) &&
      candidate.permissions.every((permission) => permissions?.includes(permission))
  )
  const filterFields = useMemo<TemplateListFilterField<FilterValues>[]>(
    () => [
      {
        type: 'input',
        name: 'search',
        label: t('Search'),
        inputProps: {
          'aria-label': t('Search staff and invitations'),
          placeholder: t('Search by name or email'),
        },
      },
      activeTab === 'users'
        ? {
            type: 'select' as const,
            name: 'userStatus' as const,
            label: t('Status'),
            options: adminUserStatusSchema.options.map((value) => ({
              label: t(value[0].toUpperCase() + value.slice(1)),
              value,
            })),
            selectProps: {
              'aria-label': t('Staff status'),
              placeholder: t('All staff statuses'),
            },
          }
        : {
            type: 'select' as const,
            name: 'invitationStatus' as const,
            label: t('Status'),
            options: adminInvitationStatusSchema.options.map((value) => ({
              label: t(value[0].toUpperCase() + value.slice(1)),
              value,
            })),
            selectProps: {
              'aria-label': t('Invitation status'),
              placeholder: t('All invitation states'),
            },
          },
    ],
    [activeTab, t]
  )
  const searchGridProps = useMemo(() => buildSearchGridProps(filterFields), [filterFields])

  const applyVisibleFilters = useCallback(
    (values: FilterValues) => {
      const search = values.search?.trim() || undefined
      const searchChanged = search !== committedSearch
      setCommittedSearch(search)

      if (activeTab === 'users') {
        setCommittedUserStatus(values.userStatus)
        resetUserPage()
        setUserRequestVersion((version) => version + 1)
        if (searchChanged) {
          resetInvitationPage()
          setInvitationRequestVersion((version) => version + 1)
        }
        return
      }

      setCommittedInvitationStatus(values.invitationStatus)
      resetInvitationPage()
      setInvitationRequestVersion((version) => version + 1)
      if (searchChanged) {
        resetUserPage()
        setUserRequestVersion((version) => version + 1)
      }
    },
    [activeTab, committedSearch, resetInvitationPage, resetUserPage]
  )
  const resetVisibleFilters = useCallback(() => {
    const nextValues = filterForm.getFieldsValue(true)
    nextValues.search = undefined
    if (activeTab === 'users') nextValues.userStatus = undefined
    else nextValues.invitationStatus = undefined
    filterForm.setFieldsValue(nextValues)
    applyVisibleFilters(nextValues)
  }, [activeTab, applyVisibleFilters, filterForm])

  const inspectUser = useCallback((id: string) => {
    setSelectedUser({ id, key: ++nextDrawer.current })
  }, [])
  const userColumns = useMemo<ColumnsType<AdminUser>>(
    () => [
      {
        key: 'user',
        title: t('Staff member'),
        render: (_: unknown, user) => (
          <div>
            <div>
              <Button
                type="link"
                className="!h-auto !p-0 font-medium"
                onClick={() => inspectUser(user.id)}
              >
                {user.displayName}
              </Button>
            </div>
            <Typography.Text type="secondary">{user.email}</Typography.Text>
          </div>
        ),
      },
      {
        key: 'role',
        title: t('Role'),
        render: (_: unknown, user) => formatAdminRoleName(user.role, locale),
      },
      {
        key: 'status',
        title: t('Status'),
        render: (_: unknown, user) => statusTag(user.status, t),
      },
      {
        key: 'actions',
        title: t('Actions'),
        width: 100,
        render: (_: unknown, user) => (
          <Button type="link" className="!px-0" onClick={() => inspectUser(user.id)}>
            {t('Inspect')}
          </Button>
        ),
      },
    ],
    [inspectUser, locale, t]
  )
  const invitationColumns = useMemo<ColumnsType<AdminInvitation>>(
    () => [
      {
        key: 'invitee',
        title: t('Invitee'),
        render: (_: unknown, invitation) => (
          <div>
            <div className="font-medium">{invitation.displayName ?? t('Invited staff member')}</div>
            <Typography.Text type="secondary">{invitation.email}</Typography.Text>
          </div>
        ),
      },
      {
        key: 'role',
        title: t('Role'),
        render: (_: unknown, invitation) => formatAdminRoleName(invitation.role, locale),
      },
      {
        key: 'expires',
        title: t('Expires'),
        render: (_: unknown, invitation) =>
          new Date(invitation.expiresAt).toLocaleDateString(locale),
      },
      {
        key: 'status',
        title: t('Status'),
        render: (_: unknown, invitation) => statusTag(invitation.status, t),
      },
      {
        key: 'delivery',
        title: t('Email delivery'),
        render: (_: unknown, invitation) => deliveryTag(invitation, t),
      },
      {
        key: 'actions',
        title: t('Actions'),
        width: INVITATION_ACTION_LAYOUT.columnWidth,
        render: (_: unknown, invitation) =>
          canWrite && invitation.status === 'pending' ? (
            <ListRowActions
              layoutMode={INVITATION_ACTION_LAYOUT.mode}
              maxRowContentWidth={INVITATION_ACTION_LAYOUT.maxRowContentWidth}
              actions={[
                {
                  key: 'resend',
                  label: t('Resend'),
                  contentWidth: INVITATION_ACTION_CONTENT_WIDTHS.resend,
                  onClick: async () => {
                    try {
                      await resendAdminInvitation(invitation.id, {
                        expectedVersion: invitation.version,
                        idempotencyKey: newIdempotencyKey(`admin-invite-resend-${invitation.id}`),
                      })
                      void message.success(t('Invitation queued for resend.'))
                      await reloadLatestInvitations()
                    } catch (error) {
                      void message.error(formatError(error))
                    }
                  },
                },
                {
                  key: 'revoke',
                  label: t('Revoke'),
                  contentWidth: INVITATION_ACTION_CONTENT_WIDTHS.revoke,
                  danger: true,
                  confirm: {
                    title: t('Revoke this invitation?'),
                    description: t('The invitee will no longer be able to activate it.'),
                    okText: t('Confirm revoke'),
                  },
                  onClick: async () => {
                    try {
                      await revokeAdminInvitation(invitation.id, {
                        expectedVersion: invitation.version,
                      })
                      void message.success(t('Invitation revoked.'))
                      await reloadLatestInvitations()
                    } catch (error) {
                      void message.error(formatError(error))
                    }
                  },
                },
              ]}
            />
          ) : null,
      },
    ],
    [canWrite, formatError, locale, message, reloadLatestInvitations, t]
  )

  const inviteButton = canInvite ? (
    <Button
      type="primary"
      disabled={rolesController.loading || Boolean(rolesController.error)}
      onClick={() => setInviteKey(++nextDrawer.current)}
    >
      {t('Invite staff')}
    </Button>
  ) : null
  const listTabs: Array<{ key: ActiveTab; label: string }> = [
    { key: 'users', label: t('Staff members') },
    { key: 'invitations', label: t('Invitations') },
  ]

  return (
    <>
      <StandardListPageLayout
        pageTitle={t('Staff')}
        cardTabs={{
          tabList: listTabs,
          activeTabKey: activeTab,
          onTabChange: (key) => setActiveTab(key as ActiveTab),
        }}
        beforeFilter={
          <>
            {canWrite && !canReadRoles ? (
              <Alert
                type="info"
                showIcon
                title={t(
                  'You can resend or revoke existing invitations. To invite someone new, ask for permission to view roles.'
                )}
              />
            ) : null}
            {canInvite && rolesController.error ? (
              <Alert
                type="error"
                showIcon
                title={t('Roles could not be loaded.')}
                description={localizeApiError(rolesController.error, t)}
                action={<Button onClick={() => void loadRoles()}>{t('Retry')}</Button>}
              />
            ) : null}
          </>
        }
        filter={
          <TemplateListFilterForm<FilterValues>
            form={filterForm}
            formProps={{ initialValues: {} }}
            fields={filterFields}
            fieldColProps={searchGridProps.formItem}
            labelCol={searchGridProps.labelItem}
            wrapperCol={searchGridProps.inputItem}
            actionsColProps={searchGridProps.actions}
            compactLayout={searchCompactLayout}
            extraActionsPlacement="before-primary-actions"
            extraActions={
              <ListSearchSettingsDropdown
                compactLayout={{ enabled: searchCompactLayout, onChange: setSearchCompactLayout }}
              />
            }
            submitLoading={
              activeTab === 'users' ? usersController.loading : invitationsController.loading
            }
            onSubmit={applyVisibleFilters}
            onReset={resetVisibleFilters}
          />
        }
      >
        {activeTab === 'users' ? (
          <IndependentListContent<AdminUser>
            key="iam-users-list"
            inviteButton={inviteButton}
            tableId="iam-users-list"
            columns={userColumns}
            rowKey="id"
            queryState={usersController}
            pagination={buildStandardListPagination(userPagination, locale)}
            scrollX={720}
            loadingTitle={t('Loading staff…')}
            emptyTitle={t('No staff match these filters.')}
            onReload={() => void loadUsers()}
            onResetEmpty={resetVisibleFilters}
          />
        ) : (
          <IndependentListContent<AdminInvitation>
            key="iam-invitations-list"
            inviteButton={inviteButton}
            tableId="iam-invitations-list"
            columns={invitationColumns}
            rowKey="id"
            queryState={invitationsController}
            pagination={buildStandardListPagination(invitationPagination, locale)}
            scrollX={670 + INVITATION_ACTION_LAYOUT.columnWidth}
            loadingTitle={t('Loading invitations…')}
            emptyTitle={t('No invitations match these filters.')}
            onReload={() => void loadInvitations()}
            onResetEmpty={resetVisibleFilters}
          />
        )}
      </StandardListPageLayout>

      {selectedUser ? (
        <UserDetailPage
          key={selectedUser.key}
          resourceId={selectedUser.id}
          onClose={() => setSelectedUser((current) => (current === selectedUser ? null : current))}
          onSaved={loadUsers}
        />
      ) : null}
      {canInvite && inviteKey !== null ? (
        <InvitationDrawer
          key={inviteKey}
          roles={assignableRoles}
          onClose={() => setInviteKey((current) => (current === inviteKey ? null : current))}
          onSaved={reloadLatestInvitations}
        />
      ) : null}
    </>
  )
}

function InvitationDrawer({
  roles,
  onClose,
  onSaved,
}: {
  roles: AdminRole[]
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const { t, locale } = useI18n()
  const [form] = Form.useForm<InviteValues>()
  const attempt = useRef<{ body: string; key: string } | null>(null)
  return (
    <CrudFormDrawerRecipe<InviteValues>
      spec={{
        title: t('Invite staff'),
        successTitle: t('Invitation created.'),
        submitLabel: t('Send invitation'),
        parsedMode: { ok: true, mode: 'add' },
        permissionDenied: false,
        detailLoading: false,
        detailError: null,
        saveLoading: false,
        isReadonly: false,
        form,
        initialValues: {},
        autoComplete: 'off',
        onRetryDetail: () => undefined,
        onResetAll: () => form.resetFields(),
        hasUnsavedChanges: () => {
          const { email, displayName, roleId } = form.getFieldsValue(true)
          return Boolean(email?.trim() || displayName?.trim() || roleId)
        },
        onClose,
        onSaved,
        onSubmit: async (values) => {
          const invitation = {
            email: values.email.trim(),
            displayName: values.displayName?.trim() || undefined,
            roleId: values.roleId,
          }
          const body = JSON.stringify(invitation)
          if (attempt.current?.body !== body)
            attempt.current = { body, key: newIdempotencyKey('admin-invite') }
          const idempotencyKey = attempt.current.key
          try {
            await createAdminInvitation({ ...invitation, idempotencyKey })
            return { success: true }
          } catch (cause) {
            return { success: false, error: normalizeApiError(cause) }
          }
        },
        renderFields: () => (
          <>
            <Form.Item name="email" label={t('Email')} rules={[{ required: true, type: 'email' }]}>
              <Input />
            </Form.Item>
            <Form.Item name="displayName" label={t('Display name')}>
              <Input />
            </Form.Item>
            <Form.Item name="roleId" label={t('Role')} rules={[{ required: true }]}>
              <Select
                options={roles.map((candidate) => ({
                  label: formatAdminRoleName(candidate, locale),
                  value: candidate.id,
                }))}
                placeholder={t(roles.length ? 'Select a role' : 'No assignable roles')}
              />
            </Form.Item>
          </>
        ),
      }}
    />
  )
}
