import { localizeThemeError } from '../theme-feedback'
import React, { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, App, Button, Form, Input, Modal, Popconfirm, Select, Space } from 'antd'
import {
  applyStorefrontDraftLibraryAction,
  type StorefrontExperienceDraft,
} from '../../../services/storefront/api'
import { useI18n } from '../../../shared/contexts/i18n-context'
import { useFormDialog } from '../../../shared/hooks/use-form-dialog'

void React
type Values = { name: string; source: 'saved' | 'save-first' }
type Props = {
  draft: StorefrontExperienceDraft
  libraryName?: string
  canCopy?: boolean
  disabled?: boolean
  dirty?: boolean
  onUpdated: (kind: 'rename' | 'copy' | 'remove') => void | Promise<void>
  onCopy?: (draft: StorefrontExperienceDraft) => void
  saveFirst?: () => Promise<StorefrontExperienceDraft | undefined>
}

export const DraftLibraryActions = ({
  draft,
  libraryName,
  canCopy = true,
  disabled,
  dirty,
  onUpdated,
  onCopy,
  saveFirst,
}: Props) => {
  const { t } = useI18n(),
    { modal, message } = App.useApp()
  const [target, setTarget] = useState<{
    draft: StorefrontExperienceDraft
    kind: 'rename' | 'copy'
  } | null>(null)
  const [failure, setFailure] = useState<unknown>(null)
  const [stale, setStale] = useState(false)
  const [copyResult, setCopyResult] = useState<StorefrontExperienceDraft | null>(null)
  const pendingActionRef = useRef<{ fingerprint: string; key: string } | null>(null)
  const [form] = Form.useForm<Values>()
  const dialog = useFormDialog({
    open: target !== null,
    form,
    onClose: () => {
      pendingActionRef.current = null
      setTarget(null)
    },
  })
  const name = libraryName ?? draft.name ?? draft.experienceId
  const open = (kind: 'rename' | 'copy') => {
    pendingActionRef.current = null
    setTarget({ draft, kind })
    setFailure(null)
    setStale(false)
    form.setFieldsValue({
      name: kind === 'copy' ? t('{name} (copy)', { name }) : name,
      source: 'saved',
    })
  }
  async function remove() {
    try {
      await applyStorefrontDraftLibraryAction(draft.id, {
        kind: 'remove',
        expectedVersion: draft.version,
        confirm: true,
      })
      void message.success(t('Draft removed'))
      await onUpdated('remove')
    } catch (cause) {
      void message.error(localizeThemeError(cause, t))
      throw cause
    }
  }
  return (
    <>
      <Space wrap>
        <Button
          size={libraryName ? 'middle' : 'small'}
          type={libraryName ? 'link' : 'default'}
          disabled={disabled || dialog.busy}
          onClick={() => open('rename')}
        >
          {t('Rename')}
        </Button>
        {canCopy && (
          <Button
            size={libraryName ? 'middle' : 'small'}
            type={libraryName ? 'link' : 'default'}
            disabled={disabled || dialog.busy}
            onClick={() => open('copy')}
          >
            {t('Duplicate')}
          </Button>
        )}
        {libraryName ? (
          <Popconfirm
            title={t('Delete “{name}”?', { name })}
            description={t(
              'This removes the design from your library. Published versions stay available.'
            )}
            okText={t('Delete')}
            okButtonProps={{ danger: true }}
            onConfirm={remove}
          >
            <Button type="text" danger disabled={disabled || dialog.busy}>
              {t('Delete')}
            </Button>
          </Popconfirm>
        ) : (
          <Button
            size="small"
            danger
            disabled={disabled || dialog.busy}
            onClick={() =>
              modal.confirm({
                title: draft.name ? t('Delete “{name}”?', { name }) : t('Remove this draft?'),
                content: (
                  <>
                    <div>{t('Published versions and immutable history are retained.')}</div>
                    {dirty && <div>{t('Unsaved changes will be discarded.')}</div>}
                  </>
                ),
                okText: t('Delete'),
                okButtonProps: { danger: true },
                onOk: remove,
              })
            }
          >
            {t('Remove')}
          </Button>
        )}
        {copyResult && !onCopy ? (
          <Link to={`/storefront/editor/${copyResult.id}`} target="_blank" rel="noopener">
            {t('Open copied draft')}
          </Link>
        ) : null}
      </Space>
      <Modal
        title={t(target?.kind === 'rename' ? 'Rename draft' : 'Duplicate saved draft')}
        open={target !== null}
        confirmLoading={dialog.busy}
        onCancel={dialog.requestClose}
        onOk={() => form.submit()}
        footer={(_, { OkBtn }) => <OkBtn />}
        mask={{ closable: !dialog.busy }}
        keyboard={!dialog.busy}
        destroyOnHidden
        okButtonProps={{ disabled: stale }}
      >
        {failure ? (
          <Alert
            type="error"
            title={t('The draft could not be changed.')}
            description={localizeThemeError(failure, t)}
            className="mb-4"
          />
        ) : null}
        <Form<Values>
          form={form}
          layout="vertical"
          disabled={dialog.busy}
          onFinish={() =>
            void dialog.submit(async (values) => {
              if (!target || stale) return
              try {
                const source =
                  target.kind === 'copy' && dirty && values.source === 'save-first'
                    ? await saveFirst?.()
                    : target.draft
                if (!source || !dialog.isCurrent()) return
                const payload = {
                  kind: target.kind,
                  expectedVersion: source.version,
                  name: values.name.trim(),
                } as const
                const fingerprint = JSON.stringify({ id: source.id, ...payload })
                if (pendingActionRef.current?.fingerprint !== fingerprint) {
                  pendingActionRef.current = {
                    fingerprint,
                    key: `theme-draft-${target.kind}-${crypto.randomUUID()}`,
                  }
                }
                const result = await applyStorefrontDraftLibraryAction(
                  source.id,
                  payload,
                  pendingActionRef.current.key
                )
                pendingActionRef.current = null
                if (!dialog.isCurrent()) return
                dialog.complete()
                void message.success(t(target.kind === 'copy' ? 'Draft copied' : 'Draft renamed'))
                await onUpdated(target.kind)
                if (target.kind === 'copy' && 'version' in result) {
                  if (onCopy) onCopy(result)
                  else setCopyResult(result)
                }
              } catch (cause) {
                if (!dialog.isCurrent()) return
                setFailure(cause)
                if (typeof cause === 'object' && cause && 'status' in cause && cause.status === 409)
                  setStale(true)
              }
            })
          }
        >
          <Form.Item
            name="name"
            label={t('Draft name')}
            rules={[{ required: true, whitespace: true, max: 120 }]}
          >
            <Input aria-label={t('Draft name')} maxLength={120} />
          </Form.Item>
          {target?.kind === 'copy' && dirty ? (
            <Form.Item name="source" label={t('Copy source')}>
              <Select
                options={[
                  { label: t('Copy the saved version'), value: 'saved' },
                  {
                    label: t('Save changes, then copy'),
                    value: 'save-first',
                    disabled: !saveFirst,
                  },
                ]}
              />
            </Form.Item>
          ) : null}
        </Form>
      </Modal>
    </>
  )
}
