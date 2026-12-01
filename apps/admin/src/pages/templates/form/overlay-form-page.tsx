// Shoppp reference forms use catalog permissions granted by the current session.
import { Alert, App, Button, Form, Input, Modal, Table } from 'antd'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { hasPermission } from '../../../infrastructure/auth/permissions'
import { useAuth } from '../../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../../infrastructure/http/api-client'
import {
  getFormModeViewModel,
  type FormMode,
  type ParsedFormMode,
} from '../../../routes/form-route-contract'
import { ListRowActions } from '../../../shared/components/list-row-actions'
import { resolveActionColumnLayout } from '../../../shared/template-kit/list/resolve-action-column-width'
import { QueryStateBlock } from '../../../shared/components/query-state-block'
import type { FormPermissionContract } from '../../../shared/template-kit/contracts/page-permission-contract'
import {
  CrudFormDrawerRecipe,
  isFormValidationError,
  useTemplateFormController,
} from '../../../shared/template-kit/form'
import { useFormModeAccess } from '../../../shared/template-kit/hooks'
import { CustomPageRecipe } from '../../../shared/template-kit/recipes/custom-page-recipe'

void React

type Values = { title: string; note: string }
type RecordItem = Values & { resourceKey: string }
type Session = { key: number; mode: FormMode; resourceKey?: string }
type DemoApi = {
  fetchDetail: (resourceKey: string) => Promise<RecordItem>
  createEntity: (payload: Values) => Promise<RecordItem>
  updateEntity: (resourceKey: string, payload: Values) => Promise<RecordItem>
}

// 仅用于模板演示；业务项目必须使用自己的权限与接口合同。
const DEMO_PERMISSIONS = { read: 'catalog.read', write: 'catalog.write' } satisfies FormPermissionContract
// 全可达组合：查看/编辑/更名 = 28×3 + 17×2 + middle余量16 = 134px。
const ACTION_LAYOUT = resolveActionColumnLayout([[28], [28, 28, 28]], 'middle')
const DEFAULT_VALUES: Values = { title: '', note: '' }
const toValues = ({ title, note }: RecordItem): Values => ({ title, note })
const toPayload = ({ title, note }: Values): Values => ({ title: title.trim(), note: note.trim() })
const TitleField = () => (
  <Form.Item
    label="名称"
    name="title"
    rules={[{ required: true, whitespace: true, message: '请输入名称' }]}
  >
    <Input />
  </Form.Item>
)

const RecordDrawer = ({
  session,
  api,
  onClose,
  onSaved,
}: {
  session: Session
  api: DemoApi
  onClose: () => void
  onSaved: () => Promise<void>
}) => {
  const [form] = Form.useForm<Values>()
  const { role, permissions } = useAuth()
  const searchParams = useMemo(
    () =>
      new URLSearchParams({
        mode: session.mode,
        ...(session.resourceKey ? { id: session.resourceKey } : {}),
      }),
    [session]
  )
  const { parsedMode, modeView, isReadonly, permissionDenied } = useFormModeAccess({
    searchParams,
    role,
    permissions: DEMO_PERMISSIONS,
    grantedPermissions: permissions,
  })
  const controller = useTemplateFormController<Values, RecordItem, Values, ApiError>({
    form,
    parsedMode,
    modeView,
    defaultValues: DEFAULT_VALUES,
    ...api,
    toValues,
    toPayload,
    mapError: normalizeApiError,
  })
  const { initializeForm } = controller
  useEffect(() => {
    if (!permissionDenied) void initializeForm()
  }, [initializeForm, permissionDenied])
  const baseline = controller.detailData
    ? toPayload(toValues(controller.detailData))
    : DEFAULT_VALUES
  return (
    <CrudFormDrawerRecipe
      spec={{
        parsedMode,
        modeView,
        isReadonly,
        permissionDenied,
        detailLoading: controller.detailLoading,
        detailError: controller.detailError,
        saveLoading: controller.saveLoading,
        form,
        initialValues: DEFAULT_VALUES,
        title:
          session.mode === 'add' ? '新增记录' : session.mode === 'modify' ? '编辑记录' : '查看记录',
        successTitle: session.mode === 'add' ? '记录创建成功' : '记录保存成功',
        onRetryDetail: () => {
          void controller.loadDetail()
        },
        onResetAll: controller.resetFormValues,
        hasUnsavedChanges: () =>
          JSON.stringify(toPayload(form.getFieldsValue(true))) !== JSON.stringify(baseline),
        onSubmit: () => controller.submitFormValues(form.getFieldsValue(true)),
        onClose,
        onSaved,
        renderFields: () => (
          <>
            <TitleField />
            <Form.Item label="备注" name="note">
              <Input.TextArea rows={4} />
            </Form.Item>
          </>
        ),
      }}
    />
  )
}

// 轻量更名只有实际 modify 模式；不补造路由或三态 Modal recipe。
const RenameModal = ({
  record,
  api,
  onClose,
  onSaved,
}: {
  record: RecordItem
  api: DemoApi
  onClose: () => void
  onSaved: () => Promise<void>
}) => {
  const { message, modal } = App.useApp()
  const { role, permissions } = useAuth()
  const [form] = Form.useForm<Values>()
  const [open, setOpen] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lock = useRef(false)
  const exiting = useRef(false)
  const modeView = useMemo(() => getFormModeViewModel('modify'), [])
  const parsedMode = useMemo<ParsedFormMode>(
    () => ({ ok: true, mode: 'modify', resourceKey: record.resourceKey }),
    [record.resourceKey]
  )
  const canWrite = hasPermission(role, DEMO_PERMISSIONS.write, permissions)
  const controller = useTemplateFormController<Values, RecordItem, Values, ApiError>({
    form,
    parsedMode,
    modeView,
    defaultValues: DEFAULT_VALUES,
    ...api,
    toValues,
    toPayload,
    mapError: normalizeApiError,
  })
  const { initializeForm } = controller
  useEffect(() => {
    if (canWrite) void initializeForm()
  }, [canWrite, initializeForm])
  const busy = submitting || controller.saveLoading || !open
  const ready = canWrite && !controller.detailLoading && !controller.detailError
  const baseline = controller.detailData
    ? toPayload(toValues(controller.detailData))
    : toPayload(record)
  const close = () => {
    exiting.current = true
    setOpen(false)
  }
  const discard = useRef<ReturnType<typeof modal.confirm> | null>(null)
  useEffect(
    () => () => {
      discard.current?.destroy()
    },
    []
  )
  const requestClose = () => {
    if (exiting.current || lock.current || busy || discard.current) return
    if (
      !ready ||
      JSON.stringify(toPayload(form.getFieldsValue(true))) === JSON.stringify(baseline)
    ) {
      close()
      return
    }
    discard.current = modal.confirm({
      title: '存在未保存的修改',
      content: '关闭后，这些修改将丢失。',
      okText: '放弃修改并关闭',
      cancelText: '继续编辑',
      onOk: close,
      afterClose: () => {
        discard.current = null
      },
    })
  }
  const submit = async () => {
    if (exiting.current || !ready || lock.current || busy) return
    lock.current = true
    setSubmitting(true)
    setError(null)
    try {
      await form.validateFields()
      const result = await controller.submitFormValues(form.getFieldsValue(true))
      if (!result.success) {
        setError(result.error.message)
        return
      }
      close()
      void message.success('记录更名成功')
      // 父内容拥有读取错误；反馈确认和关闭都不重复刷新。
      void onSaved().catch(() => undefined)
    } catch (failure) {
      if (!isFormValidationError(failure)) setError(normalizeApiError(failure).message)
    } finally {
      lock.current = false
      setSubmitting(false)
    }
  }
  return (
    <Modal
      open={open}
      title="更名记录"
      onCancel={requestClose}
      keyboard={!busy}
      mask={busy ? { closable: false } : undefined}
      afterClose={onClose}
      footer={
        ready ? (
          <Button
            type="primary"
            loading={busy}
            onClick={() => {
              void submit()
            }}
          >
            保存
          </Button>
        ) : null
      }
    >
      {!canWrite ? (
        <QueryStateBlock state="error" title="无权更名此记录" />
      ) : controller.detailLoading ? (
        <QueryStateBlock state="loading" title="正在加载记录..." />
      ) : controller.detailError ? (
        <QueryStateBlock
          state="error"
          title="记录加载失败"
          description={controller.detailError.message}
          primaryActionLabel="重试"
          onPrimaryAction={() => {
            void controller.loadDetail()
          }}
        />
      ) : (
        <>
          {error ? (
            <Alert
              type="error"
              showIcon
              title="保存失败"
              description={`${error} 请检查输入后重试。`}
              className="mb-4"
            />
          ) : null}
          <Form
            form={form}
            layout="vertical"
            disabled={busy}
            initialValues={DEFAULT_VALUES}
            onFinish={() => {
              void submit()
            }}
          >
            <TitleField />
          </Form>
        </>
      )}
    </Modal>
  )
}

export const OverlayFormPage = () => {
  const { role, permissions } = useAuth()
  const initialRecords: RecordItem[] = [
    { resourceKey: '1', title: '示例记录', note: '用于日常维护的示例备注' },
  ]
  const store = useRef(initialRecords)
  const nextId = useRef(2)
  const [records, setRecords] = useState(initialRecords)
  const [session, setSession] = useState<Session | null>(null)
  const [rename, setRename] = useState<RecordItem | null>(null)
  const nextSession = useRef(0)
  const api = useMemo<DemoApi>(
    () => ({
      fetchDetail: async (resourceKey) => {
        const record = store.current.find((item) => item.resourceKey === resourceKey)
        if (!record)
          throw Object.assign(new Error('记录不存在，请重新选择。'), { code: 'RESOURCE_NOT_FOUND' })
        return { ...record }
      },
      createEntity: async (payload) => {
        const record = { ...payload, resourceKey: String(nextId.current++) }
        store.current = [...store.current, record]
        return record
      },
      updateEntity: async (resourceKey, payload) => {
        const record = { ...payload, resourceKey }
        store.current = store.current.map((item) =>
          item.resourceKey === resourceKey ? record : item
        )
        return record
      },
    }),
    []
  )
  const reload = useCallback(async () => {
    setRecords([...store.current])
  }, [])
  const openDrawer = (mode: FormMode, resourceKey?: string) => {
    if (session || rename) return
    setSession({ key: ++nextSession.current, mode, resourceKey })
  }
  const busy = Boolean(session || rename)
  const canWrite = hasPermission(role, DEMO_PERMISSIONS.write, permissions)
  return (
    <CustomPageRecipe title="弹层表单">
      <div className="space-y-4">
        {canWrite ? (
          <Button type="primary" disabled={busy} onClick={() => openDrawer('add')}>
            新增记录
          </Button>
        ) : null}
        <Table<RecordItem>
          rowKey="resourceKey"
          dataSource={records}
          pagination={false}
          size="middle"
          columns={[
            { title: '名称', dataIndex: 'title' },
            { title: '备注', dataIndex: 'note' },
            {
              title: '操作',
              key: 'actions',
              width: ACTION_LAYOUT.columnWidth,
              render: (_, record) => (
                <ListRowActions
                  layoutMode={ACTION_LAYOUT.mode}
                  maxRowContentWidth={ACTION_LAYOUT.maxRowContentWidth}
                  actions={[
                    {
                      key: 'view',
                      label: '查看',
                      contentWidth: 28,
                      disabled: busy,
                      onClick: () => openDrawer('readonly', record.resourceKey),
                    },
                    {
                      key: 'edit',
                      label: '编辑',
                      contentWidth: 28,
                      disabled: busy,
                      visible: canWrite,
                      onClick: () => openDrawer('modify', record.resourceKey),
                    },
                    {
                      key: 'rename',
                      label: '更名',
                      contentWidth: 28,
                      disabled: busy,
                      visible: canWrite,
                      onClick: () => {
                        if (!busy) setRename(record)
                      },
                    },
                  ]}
                />
              ),
            },
          ]}
        />
        {session ? (
          <RecordDrawer
            key={session.key}
            session={session}
            api={api}
            onSaved={reload}
            onClose={() => setSession((current) => (current?.key === session.key ? null : current))}
          />
        ) : null}
        {rename ? (
          <RenameModal
            key={rename.resourceKey}
            record={rename}
            api={api}
            onSaved={reload}
            onClose={() =>
              setRename((current) => (current?.resourceKey === rename.resourceKey ? null : current))
            }
          />
        ) : null}
      </div>
    </CustomPageRecipe>
  )
}
