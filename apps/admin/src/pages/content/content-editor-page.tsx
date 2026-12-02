import {
  publishableContentDocumentSchema,
  publishableContentSectionSchema,
  type PublishableContentSection,
} from '@shoppp/contracts'
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Alert, App, Button, Card, Divider, Form, Input, Modal, Space, Tag, Typography } from 'antd'
import { useSearchParams } from 'react-router-dom'

import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import {
  contentRefreshChannel,
  createContentRecord,
  fetchContentRecord,
  transitionContentRecord,
  updateContentRecord,
  type ContentArticleRecord,
  type ContentKind,
  type ContentPageRecord,
} from '../../services/content/api'
import { ArticleMarkdownEditor, articleMarkdownErrorMessage } from './article-markdown-editor'
import {
  createArticleMarkdownDocument,
  readArticleMarkdown,
  type ArticleMarkdownDocument,
} from './article-markdown-document'
import { StructuredContentEditor } from '../../shared/content/structured-content-editor'
import { ContentMediaSelect } from '../../shared/content/content-media-select'
import { suggestEnglishSlug } from '../../shared/content/suggest-english-slug'
import { useCurrentTranslate, useI18n } from '../../shared/contexts/i18n-context'
import { localizeApiError } from '../../shared/i18n/api-error'
import { BasicCrudFormRecipe, type BasicCrudFormSpec } from '../../shared/template-kit/form'
import { FORM_CARD_BODY_WIDTH_CLASS_NAME } from '../../shared/template-kit/form/form-content-width'
import {
  goBackOrCloseWindow,
  useFormModeAccess,
  useListRefreshChannel,
} from '../../shared/template-kit/hooks'

void React

type Record = ContentPageRecord | ContentArticleRecord
type TransitionContext = {
  action: 'archive' | 'publish'
  id: string
  kind: ContentKind
  version: number
  title: string
}
type Values = {
  articleBody?: ArticleMarkdownDocument
  body: PublishableContentSection[]
  coverAssetId?: string
  seoDescription: string
  seoTitle: string
  slug: string
  summary: string
  title: string
}

const defaults: Partial<Values> = {
  body: [],
  seoDescription: '',
  seoTitle: '',
  summary: '',
}

const statusLabel: { [status in Record['status']]: 'Archived' | 'Draft' | 'Published' } = {
  archived: 'Archived',
  draft: 'Draft',
  published: 'Published',
}

const toValues = (kind: ContentKind, record: Record): Values => ({
  body: kind === 'page' ? publishableContentDocumentSchema.parse(record.body) : [],
  ...(kind === 'article' ? { articleBody: createArticleMarkdownDocument(record.body) } : {}),
  coverAssetId: 'coverAssetId' in record ? record.coverAssetId : undefined,
  seoDescription: record.seo.description,
  seoTitle: record.seo.title,
  slug: record.slug,
  summary: record.summary,
  title: record.title,
})

export const ContentEditorPage = ({ kind }: { kind: ContentKind }) => {
  const { message, modal } = App.useApp()
  const translateNow = useCurrentTranslate()
  const { publishRefresh } = useListRefreshChannel(contentRefreshChannel(kind))
  const { t } = useI18n()
  const { permissions, role } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [form] = Form.useForm<Values>()
  const initialValues = useMemo(
    () =>
      kind === 'article'
        ? { ...defaults, articleBody: createArticleMarkdownDocument([]) }
        : defaults,
    [kind]
  )
  const statusFieldId = useId()
  const errorRegion = useRef<HTMLDivElement>(null)
  const { parsedMode, modeView, isReadonly, permissionDenied } = useFormModeAccess({
    grantedPermissions: permissions,
    permissions: { read: 'content.read', write: 'content.write' },
    role,
    searchParams,
  })
  const id = parsedMode.ok ? parsedMode.resourceKey : undefined
  const [detail, setDetail] = useState<Record | null>(null)
  const [detailLoading, setDetailLoading] = useState(Boolean(modeView?.canFetch))
  const [detailError, setDetailError] = useState<ApiError | null>(null)
  const [saveLoading, setSaveLoading] = useState(false)
  const [saveError, setSaveError] = useState<ApiError | null>(null)
  const [transitionLoading, setTransitionLoading] = useState(false)
  const [transitionContext, setTransitionContext] = useState<TransitionContext | null>(null)
  const [transitionError, setTransitionError] = useState<ApiError | null>(null)
  const [transitionForm] = Form.useForm<{ reason: string }>()
  const generationRef = useRef(0)
  const mutationLock = useRef(false)
  const writeAttempt = useRef<{ request: string; key: string } | null>(null)
  const canPublish = hasPermission(role, 'content.publish', permissions)
  const conflict = saveError?.code === 'content_conflict'
  const fieldDisabled = isReadonly || conflict || saveLoading || transitionLoading
  const watchedValues = Form.useWatch([], { form, preserve: true })
  const isDirty = Boolean(watchedValues) && form.isFieldsTouched()
  const transitionBlocked = isDirty || saveLoading || transitionLoading || detailLoading || conflict
  useEffect(() => {
    if (saveError) errorRegion.current?.scrollIntoView?.({ block: 'center' })
  }, [saveError])

  const listRoute = `/content/${kind === 'page' ? 'pages' : 'articles'}`
  const singular = kind === 'page' ? t('Page') : t('Article')
  const restoreRecord = useCallback(
    (record: Record) => {
      form.resetFields()
      form.setFields(
        Object.entries(toValues(kind, record)).map(([name, value]) => ({
          name: name as keyof Values,
          value,
          touched: false,
        }))
      )
    },
    [form, kind]
  )

  const load = useCallback(
    async (generation = generationRef.current) => {
      if (!modeView?.canFetch || !id) return
      setDetailLoading(true)
      setDetailError(null)
      try {
        const next =
          kind === 'page'
            ? await fetchContentRecord('page', id)
            : await fetchContentRecord('article', id)
        if (generation !== generationRef.current) return
        setDetail(next)
        restoreRecord(next)
        setSaveError(null)
      } catch (error) {
        if (generation === generationRef.current) setDetailError(normalizeApiError(error))
      } finally {
        if (generation === generationRef.current) setDetailLoading(false)
      }
    },
    [id, kind, modeView?.canFetch, restoreRecord]
  )

  useEffect(() => {
    const generation = ++generationRef.current
    queueMicrotask(() => {
      if (generation !== generationRef.current) return
      writeAttempt.current = null
      setDetail(null)
      setDetailError(null)
      setSaveError(null)
      setTransitionContext(null)
      setTransitionError(null)
      setTransitionLoading(false)
      setSaveLoading(false)
      form.resetFields()
      if (!modeView?.canFetch) {
        setDetailLoading(false)
        return
      }
      setDetailLoading(true)
      void load(generation)
    })
    return () => {
      if (generationRef.current === generation) generationRef.current += 1
    }
  }, [form, load, modeView?.canFetch])

  const writeKey = (action: 'create' | 'update' | 'publish' | 'archive', input: object) => {
    const request = JSON.stringify([kind, id, action, input])
    if (writeAttempt.current?.request !== request) {
      writeAttempt.current = { request, key: `content-${kind}-${action}-${crypto.randomUUID()}` }
    }
    return writeAttempt.current.key
  }
  const writeFailure = (cause: unknown) => {
    const failure = normalizeApiError(cause)
    if (
      failure.status &&
      failure.status < 500 &&
      failure.code !== 'idempotency_in_progress' &&
      failure.code !== 'idempotency_unavailable'
    )
      writeAttempt.current = null
    return failure
  }

  const save = async (values: Values) => {
    if (fieldDisabled || transitionContext || mutationLock.current) return
    mutationLock.current = true
    const generation = generationRef.current
    setSaveLoading(true)
    setSaveError(null)
    const common = {
      body: values.body,
      ...(detail ? { expectedVersion: detail.version } : {}),
      reason: '',
      seo: { description: values.seoDescription, title: values.seoTitle },
      slug: values.slug,
      summary: values.summary,
      title: values.title,
    }
    try {
      const action = detail ? 'update' : 'create'
      let saved: Record
      if (kind === 'page') {
        const key = writeKey(action, common)
        saved = detail
          ? await updateContentRecord(kind, detail.id, common, key)
          : await createContentRecord(kind, common, key)
      } else {
        const document = values.articleBody
        const parsed = document && readArticleMarkdown(document, document.source)
        if (!parsed?.ok) {
          form.setFields([
            {
              name: 'articleBody',
              errors: [
                articleMarkdownErrorMessage(parsed || { error: 'empty', line: 1 }, translateNow),
              ],
            },
          ])
          return
        }
        const input = {
          ...common,
          body: parsed.sections,
          coverAssetId: values.coverAssetId?.trim() || null,
        }
        const key = writeKey(action, input)
        saved = detail
          ? await updateContentRecord(kind, detail.id, input, key)
          : await createContentRecord(kind, input, key)
      }
      if (generation !== generationRef.current) return
      writeAttempt.current = null
      setDetail(saved)
      restoreRecord(saved)
      publishRefresh()
      if (!detail) {
        const params = new URLSearchParams(searchParams)
        params.set('mode', 'modify')
        params.set('id', saved.id)
        setSearchParams(params, { replace: true })
      }
      modal.success({
        title: translateNow('Content draft saved'),
        okText: translateNow('Confirm'),
        closable: true,
        onOk: () => goBackOrCloseWindow(listRoute),
      })
    } catch (error) {
      if (generation !== generationRef.current) return
      const normalized = writeFailure(error)
      if (normalized.code === 'content_route_conflict') {
        form.setFields([{ name: 'slug', errors: [localizeApiError(normalized, translateNow)] }])
        form.scrollToField('slug', { focus: true })
      } else setSaveError(normalized)
    } finally {
      mutationLock.current = false
      if (generation === generationRef.current) setSaveLoading(false)
    }
  }

  const openTransition = (action: TransitionContext['action']) => {
    if (
      !detail ||
      !canPublish ||
      transitionBlocked ||
      mutationLock.current ||
      (action === 'publish' ? detail.status !== 'draft' : detail.status === 'archived')
    )
      return
    transitionForm.resetFields()
    setTransitionError(null)
    setTransitionContext({
      action,
      id: detail.id,
      kind,
      version: detail.version,
      title: detail.title,
    })
  }

  const transition = async ({ reason }: { reason: string }) => {
    const context = transitionContext
    if (
      !context ||
      !detail ||
      !canPublish ||
      context.kind !== kind ||
      context.id !== id ||
      context.id !== detail.id ||
      context.version !== detail.version ||
      (context.action === 'publish' ? detail.status !== 'draft' : detail.status === 'archived') ||
      mutationLock.current ||
      isDirty ||
      saveLoading ||
      transitionLoading ||
      reason.trim().length < 3 ||
      reason.trim().length > 500
    )
      return
    const generation = generationRef.current
    mutationLock.current = true
    setTransitionLoading(true)
    setTransitionError(null)
    try {
      const input = {
        confirm: true as const,
        expectedVersion: context.version,
        reason: reason.trim(),
        redirectFromOldSlug: context.action === 'publish',
      }
      const next = await transitionContentRecord(
        context.kind,
        context.id,
        context.action,
        input,
        writeKey(context.action, input)
      )
      if (generation !== generationRef.current) return
      writeAttempt.current = null
      setDetail(next)
      setTransitionContext(null)
      restoreRecord(next)
      publishRefresh()
      void message.success(
        translateNow(
          context.action === 'publish'
            ? 'Content published for future storefront versions.'
            : 'Content archived'
        )
      )
    } catch (error) {
      if (generation === generationRef.current) {
        const normalized = writeFailure(error)
        if (normalized.code === 'content_conflict') {
          setTransitionContext(null)
          setSaveError(normalized)
        } else setTransitionError(normalized)
      }
    } finally {
      mutationLock.current = false
      if (generation === generationRef.current) setTransitionLoading(false)
    }
  }

  const spec: BasicCrudFormSpec<Values> = {
    contentWidthPreset: 'wide',
    detailError,
    detailLoading,
    form,
    initialValues,
    isReadonly: isReadonly || conflict,
    modeView,
    onBackToList: () => {
      const back = () => goBackOrCloseWindow(listRoute)
      if (!isDirty || isReadonly) return back()
      modal.confirm({
        title: t('Unsaved changes'),
        content: t('Unsaved changes will be discarded.'),
        okText: t('Discard changes and close'),
        onOk: back,
      })
    },
    onResetAll: () => {
      if (detail) restoreRecord(detail)
      else form.resetFields()
      setSaveError((current) => (current?.code === 'content_conflict' ? current : null))
    },
    onRetryDetail: () => void load(),
    onSubmit: save,
    parsedMode,
    permissionDenied,
    renderAfterForm: (
      <div className="space-y-4">
        {saveError ? (
          <div ref={errorRegion}>
            <Alert
              type="error"
              title={localizeApiError(saveError, t)}
              action={
                saveError.code === 'content_conflict' ? (
                  <Button
                    disabled={saveLoading || transitionLoading}
                    onClick={() => {
                      if (!isDirty) return void load()
                      modal.confirm({
                        title: t('Reload and discard local edits'),
                        content: t('Unsaved changes will be discarded.'),
                        okText: t('Reload'),
                        cancelText: t('Cancel'),
                        onOk: () => load(),
                      })
                    }}
                  >
                    {t('Reload')}
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : null}
        {detail ? (
          <Card
            title={t('Status and publication')}
            classNames={{ body: FORM_CARD_BODY_WIDTH_CLASS_NAME.compact }}
            extra={
              canPublish ? (
                <Space>
                  {detail.status === 'draft' ? (
                    <Button
                      loading={transitionLoading}
                      disabled={transitionBlocked}
                      onClick={() => openTransition('publish')}
                    >
                      {t('Publish')}
                    </Button>
                  ) : null}
                  {detail.status !== 'archived' ? (
                    <Button
                      danger
                      loading={transitionLoading}
                      disabled={transitionBlocked}
                      onClick={() => openTransition('archive')}
                    >
                      {t('Archive')}
                    </Button>
                  ) : null}
                </Space>
              ) : undefined
            }
          >
            <Form.Item label={t('Content status')} htmlFor={`${statusFieldId}-status`}>
              <Input
                id={`${statusFieldId}-status`}
                readOnly
                variant="filled"
                value={t(statusLabel[detail.status])}
              />
            </Form.Item>
            <Form.Item label={t('Saved version')} htmlFor={`${statusFieldId}-version`}>
              <Input
                id={`${statusFieldId}-version`}
                readOnly
                variant="filled"
                value={`v${detail.version}`}
              />
            </Form.Item>
            <Divider className="!my-4" />
            <details>
              <summary>{t('Content version details')}</summary>
              <Space wrap>
                <Tag>
                  {t(
                    detail.inclusion.candidate
                      ? 'This version was included in a private preview.'
                      : detail.inclusion.candidateStale
                        ? 'An earlier version was included in a private preview.'
                        : 'No preview has included this content.'
                  )}
                </Tag>
                {detail.inclusion.live ? (
                  <span>{t('This version was included in a deployed storefront version.')}</span>
                ) : detail.inclusion.liveStale ? (
                  <span>{t('A deployed storefront version used an earlier source version.')}</span>
                ) : null}
              </Space>
            </details>
          </Card>
        ) : null}
      </div>
    ),
    saveLoading: saveLoading || transitionLoading,
    sections: [
      {
        key: 'identity',
        renderFields: () => (
          <>
            <Form.Item label={t('Title')} name="title" rules={[{ required: true, max: 160 }]}>
              <Input
                onBlur={(event) => {
                  if (id || detail || form.isFieldTouched('slug') || form.getFieldValue('slug'))
                    return
                  const slug = suggestEnglishSlug(event.target.value)
                  if (slug) form.setFieldValue('slug', slug)
                }}
              />
            </Form.Item>
            <Form.Item
              label={t('URL suffix')}
              name="slug"
              rules={[
                { required: true },
                {
                  pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
                  message: t('Use lowercase URL-safe text.'),
                },
              ]}
            >
              <Input />
            </Form.Item>
            <Form.Item label={t('Summary')} name="summary" rules={[{ max: 500 }]}>
              <Input.TextArea rows={3} />
            </Form.Item>
            {kind === 'article' ? (
              <Form.Item label={t('Cover media')} name="coverAssetId">
                <ContentMediaSelect allowClear disabled={fieldDisabled} />
              </Form.Item>
            ) : null}
          </>
        ),
        title: t('Basic information'),
      },
      {
        contentWidthPreset: 'wide',
        key: 'body',
        renderFields: () =>
          kind === 'article' ? (
            <Form.Item
              className="max-sm:!-mx-4"
              name="articleBody"
              validateTrigger={[]}
              rules={[
                {
                  validator: (_, document?: ArticleMarkdownDocument) => {
                    const parsed = document && readArticleMarkdown(document, document.source)
                    return parsed?.ok
                      ? Promise.resolve()
                      : Promise.reject(
                          new Error(
                            articleMarkdownErrorMessage(parsed || { error: 'empty', line: 1 }, t)
                          )
                        )
                  },
                },
              ]}
            >
              <ArticleMarkdownEditor
                disabled={fieldDisabled}
                readonly={isReadonly}
                onChange={() => {
                  if (form.getFieldError('articleBody').length)
                    void form.validateFields(['articleBody']).catch(() => undefined)
                }}
              />
            </Form.Item>
          ) : (
            <Form.Item
              name="body"
              validateTrigger={[]}
              rules={[
                {
                  validator: (_, blocks: PublishableContentSection[] = []) => {
                    if (!blocks.length)
                      return Promise.reject(new Error(t('Add at least one content block.')))
                    const invalid = blocks.findIndex(
                      (block) => !publishableContentSectionSchema.safeParse(block).success
                    )
                    if (invalid >= 0)
                      return Promise.reject(
                        new Error(t('Check the fields in block {index}.', { index: invalid + 1 }))
                      )
                    return publishableContentDocumentSchema.safeParse(blocks).success
                      ? Promise.resolve()
                      : Promise.reject(
                          new Error(
                            t('Reduce the number of images or links, or shorten the content.')
                          )
                        )
                  },
                },
              ]}
            >
              <StructuredContentEditor contentMode="publishable" disabled={fieldDisabled} />
            </Form.Item>
          ),
        title: t('Content body'),
      },
      {
        key: 'seo',
        renderFields: () => (
          <>
            <Form.Item
              label={t('SEO title')}
              name="seoTitle"
              rules={[{ max: 160 }]}
              extra={t('Leave blank to use the title.')}
            >
              <Input />
            </Form.Item>
            <Form.Item label={t('SEO description')} name="seoDescription" rules={[{ max: 320 }]}>
              <Input.TextArea rows={3} />
            </Form.Item>
          </>
        ),
        title: t('Search engine listing'),
      },
    ],
    stateCopy: {
      submitSuccessMessage: t('Content draft saved'),
    },
    title: t(
      parsedMode.ok && parsedMode.mode === 'add'
        ? 'New {kind}'
        : isReadonly
          ? 'View {kind}'
          : 'Edit {kind}',
      { kind: singular }
    ),
  }
  return (
    <>
      <div className={kind === 'article' ? 'max-sm:-mx-6' : 'contents'}>
        <BasicCrudFormRecipe spec={spec} />
      </div>
      <Modal
        open={Boolean(
          canPublish &&
          transitionContext &&
          transitionContext.kind === kind &&
          transitionContext.id === id &&
          transitionContext.version === detail?.version
        )}
        title={t(
          transitionContext?.action === 'publish'
            ? 'Publish this exact content version?'
            : 'Archive this content version?'
        )}
        okText={t('Confirm')}
        cancelText={t('Cancel')}
        confirmLoading={transitionLoading}
        okButtonProps={{ danger: transitionContext?.action === 'archive' }}
        cancelButtonProps={{ disabled: transitionLoading }}
        closable={!transitionLoading}
        keyboard={!transitionLoading}
        mask={{ closable: !transitionLoading }}
        onCancel={() => {
          if (!mutationLock.current) setTransitionContext(null)
        }}
        onOk={() => transitionForm.submit()}
        forceRender
      >
        <Typography.Paragraph type="secondary">
          {transitionContext?.title} ·{' '}
          {t('Saved v{version}', { version: transitionContext?.version ?? 0 })}
        </Typography.Paragraph>
        <Typography.Paragraph>
          {t(
            transitionContext?.action === 'publish'
              ? 'This content becomes available to future storefront versions. The current storefront is unchanged.'
              : 'Current references must be repaired before archive succeeds.'
          )}
        </Typography.Paragraph>
        <Form
          name={`content-${kind}-transition`}
          form={transitionForm}
          layout="vertical"
          disabled={transitionLoading}
          onFinish={(values) => void transition(values)}
        >
          <Form.Item
            name="reason"
            label={t('Transition reason')}
            rules={[
              { required: true, transform: (value: string) => value?.trim(), min: 3, max: 500 },
            ]}
          >
            <Input.TextArea rows={3} maxLength={500} />
          </Form.Item>
        </Form>
        {transitionError ? (
          <Alert type="error" showIcon title={localizeApiError(transitionError, t)} />
        ) : null}
      </Modal>
    </>
  )
}
