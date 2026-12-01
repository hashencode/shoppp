import { Alert, App, Button, Descriptions, Form, Input, Modal, Space, Tag, Typography } from 'antd'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import { reviewPolicy, transitionPolicy, type PolicyReview } from '../../services/platform/api'
import { StructuredContentEditor } from '../../shared/content/structured-content-editor'
import { useI18n } from '../../shared/contexts/i18n-context'
import { localizeApiError } from '../../shared/i18n/api-error'
import { CrudFormDrawerRecipe } from '../../shared/template-kit/form'

void React

type Action = 'approve' | 'publish' | 'archive'
type Confirmation = { action: Action; id: string; version: number; title: string }

type Props = {
  id: string
  version?: number
  onVersionChange: (version: number | undefined) => void
  onClose: () => void
  refreshList: () => void
}

export const PolicyReviewDrawer = ({
  id,
  version,
  onVersionChange,
  onClose,
  refreshList,
}: Props) => {
  const { t } = useI18n()
  const { message } = App.useApp()
  const { role, permissions } = useAuth()
  const canRead = hasPermission(role, 'policies.read', permissions)
  const canApprove = hasPermission(role, 'policies.approve', permissions)
  const canPublish = hasPermission(role, 'policies.publish', permissions)
  const [form] = Form.useForm()
  const [reasonForm] = Form.useForm<{ reason: string }>()
  const [review, setReview] = useState<PolicyReview | null>(null)
  const [readError, setReadError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(true)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [closingConfirmation, setClosingConfirmation] = useState(false)
  const [actionError, setActionError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)
  const alive = useRef(false)
  const lock = useRef(false)
  const current = review?.current
  const published = review?.previous
  const comparePublished =
    published && (published.id !== current?.id || published.version !== current.version)

  const load = useCallback(async () => {
    if (!canRead) return
    setLoading(true)
    setReadError(null)
    try {
      const next = await reviewPolicy(id, version)
      if (alive.current) setReview(next)
    } catch (cause) {
      if (alive.current) setReadError(normalizeApiError(cause))
    } finally {
      if (alive.current) setLoading(false)
    }
  }, [canRead, id, version])

  useEffect(() => {
    alive.current = true
    const timer = window.setTimeout(() => void load(), 0)
    return () => {
      alive.current = false
      window.clearTimeout(timer)
    }
  }, [load])
  const actionAllowed = (action: Action) =>
    Boolean(
      current &&
      current.id === id &&
      canRead &&
      (action === 'approve'
        ? canApprove && current.status === 'draft'
        : action === 'publish'
          ? canPublish && current.status === 'approved'
          : canPublish && current.status !== 'archived')
    )
  const openConfirmation = (action: Action) => {
    if (!current || confirmation || !actionAllowed(action) || lock.current) return
    setActionError(null)
    setConfirmation({ action, id: current.id, version: current.version, title: current.title })
  }
  const runTransition = async ({ reason }: { reason: string }) => {
    if (
      !confirmation ||
      closingConfirmation ||
      !current ||
      lock.current ||
      !alive.current ||
      !actionAllowed(confirmation.action) ||
      confirmation.id !== current.id ||
      confirmation.version !== current.version ||
      reason.trim().length < 3 ||
      reason.trim().length > 500
    )
      return
    lock.current = true
    setBusy(true)
    setActionError(null)
    try {
      const updated = await transitionPolicy(current.id, confirmation.action, {
        expectedVersion: current.version,
        confirm: true,
        reason: reason.trim(),
      })
      refreshList()
      if (!alive.current) return
      setConfirmation(null)
      if (updated.version === version || version === undefined) await load()
      else onVersionChange(updated.version)
    } catch (cause) {
      if (!alive.current) return
      const error = normalizeApiError(cause)
      if (error.code === 'policy_conflict') {
        refreshList()
        setConfirmation(null)
        void message.warning(t('The policy changed. Review the latest version.'))
        if (version === undefined) await load()
        else onVersionChange(undefined)
      } else setActionError(error)
    } finally {
      lock.current = false
      if (alive.current) setBusy(false)
    }
  }

  return (
    <CrudFormDrawerRecipe
      spec={{
        title: current?.title ?? t('Policy review'),
        form,
        parsedMode: { ok: true, mode: 'readonly', resourceKey: id },
        isReadonly: true,
        permissionDenied: !canRead,
        detailError: readError,
        detailLoading: loading,
        saveLoading: busy,
        nestedModalOpen: Boolean(confirmation),
        initialValues: {},
        onRetryDetail: () => void load(),
        hasUnsavedChanges: () => false,
        onResetAll: () => {},
        onClose,
        onSaved: async () => refreshList(),
        onSubmit: async () => ({ cancelled: true }),
        successTitle: t('Policy review'),
        renderFields: () =>
          review && (
            <Space orientation="vertical" size="middle" className="w-full">
              <Descriptions
                size="small"
                column={2}
                items={[
                  { key: 'kind', label: t('Policy type'), children: t(review.current.kind) },
                  {
                    key: 'status',
                    label: t('Status'),
                    children: <Tag>{t(review.current.status)}</Tag>,
                  },
                  { key: 'version', label: t('Version'), children: review.current.version },
                  {
                    key: 'date',
                    label: t('Effective date'),
                    children: review.current.effectiveDate,
                  },
                  { key: 'slug', label: t('URL suffix'), children: review.current.slug },
                ]}
              />
              {comparePublished ? (
                <div>
                  <Typography.Text strong>
                    {t('Currently published · version {version}', {
                      version: published.version,
                    })}
                  </Typography.Text>
                  <Typography.Paragraph className="whitespace-pre-wrap">
                    {review.previousRenderedText}
                  </Typography.Paragraph>
                </div>
              ) : (
                !published && (
                  <Typography.Text>{t('No currently published version.')}</Typography.Text>
                )
              )}
              <div>
                <Typography.Text strong>{t('Policy content')}</Typography.Text>
                {review.renderedText ? (
                  <Typography.Paragraph className="whitespace-pre-wrap">
                    {review.renderedText}
                  </Typography.Paragraph>
                ) : (
                  <StructuredContentEditor value={review.current.sections} disabled />
                )}
              </div>
              <details>
                <summary>{t('Version details')}</summary>
                <Descriptions
                  size="small"
                  column={1}
                  styles={{ content: { overflowWrap: 'anywhere' } }}
                  items={[{ key: 'digest', label: t('Digest'), children: review.digest }]}
                />
                {review.renderedText &&
                  review.current.sections.some((section) => section.kind !== 'paragraph') && (
                    <StructuredContentEditor value={review.current.sections} disabled />
                  )}
                {review.current.inclusion?.live && (
                  <p>{t('Deployment history includes this version.')}</p>
                )}
                {review.current.inclusion?.candidate && (
                  <p>{t('This version was included in a private preview.')}</p>
                )}
              </details>
            </Space>
          ),
        renderAfterForm: review && (
          <>
            <Space wrap className="mt-4">
              {actionAllowed('approve') && (
                <Button disabled={busy} onClick={() => openConfirmation('approve')}>
                  {t('Approve exact version')}
                </Button>
              )}
              {actionAllowed('publish') && (
                <Button disabled={busy} onClick={() => openConfirmation('publish')}>
                  {t('Publish')}
                </Button>
              )}
              {actionAllowed('archive') && (
                <Button danger disabled={busy} onClick={() => openConfirmation('archive')}>
                  {t('Archive')}
                </Button>
              )}
            </Space>
            {confirmation && (
              <Modal
                open={!closingConfirmation && actionAllowed(confirmation.action)}
                afterClose={() => {
                  setConfirmation(null)
                  setClosingConfirmation(false)
                }}
                title={t(
                  confirmation?.action === 'approve'
                    ? 'Approve this exact Policy version?'
                    : confirmation?.action === 'publish'
                      ? 'Publish this approved Policy version?'
                      : 'Archive this Policy version?'
                )}
                okText={t('Confirm')}
                cancelText={t('Cancel')}
                confirmLoading={busy}
                okButtonProps={{ danger: confirmation?.action === 'archive' }}
                cancelButtonProps={{ disabled: busy }}
                closable={!busy}
                keyboard={!busy}
                mask={{ closable: !busy }}
                onCancel={() => {
                  if (!lock.current) setClosingConfirmation(true)
                }}
                onOk={() => reasonForm.submit()}
              >
                <Typography.Paragraph type="secondary">
                  {confirmation?.title} ·{' '}
                  {t('Saved v{version}', { version: confirmation?.version ?? 0 })}
                </Typography.Paragraph>
                <Typography.Paragraph>
                  {t(
                    confirmation?.action === 'approve'
                      ? 'Approval applies only to the content and effective date you reviewed.'
                      : confirmation?.action === 'publish'
                        ? 'After publishing, deploy a new storefront version that includes this policy for it to take effect.'
                        : 'Update any content that still links to this policy before archiving it.'
                  )}
                </Typography.Paragraph>
                <Form
                  form={reasonForm}
                  clearOnDestroy
                  layout="vertical"
                  disabled={busy}
                  onFinish={runTransition}
                >
                  <Form.Item
                    name="reason"
                    label={t('Transition reason')}
                    rules={[
                      {
                        required: true,
                        transform: (value: string) => value?.trim(),
                        min: 3,
                        max: 500,
                      },
                    ]}
                  >
                    <Input.TextArea rows={3} maxLength={500} />
                  </Form.Item>
                </Form>
                {actionError && (
                  <Alert type="error" showIcon title={localizeApiError(actionError, t)} />
                )}
              </Modal>
            )}
          </>
        ),
      }}
    />
  )
}
