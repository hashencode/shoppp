import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import {
  Alert,
  App,
  Button,
  Checkbox,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Space,
  Tag,
  Typography,
  Upload,
} from 'antd'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import { getFormModeViewModel } from '../../routes/form-route-contract'
import {
  fetchPublishedProductRevisions,
  previewPublishedProductRevision,
  publishPublishedProductRevision,
  stagePublishedProductRevision,
  uploadCatalogMedia,
  type ProductDetail,
  type PublishedProductRevisionState,
} from '../../services/catalog/api'
import { FilePicker } from '../../shared/components/file-picker'
import { useI18n } from '../../shared/contexts/i18n-context'
import { localizeApiError } from '../../shared/i18n/api-error'
import { formatMinorCurrency } from '../../shared/i18n/format-currency'
import { BasicCrudFormRecipe, type BasicCrudFormSpec } from '../../shared/template-kit/form'
import { ProductIdentityFields, ProductSeoFields } from './product-text-fields'
import {
  contentFromValues,
  revisionContent,
  revisionValues,
  type RevisionValues,
} from './published-revision-values'

type Props = {
  canEdit: boolean
  detail: ProductDetail
  onBack: () => void
  onManageCollections?: () => void
  onReloadProduct: () => void
  onChanged: () => void
}

void React

const revisionStatusLabels = {
  draft: 'Draft',
  building: 'Building',
  published: 'Published',
  failed: 'Failed',
}

function LocalImage({
  file,
  alt,
  onSize,
}: {
  file: File
  alt: string
  onSize: (width: number, height: number) => void
}) {
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (!image.current || !URL.createObjectURL) return
    const src = URL.createObjectURL(file)
    image.current.src = src
    return () => URL.revokeObjectURL(src)
  }, [file])
  return (
    <img
      ref={image}
      alt={alt}
      className="block h-24 w-24 rounded object-contain"
      onLoad={(event) => {
        const { naturalWidth, naturalHeight } = event.currentTarget
        if (naturalWidth > 0 && naturalHeight > 0) onSize(naturalWidth, naturalHeight)
      }}
    />
  )
}

function RevisionUpload({
  keyPrefix,
  file,
  onFile,
  onChange,
  id,
  'aria-describedby': describedBy,
}: {
  keyPrefix: string
  file?: File
  onFile: (file: File) => void
  onChange?: (key: string) => void
  id?: string
  'aria-describedby'?: string
}) {
  const { t } = useI18n()
  const { message } = App.useApp()
  return (
    <FilePicker
      id={id}
      aria-describedby={describedBy}
      displayMode="button"
      nativeUploadProps={{
        accept: 'image/png,image/jpeg,image/gif,image/webp',
        beforeUpload: (image) => {
          const extension = (
            {
              'image/png': 'png',
              'image/jpeg': 'jpg',
              'image/gif': 'gif',
              'image/webp': 'webp',
            } as Record<string, string>
          )[image.type]
          if (!extension || !image.size || image.size > 10 * 1024 * 1024) {
            void message.error(t('Only JPEG, PNG, WebP, and GIF up to 10 MiB are allowed.'))
            return Upload.LIST_IGNORE
          }
          onChange?.(keyPrefix + '.' + extension)
          onFile(image)
          return false
        },
      }}
    >
      <Button>{file?.name ?? t('Choose image to upload')}</Button>
    </FilePicker>
  )
}

export function PublishedProductRevisionEditor({
  canEdit,
  detail,
  onBack,
  onManageCollections,
  onReloadProduct,
  onChanged,
}: Props) {
  const { t, locale } = useI18n()
  const { role, permissions } = useAuth()
  const { modal, message } = App.useApp()
  const [form] = Form.useForm<RevisionValues>()
  const [state, setState] = useState<PublishedProductRevisionState | null>(null)
  const [readError, setReadError] = useState<ApiError | null>(null)
  const [writeError, setWriteError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmation, setConfirmation] = useState<'draft' | 'reviews' | null>(null)
  const [reason, setReason] = useState('')
  const [releaseId, setReleaseId] = useState('')
  const [preview, setPreview] = useState<Awaited<
    ReturnType<typeof previewPublishedProductRevision>
  > | null>(null)
  const [pendingFiles, setPendingFiles] = useState<Record<string, File>>({})
  const [refreshRequired, setRefreshRequired] = useState(false)
  const alive = useRef(false)
  const lock = useRef(false)
  const publishAttempt = useRef<{ body: string; key: string } | null>(null)
  const readGeneration = useRef(0)
  const productId = detail.product.id
  const canPublish = canEdit && hasPermission(role, 'catalog.publish', permissions)
  const baseline = useMemo(
    () => state && revisionContent(detail, state, canEdit),
    [detail, state, canEdit]
  )
  const saved = useMemo(
    () => baseline && revisionValues(baseline, detail.product.slug),
    [baseline, detail.product.slug]
  )
  const values = Form.useWatch((data: RevisionValues) => data, { form, preserve: true }) ?? saved
  const building = state?.draft?.status === 'building'
  const disabled = !canEdit || Boolean(building) || refreshRequired
  const hasChanges = (current: RevisionValues | null | undefined) =>
    Boolean(
      saved &&
      current?.media &&
      (Object.keys(pendingFiles).length || JSON.stringify(current) !== JSON.stringify(saved))
    )
  const dirty = hasChanges(values)

  const load = useCallback(async () => {
    const generation = ++readGeneration.current
    try {
      const next = await fetchPublishedProductRevisions(productId)
      if (!alive.current || generation !== readGeneration.current) return
      setReadError(null)
      form.setFieldsValue(
        revisionValues(revisionContent(detail, next, canEdit), detail.product.slug)
      )
      setState(next)
      setRefreshRequired(next.productVersion !== detail.product.version)
      setPendingFiles({})
    } catch (cause) {
      if (alive.current && generation === readGeneration.current)
        setReadError(normalizeApiError(cause))
    }
  }, [canEdit, detail, form, productId])
  useEffect(() => {
    alive.current = true
    readGeneration.current++
    const timer = window.setTimeout(() => void load(), 0)
    return () => {
      window.clearTimeout(timer)
      alive.current = false
    }
  }, [load])

  const rememberFailure = (cause: unknown) => {
    const error = normalizeApiError(cause)
    setWriteError(error)
    if (
      error.status === 409 &&
      error.code !== 'idempotency_in_progress' &&
      error.code !== 'idempotency_unavailable'
    ) {
      setRefreshRequired(true)
      setConfirmation(null)
    }
  }
  const leave = (action: () => void) => {
    if (lock.current) return
    if (!hasChanges(form.getFieldsValue(true))) {
      action()
      return
    }
    modal.confirm({
      title: t('Unsaved changes'),
      content: t('Unsaved changes will be discarded.'),
      okText: t('Discard and leave'),
      cancelText: t('Continue editing'),
      onOk: action,
    })
  }
  const save = async () => {
    if (!state || !baseline || disabled || lock.current) return
    lock.current = true
    setBusy(true)
    setWriteError(null)
    try {
      const content = contentFromValues(form.getFieldsValue(true), baseline)
      for (const item of content.media) {
        const file = pendingFiles[item.id]
        if (file) await uploadCatalogMedia(item.r2Key, file)
      }
      if (!alive.current) return
      const draft = await stagePublishedProductRevision(productId, {
        content,
        expectedDraftVersion: state.draft?.version ?? null,
        expectedPublishedRevisionId: state.published?.id ?? null,
        expectedProductVersion: state.productVersion,
      })
      if (!alive.current) return
      const next = { ...state, draft }
      form.setFieldsValue(
        revisionValues(revisionContent(detail, next, canEdit), detail.product.slug)
      )
      setState(next)
      setPendingFiles({})
      setPreview(null)
      void message.success(
        t('Product revision saved as draft. The published page has not changed.')
      )
      onChanged()
    } catch (cause) {
      if (alive.current) rememberFailure(cause)
    } finally {
      lock.current = false
      if (alive.current) setBusy(false)
    }
  }
  const inspect = async () => {
    if (!state?.draft || lock.current) return
    lock.current = true
    setBusy(true)
    setWriteError(null)
    try {
      const result = await previewPublishedProductRevision(productId, state.draft.id)
      if (alive.current) setPreview(result)
    } catch (cause) {
      if (alive.current) rememberFailure(cause)
    } finally {
      lock.current = false
      if (alive.current) setBusy(false)
    }
  }
  const publish = async () => {
    if (
      !state ||
      !confirmation ||
      !canPublish ||
      refreshRequired ||
      lock.current ||
      reason.trim().length < 3
    )
      return
    const draft = confirmation === 'draft' ? state.draft : null
    if (
      confirmation === 'draft' &&
      (!draft || draft.status !== 'draft' || hasChanges(form.getFieldsValue(true)))
    )
      return
    lock.current = true
    setBusy(true)
    setWriteError(null)
    try {
      const input = {
        revisionId: draft?.id ?? null,
        expectedDraftVersion: draft?.version ?? null,
        expectedPublishedRevisionId: state.published?.id ?? null,
        expectedProductVersion: state.productVersion,
        reason: reason.trim(),
      }
      const body = JSON.stringify(input)
      if (publishAttempt.current?.body !== body) {
        publishAttempt.current = { body, key: crypto.randomUUID() }
      }
      const result = await publishPublishedProductRevision(
        productId,
        input,
        publishAttempt.current.key
      )
      if (!alive.current) return
      setConfirmation(null)
      setReleaseId(result.releaseId)
      setPreview(null)
      onChanged()
      try {
        const next = await fetchPublishedProductRevisions(productId)
        if (!alive.current) return
        // A review-only release can run while the merchant is editing product content.
        if (!hasChanges(form.getFieldsValue(true)))
          form.setFieldsValue(
            revisionValues(revisionContent(detail, next, canEdit), detail.product.slug)
          )
        else if (
          next.productVersion !== state.productVersion ||
          next.draft?.version !== state.draft?.version ||
          next.published?.id !== state.published?.id
        )
          setRefreshRequired(true)
        setState(next)
      } catch (cause) {
        if (alive.current) {
          setWriteError(normalizeApiError(cause))
          setRefreshRequired(true)
        }
      }
    } catch (cause) {
      if (alive.current) rememberFailure(cause)
    } finally {
      lock.current = false
      if (alive.current) setBusy(false)
    }
  }
  const beginPublish = (type: 'draft' | 'reviews') => {
    if (!canPublish || lock.current || refreshRequired) return
    publishAttempt.current = null
    setReason('')
    setWriteError(null)
    setConfirmation(type)
  }

  const mode = canEdit ? 'modify' : 'readonly'
  const spec: BasicCrudFormSpec<RevisionValues> = {
    parsedMode: { ok: true, mode, resourceKey: productId },
    modeView: getFormModeViewModel(mode),
    form,
    title: t(canEdit ? 'Edit product' : 'Product details'),
    permissionDenied: false,
    initialValues: saved ?? {},
    detailLoading: !state && !readError,
    detailError: readError,
    saveLoading: busy,
    isReadonly: disabled,
    stateCopy: { submitSuccessMessage: t('Product saved') },
    onSubmit: save,
    onBackToList: () => leave(onBack),
    onRetryDetail: () => void load(),
    onResetAll: () => {
      if (!saved || lock.current) return
      form.resetFields()
      form.setFieldsValue(saved)
      setPendingFiles({})
      setWriteError(null)
    },
    sections: [
      {
        key: 'basic',
        title: t('Basic information'),
        renderFields: () => (
          <>
            <ProductIdentityFields slugReadonly />
            <Form.Item name="brand" label={t('Brand')}>
              <Input maxLength={160} />
            </Form.Item>
            <details>
              <summary className="mb-4 cursor-pointer">{t('Detail content')}</summary>
              <Form.Item name="eyebrow" label={t('Detail eyebrow')}>
                <Input maxLength={160} />
              </Form.Item>
              <Form.Item name="heading" label={t('Detail heading')}>
                <Input maxLength={300} />
              </Form.Item>
              <Form.Item name="body" label={t('Detail text')}>
                <Input.TextArea maxLength={20000} rows={4} />
              </Form.Item>
              <Form.Item name="bullets" label={t('Detail bullets, one per line')}>
                <Input.TextArea rows={3} />
              </Form.Item>
            </details>
          </>
        ),
      },
      {
        key: 'images',
        title: t('Product images'),
        renderFields: () => (
          <Form.List name="media">
            {(fields, { add, remove, move }) => (
              <div className="space-y-5">
                {fields.map((field, index) => {
                  const item = form.getFieldValue(['media', field.name]) as
                    RevisionValues['media'][number] | undefined
                  if (!item) return null
                  const existing = detail.media.find((image) => image.id === item.id)
                  const src =
                    state?.draft?.mediaUrls?.[item.id] ??
                    state?.published?.mediaUrls?.[item.id] ??
                    existing?.url
                  const isNew = !saved?.media.some((image) => image.id === item.id)
                  return (
                    <section
                      className="space-y-4 border-0 border-b border-solid border-[var(--ant-color-border-secondary)] pb-5"
                      key={field.key}
                      role="group"
                      aria-label={t('Image') + ' ' + (index + 1)}
                    >
                      <div className="flex items-center justify-between gap-4">
                        <Typography.Text strong>
                          {t('Image')} {index + 1}
                        </Typography.Text>
                        {!disabled && (
                          <Space size={4}>
                            <Button
                              type="text"
                              icon={<ArrowUpOutlined />}
                              aria-label={t('Move up')}
                              disabled={busy || index === 0}
                              onClick={() => move(index, index - 1)}
                            />
                            <Button
                              type="text"
                              icon={<ArrowDownOutlined />}
                              aria-label={t('Move down')}
                              disabled={busy || index === fields.length - 1}
                              onClick={() => move(index, index + 1)}
                            />
                            <Button
                              type="text"
                              danger
                              icon={<DeleteOutlined />}
                              aria-label={t('Remove')}
                              disabled={busy || fields.length <= 1}
                              onClick={() => {
                                remove(field.name)
                                setPendingFiles((files) => {
                                  const rest = { ...files }
                                  delete rest[item.id]
                                  return rest
                                })
                              }}
                            />
                          </Space>
                        )}
                      </div>
                      {pendingFiles[item.id] ? (
                        <LocalImage
                          file={pendingFiles[item.id]!}
                          alt={item.altText}
                          onSize={(width, height) => {
                            form.setFieldValue(['media', index, 'width'], width)
                            form.setFieldValue(['media', index, 'height'], height)
                          }}
                        />
                      ) : (
                        src && (
                          <img
                            src={src}
                            alt={item.altText}
                            className="block h-24 w-24 rounded object-contain"
                          />
                        )
                      )}
                      {isNew && (
                        <Form.Item
                          label={t('Image')}
                          name={[field.name, 'r2Key']}
                          rules={[{ required: true, message: t('Select an image') }]}
                        >
                          <RevisionUpload
                            keyPrefix={'catalog/products/' + productId + '/' + item.id}
                            file={pendingFiles[item.id]}
                            onFile={(file) =>
                              setPendingFiles((files) => ({ ...files, [item.id]: file }))
                            }
                          />
                        </Form.Item>
                      )}
                      <Form.Item
                        label={t('Image description')}
                        name={[field.name, 'altText']}
                        rules={[{ required: true, whitespace: true, max: 300 }]}
                      >
                        <Input maxLength={300} />
                      </Form.Item>
                      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-x-4">
                        <Form.Item
                          name={[field.name, 'width']}
                          label={t('Width')}
                          rules={[{ required: true, type: 'number', min: 1 }]}
                          className="!mb-0"
                        >
                          <InputNumber className="w-full" min={1} precision={0} />
                        </Form.Item>
                        <Form.Item
                          name={[field.name, 'height']}
                          label={t('Height')}
                          rules={[{ required: true, type: 'number', min: 1 }]}
                          className="!mb-0"
                        >
                          <InputNumber className="w-full" min={1} precision={0} />
                        </Form.Item>
                      </div>
                    </section>
                  )
                })}
                {!disabled && (
                  <Button
                    block
                    type="dashed"
                    icon={<PlusOutlined aria-hidden="true" />}
                    disabled={busy || fields.length >= 20}
                    onClick={() =>
                      add({
                        id: crypto.randomUUID(),
                        r2Key: '',
                        altText: '',
                        width: undefined,
                        height: undefined,
                      })
                    }
                  >
                    {t('Add image')}
                  </Button>
                )}
              </div>
            )}
          </Form.List>
        ),
      },
      {
        key: 'variants',
        title: t('Variants and pricing'),
        renderFields: () => (
          <div className="space-y-6">
            {detail.variants.map((variant) => {
              const index = values?.variants?.findIndex((item) => item.id === variant.id) ?? -1
              const options = values?.variants?.[index]?.optionValues
              return (
                <section
                  key={variant.id}
                  aria-label={variant.sku}
                  className="space-y-3 border-0 border-b border-solid border-[var(--ant-color-border-secondary)] pb-4"
                >
                  <Typography.Text strong>{variant.sku}</Typography.Text>
                  {options ? (
                    Object.entries(options).map(([key]) => (
                      <Form.Item
                        key={key}
                        label={key}
                        name={['variants', index, 'optionValues', key]}
                        rules={[{ required: true, whitespace: true, max: 160 }]}
                      >
                        <Input maxLength={160} />
                      </Form.Item>
                    ))
                  ) : (
                    <div>{variant.title}</div>
                  )}
                  <Descriptions
                    size="small"
                    column={1}
                    items={[
                      {
                        key: 'price',
                        label: t('Price'),
                        children: (
                          <div>
                            {detail.prices
                              .filter((price) => price.variant_id === variant.id)
                              .map((price) => (
                                <div key={price.price_list_code}>
                                  {formatMinorCurrency(price.amount, price.currency, locale)}
                                  {price.compare_at_amount != null && (
                                    <>
                                      {' '}
                                      · {t('compare at')}{' '}
                                      {formatMinorCurrency(
                                        price.compare_at_amount,
                                        price.currency,
                                        locale
                                      )}
                                    </>
                                  )}{' '}
                                  · {price.price_list_code}
                                </div>
                              ))}
                          </div>
                        ),
                      },
                      { key: 'weight', label: t('Weight (grams)'), children: variant.weight_grams },
                      { key: 'length', label: t('Length (mm)'), children: variant.length_mm ?? 0 },
                      { key: 'width', label: t('Width (mm)'), children: variant.width_mm ?? 0 },
                      { key: 'height', label: t('Height (mm)'), children: variant.height_mm ?? 0 },
                    ]}
                  />
                </section>
              )
            })}
            {baseline?.optionDefinitions
              ?.filter((definition) => definition.presentation === 'color')
              .map((definition) => (
                <div key={definition.name}>
                  <Typography.Text strong>
                    {definition.name} · {t('Swatch')}
                  </Typography.Text>
                  <div className="mt-2 flex flex-wrap gap-3">
                    {definition.values.map((choice) => (
                      <span key={choice.label}>
                        {choice.label} · {choice.swatch}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            <Typography.Text strong>{t('Specifications')}</Typography.Text>
            <Form.List name="specifications">
              {(fields, { add, remove }) => (
                <div className="space-y-4">
                  {fields.map((field, index) => (
                    <div
                      key={field.key}
                      className="space-y-3 border-0 border-b border-solid border-[var(--ant-color-border-secondary)] pb-4"
                    >
                      <div className="flex items-center justify-between gap-4">
                        <Typography.Text strong>
                          {t('Specification')} {index + 1}
                        </Typography.Text>
                        {!disabled && (
                          <Button
                            type="text"
                            danger
                            aria-label={t('Remove specification')}
                            icon={<DeleteOutlined />}
                            onClick={() => remove(field.name)}
                          />
                        )}
                      </div>
                      <Form.Item
                        name={[field.name, 'label']}
                        label={t('Specification label')}
                        rules={[{ required: true, whitespace: true, max: 160 }]}
                        className="!mb-0"
                      >
                        <Input maxLength={160} />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, 'value']}
                        label={t('Specification value')}
                        rules={[{ required: true, whitespace: true, max: 1000 }]}
                        className="!mb-0"
                      >
                        <Input maxLength={1000} />
                      </Form.Item>
                    </div>
                  ))}
                  {!disabled && (
                    <Button
                      block
                      type="dashed"
                      icon={<PlusOutlined aria-hidden="true" />}
                      disabled={busy || fields.length >= 30}
                      onClick={() => add({ label: '', value: '' })}
                    >
                      {t('Add specification')}
                    </Button>
                  )}
                </div>
              )}
            </Form.List>
          </div>
        ),
      },
      {
        key: 'sales',
        title: t('Sales settings'),
        renderFields: () => (
          <>
            <Descriptions
              size="small"
              column={1}
              className="mb-4"
              items={[
                {
                  key: 'status',
                  label: t('Publication status'),
                  children: <Tag>{t('Published')}</Tag>,
                },
                {
                  key: 'draft',
                  label: t('Revision status'),
                  children: state?.draft
                    ? t(revisionStatusLabels[state.draft.status])
                    : t('No draft'),
                },
                {
                  key: 'collections',
                  label: t('Product collections'),
                  children: (
                    <Space wrap>
                      {detail.collections?.map((item) => item.name).join(', ') || '—'}
                      {onManageCollections && canEdit && (
                        <Button
                          type="link"
                          size="small"
                          disabled={busy}
                          onClick={() => leave(onManageCollections)}
                        >
                          {t('Manage Collection membership')}
                        </Button>
                      )}
                    </Space>
                  ),
                },
                {
                  key: 'tags',
                  label: t('Tags'),
                  children: detail.categories?.length
                    ? detail.categories.map(({ id, name }) => <Tag key={id}>{name}</Tag>)
                    : '—',
                },
              ]}
            />
            <Form.Item name="unverified" valuePropName="checked">
              <Checkbox>
                {t(
                  'Options are unverified; hide purchasing until a verified assortment is published'
                )}
              </Checkbox>
            </Form.Item>
            {baseline?.presentation?.defaultVariantId && (
              <p>
                {t('Default variant')} ·{' '}
                {
                  detail.variants.find(
                    (item) => item.id === baseline.presentation?.defaultVariantId
                  )?.sku
                }
              </p>
            )}
            {baseline?.presentation?.detailMediaId && (
              <p>
                {t('Detail media')} ·{' '}
                {values?.media?.find((item) => item.id === baseline.presentation?.detailMediaId)
                  ?.altText || '—'}
              </p>
            )}
            <div className="space-y-3">
              <Space wrap>
                {state?.draft && (
                  <Button disabled={busy || refreshRequired} onClick={() => void inspect()}>
                    {t('Inspect saved revision')}
                  </Button>
                )}
                {canPublish && (
                  <>
                    <Button
                      disabled={
                        busy || dirty || state?.draft?.status !== 'draft' || refreshRequired
                      }
                      onClick={() => beginPublish('draft')}
                    >
                      {t('Publish staged revision')}
                    </Button>
                    <Button
                      disabled={busy || refreshRequired || Boolean(building)}
                      onClick={() => beginPublish('reviews')}
                    >
                      {t('Publish review updates')}
                    </Button>
                  </>
                )}
                {building && (
                  <Button disabled={busy} onClick={() => leave(onReloadProduct)}>
                    {t('Reload')}
                  </Button>
                )}
              </Space>
              {dirty && state?.draft && canPublish && (
                <div>{t('Save or discard edits before publishing.')}</div>
              )}
              {releaseId && (
                <div>
                  {t('Revision publication started. The storefront changes after deployment.')}
                  <details>
                    <summary>{t('Product publication details')}</summary>
                    {releaseId}
                  </details>
                </div>
              )}
            </div>
          </>
        ),
      },
      { key: 'seo', title: t('Search engine listing'), renderFields: () => <ProductSeoFields /> },
    ],
    renderAfterForm: ((writeError && !confirmation) || refreshRequired) && (
      <Alert
        showIcon
        type="error"
        title={refreshRequired ? t('Reload saved draft') : localizeApiError(writeError, t)}
        action={
          refreshRequired ? (
            <Button disabled={busy} onClick={() => leave(onReloadProduct)}>
              {t('Reload')}
            </Button>
          ) : undefined
        }
      />
    ),
  }

  return (
    <section aria-label={state ? t('Published Product revision') : undefined}>
      <BasicCrudFormRecipe spec={spec} />
      {confirmation && (
        <Modal
          open
          title={t(confirmation === 'draft' ? 'Publish staged revision' : 'Publish review updates')}
          okText={t('Publish')}
          cancelText={t('Cancel')}
          confirmLoading={busy}
          okButtonProps={{ disabled: reason.trim().length < 3 }}
          cancelButtonProps={{ disabled: busy }}
          closable={!busy}
          mask={{ closable: !busy }}
          keyboard={!busy}
          onCancel={() => {
            if (!lock.current) {
              setConfirmation(null)
              setWriteError(null)
            }
          }}
          onOk={() => void publish()}
        >
          <Typography.Paragraph>
            {t(
              'Publishing starts a public storefront build. Changes appear only after deployment.'
            )}
          </Typography.Paragraph>
          <Form.Item
            label={t('Publication reason')}
            htmlFor="product-publication-reason"
            layout="vertical"
            required
          >
            <Input.TextArea
              id="product-publication-reason"
              rows={3}
              maxLength={500}
              disabled={busy}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Form.Item>
          {writeError && <Alert showIcon type="error" title={localizeApiError(writeError, t)} />}
        </Modal>
      )}
      {preview && (
        <Modal
          open
          title={t('Saved revision data')}
          footer={null}
          onCancel={() => setPreview(null)}
        >
          <Typography.Title level={5}>{preview.product.name}</Typography.Title>
          <Typography.Paragraph>{preview.product.description}</Typography.Paragraph>
          <div className="flex flex-wrap gap-3">
            {preview.product.media.map((item) => (
              <img
                key={item.id}
                src={item.src}
                alt={item.alt}
                className="h-24 w-24 rounded object-contain"
              />
            ))}
          </div>
        </Modal>
      )}
    </section>
  )
}
