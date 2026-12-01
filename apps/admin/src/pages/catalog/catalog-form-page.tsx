import { Alert, Button, ColorPicker, Divider, Form, Input, Select, App, Typography } from 'antd'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import {
  createCatalogProduct,
  fetchCatalogProduct,
  updateCatalogProduct,
  updateCatalogProductOptionDefinitions,
  updateCatalogProductPresentation,
  uploadCatalogMedia,
  type ProductDetail,
  type ProductOptionDefinition,
  type ProductPresentation,
} from '../../services/catalog/api'
import {
  LIST_REFRESH_CHANNEL,
  LIST_REFRESH_EVENT,
} from '../../shared/constants/list-refresh-channel'
import { useCurrentTranslate, useI18n } from '../../shared/contexts/i18n-context'
import { BasicCrudFormRecipe, type BasicCrudFormSpec } from '../../shared/template-kit/form'
import {
  goBackOrCloseWindow,
  useFormModeAccess,
  useListRefreshChannel,
} from '../../shared/template-kit/hooks'
import { CrudFormDrawerRecipe } from '../../shared/template-kit/recipes/crud-form-drawer-recipe'
import { SortActionGroup } from '../../shared/components/sort-action-group'
import { PublishedProductRevisionEditor } from './published-product-revision-editor'
import { suggestEnglishSlug } from '../../shared/content/suggest-english-slug'
import { useLatestRequest } from '../../shared/template-kit/hooks/use-latest-request'
import { ProductIdentityFields, ProductSeoFields } from './product-text-fields'
import {
  draftDefaults,
  productDraftValues,
  productDraftPayload,
  DraftVariantFields,
  DraftMediaFields,
  ProductTagsField,
  type CatalogFormValues,
} from './product-draft-fields'

void React

type PresentationSaveResult =
  { success: true } | { success: false; error: ApiError } | { cancelled: true }

type OptionFieldError = { kind: 'invalid-swatch' } | { kind: 'request'; message: string }

const safeMediaKey = (file: File) => {
  const normalized = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-')
  return `catalog/products/${crypto.randomUUID()}-${normalized}`
}

const deriveOptionDefinitions = (detail: ProductDetail): ProductOptionDefinition[] => {
  try {
    const stored = JSON.parse(detail.product.option_definitions_json) as ProductOptionDefinition[]
    if (stored.length > 0) return stored
  } catch {
    // The API rejects invalid persisted JSON; old rows still receive a safe derived text view.
  }
  const valuesByName = new Map<string, string[]>()
  detail.variants.forEach((variant) => {
    const optionValues = JSON.parse(variant.option_values_json) as Record<string, string>
    Object.entries(optionValues).forEach(([name, value]) => {
      const values = valuesByName.get(name) ?? []
      if (!values.includes(value)) values.push(value)
      valuesByName.set(name, values)
    })
  })
  return [...valuesByName].map(([name, values]) => ({
    name,
    presentation: 'text',
    values: values.map((label) => ({ label })),
  }))
}

const deriveProductPresentation = (detail: ProductDetail): ProductPresentation => {
  if (detail.product.presentation_json) {
    try {
      return JSON.parse(detail.product.presentation_json) as ProductPresentation
    } catch {
      // The API and database reject invalid JSON; retain a safe empty editor for legacy rows.
    }
  }
  return { specifications: [] }
}

const normalizeProductPresentation = (presentation: ProductPresentation): ProductPresentation => {
  const text = (value?: string) => value?.trim() || undefined
  const { brand, defaultVariantId, detail, detailMediaId, specifications, ...retained } =
    presentation
  return {
    ...retained,
    ...(text(brand) ? { brand: text(brand) } : {}),
    ...(defaultVariantId ? { defaultVariantId: defaultVariantId } : {}),
    ...(detail &&
    (text(detail.body) || text(detail.eyebrow) || text(detail.heading) || detail.bullets.length)
      ? {
          detail: {
            ...(text(detail.body) ? { body: text(detail.body) } : {}),
            bullets: detail.bullets.map((bullet) => bullet.trim()).filter(Boolean),
            ...(text(detail.eyebrow) ? { eyebrow: text(detail.eyebrow) } : {}),
            ...(text(detail.heading) ? { heading: text(detail.heading) } : {}),
          },
        }
      : {}),
    ...(detailMediaId ? { detailMediaId: detailMediaId } : {}),
    specifications: specifications.map(({ label, value }) => ({
      label: label.trim(),
      value: value.trim(),
    })),
  }
}

const ProductForm = () => {
  const { message, modal } = App.useApp()
  const [form] = Form.useForm<CatalogFormValues>()
  const { t } = useI18n()
  const translateNow = useCurrentTranslate()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const fromSetupGuide = searchParams.get('from') === 'setup-guide'
  const [files, setFiles] = useState<Record<string, File>>({})
  const [detailData, setDetailData] = useState<ProductDetail | null>(null)
  const [saveLoading, setSaveLoading] = useState(false)
  const [saveError, setSaveError] = useState<ApiError | null>(null)
  const alive = useRef(true)
  const savedForm = useRef(JSON.stringify(draftDefaults))
  const [optionDefinitions, setOptionDefinitions] = useState<ProductOptionDefinition[]>([])
  const [optionExpectedVersion, setOptionExpectedVersion] = useState(0)
  const [optionErrors, setOptionErrors] = useState<Record<string, OptionFieldError>>({})
  const [optionSaving, setOptionSaving] = useState(false)
  const [presentationEditor, setPresentationEditor] = useState<'options' | 'presentation' | null>(
    null
  )
  const [swatchConfirmOpen, setSwatchConfirmOpen] = useState(false)
  const [presentationForm] = Form.useForm()
  const [savedOptions, setSavedOptions] = useState<ProductOptionDefinition[]>([])
  const [savedPresentation, setSavedPresentation] = useState<ProductPresentation>({
    specifications: [],
  })
  const mutationLock = useRef(false)
  const [optionHydrationKey, setOptionHydrationKey] = useState<string | null>(null)
  const [productPresentation, setProductPresentation] = useState<ProductPresentation>({
    specifications: [],
  })
  const [presentationExpectedVersion, setPresentationExpectedVersion] = useState(0)
  const [presentationSaving, setPresentationSaving] = useState(false)
  const [presentationError, setPresentationError] = useState<'invalid-specifications' | null>(null)
  const specificationFields = useRef<HTMLDivElement>(null)
  const [presentationRequestError, setPresentationRequestError] = useState<string | null>(null)
  const { role, permissions } = useAuth()
  const { publishRefresh } = useListRefreshChannel({
    channelName: LIST_REFRESH_CHANNEL,
    eventType: LIST_REFRESH_EVENT.REFRESH_LIST,
  })
  const { parsedMode, modeView, isReadonly, permissionDenied } = useFormModeAccess({
    searchParams,
    role,
    grantedPermissions: permissions,
    permissions: { read: 'catalog.read', write: 'catalog.write' },
  })

  const id = parsedMode.ok ? parsedMode.resourceKey : null
  const {
    loading: fetching,
    error: detailError,
    run: requestDetail,
  } = useLatestRequest({ request: fetchCatalogProduct, mapError: normalizeApiError })
  const detailLoading = Boolean(
    id && !permissionDenied && (fetching || (!detailData && !detailError))
  )
  const loadDetail = useCallback(async () => {
    if (!id || permissionDenied || !modeView?.canFetch) return
    const next = await requestDetail(id)
    if (!next || !alive.current) return
    setDetailData(next)
    setSaveError(null)
    form.setFieldsValue(productDraftValues(next))
    savedForm.current = JSON.stringify(form.getFieldsValue(true))
    setFiles({})
  }, [form, id, modeView?.canFetch, permissionDenied, requestDetail])
  useEffect(() => {
    alive.current = true
    const timer = window.setTimeout(() => {
      void loadDetail()
    }, 0)
    return () => {
      alive.current = false
      window.clearTimeout(timer)
    }
  }, [loadDetail])

  const detailOptionHydrationKey = detailData
    ? `${detailData.product.id}:${detailData.product.version}`
    : null
  if (detailOptionHydrationKey !== optionHydrationKey) {
    setOptionHydrationKey(detailOptionHydrationKey)
    const nextOptions = detailData ? deriveOptionDefinitions(detailData) : []
    const nextPresentation = detailData
      ? deriveProductPresentation(detailData)
      : { specifications: [] }
    setSavedOptions(structuredClone(nextOptions))
    setSavedPresentation(structuredClone(nextPresentation))
    setOptionDefinitions(nextOptions)
    setOptionExpectedVersion(detailData?.product.version ?? 0)
    setOptionErrors({})
    setPresentationRequestError(null)
    setProductPresentation(nextPresentation)
    setPresentationExpectedVersion(detailData?.product.version ?? 0)
    setPresentationError(null)
  }

  const isAddMode = parsedMode.ok && parsedMode.mode === 'add'
  const effectiveReadonly = isReadonly || detailData?.product.status === 'archived'
  const optionPresentationReadonly = Boolean(
    !detailData ||
    isReadonly ||
    detailData.product.status === 'published' ||
    detailData.product.status === 'archived'
  )

  const back = useCallback(() => {
    if (fromSetupGuide) navigate('/catalog/products?from=setup-guide')
    else goBackOrCloseWindow('/catalog/products')
  }, [fromSetupGuide, navigate])
  const goToCollections = useCallback(() => {
    if (!detailData) return
    const params = new URLSearchParams({
      handoffProductId: detailData.product.id,
      returnTo: `/catalog/products/form?${searchParams.toString()}`,
    })
    navigate(`/catalog/collections?${params.toString()}`)
  }, [detailData, navigate, searchParams])
  const guardLeave = useCallback(
    (proceed: () => void, collections = false) => {
      const values = form.getFieldsValue(true)
      if (
        effectiveReadonly ||
        (Object.keys(files).length === 0 &&
          (!form.isFieldsTouched() || JSON.stringify(values) === savedForm.current))
      )
        return proceed()
      modal.confirm({
        title: t('Leave with unsaved Product changes?'),
        content: t(
          collections
            ? 'Collection membership is edited separately. Continuing discards unsaved Product changes.'
            : 'Unsaved changes will be discarded.'
        ),
        okText: t(collections ? 'Open Collection management' : 'Discard and leave'),
        cancelText: t('Continue editing'),
        onOk: proceed,
      })
    },
    [form, effectiveReadonly, files, modal, t]
  )

  const replaceOptionDefinition = useCallback(
    (
      definitionIndex: number,
      update: (definition: ProductOptionDefinition) => ProductOptionDefinition
    ) => {
      setOptionDefinitions((current) =>
        current.map((definition, index) =>
          index === definitionIndex ? update(definition) : definition
        )
      )
    },
    []
  )

  const changePresentation = useCallback(
    (definitionIndex: number, presentation: ProductOptionDefinition['presentation']) => {
      const definition = optionDefinitions[definitionIndex]
      if (!definition || definition.presentation === presentation) return
      const apply = () =>
        replaceOptionDefinition(definitionIndex, (current) => ({
          ...current,
          presentation,
          values: current.values.map(({ label, swatch }) =>
            presentation === 'text' ? { label } : { label, ...(swatch ? { swatch } : {}) }
          ),
        }))
      if (presentation === 'text' && definition.values.some(({ swatch }) => swatch)) {
        setSwatchConfirmOpen(true)
        modal.confirm({
          afterClose: () => setSwatchConfirmOpen(false),
          title: t('Remove color swatches?'),
          content: t('Changing this option to text presentation removes every saved swatch.'),
          okText: t('Confirm and save'),
          onOk: apply,
        })
        return
      }
      apply()
    },
    [modal, optionDefinitions, replaceOptionDefinition, t]
  )

  const changeSwatch = useCallback(
    (definitionIndex: number, valueIndex: number, swatch: string) => {
      replaceOptionDefinition(definitionIndex, (definition) => ({
        ...definition,
        values: definition.values.map((value, index) =>
          index === valueIndex ? { ...value, swatch: swatch.toLowerCase() } : value
        ),
      }))
      setOptionErrors((current) => {
        const next = { ...current }
        delete next[`${definitionIndex}:${valueIndex}`]
        return next
      })
    },
    [replaceOptionDefinition]
  )

  const saveOptionDefinitions = useCallback(async (): Promise<PresentationSaveResult> => {
    if (
      !detailData ||
      optionPresentationReadonly ||
      mutationLock.current ||
      saveLoading ||
      optionDefinitions.length === 0
    )
      return { cancelled: true }
    const errors: Record<string, OptionFieldError> = {}
    optionDefinitions.forEach((definition, definitionIndex) => {
      if (definition.presentation !== 'color') return
      definition.values.forEach((value, valueIndex) => {
        if (!value.swatch || !/^#[0-9a-f]{6}$/.test(value.swatch)) {
          errors[`${definitionIndex}:${valueIndex}`] = { kind: 'invalid-swatch' }
        }
      })
    })
    setOptionErrors(errors)
    setPresentationRequestError(null)
    if (Object.keys(errors).length) return { cancelled: true }
    mutationLock.current = true
    setOptionSaving(true)
    try {
      const result = await updateCatalogProductOptionDefinitions(
        detailData.product.id,
        optionDefinitions,
        optionExpectedVersion
      )
      setSavedOptions(structuredClone(result.optionDefinitions))
      setOptionDefinitions(result.optionDefinitions)
      setOptionExpectedVersion(result.version)
      setPresentationExpectedVersion(result.version)
      return { success: true }
    } catch (error) {
      const normalized = normalizeApiError(error)
      const details = Array.isArray(normalized.details) ? normalized.details : []
      const fieldErrors: Record<string, OptionFieldError> = {}
      details.forEach((detail) => {
        if (!detail || typeof detail !== 'object' || !('path' in detail)) return
        const path = (detail as { message?: string; path?: unknown[] }).path
        const definitionIndex = path?.[1]
        const valueIndex = path?.[3]
        if (typeof definitionIndex === 'number' && typeof valueIndex === 'number') {
          fieldErrors[`${definitionIndex}:${valueIndex}`] = {
            kind: 'request',
            message: (detail as { message?: string }).message ?? normalized.message,
          }
        }
      })
      setOptionErrors(fieldErrors)
      if (!Object.keys(fieldErrors).length) setPresentationRequestError(normalized.message)
      return { success: false, error: normalized }
    } finally {
      mutationLock.current = false
      setOptionSaving(false)
    }
  }, [
    detailData,
    optionDefinitions,
    optionExpectedVersion,
    optionPresentationReadonly,
    saveLoading,
  ])

  const saveProductPresentation = useCallback(async (): Promise<PresentationSaveResult> => {
    if (!detailData || optionPresentationReadonly || mutationLock.current || saveLoading)
      return { cancelled: true }
    setPresentationRequestError(null)
    const specifications = productPresentation.specifications.map(({ label, value }) => ({
      label: label.trim(),
      value: value.trim(),
    }))
    const duplicateLabels = new Set<string>()
    const labels = new Set<string>()
    specifications.forEach(({ label }) => {
      const normalized = label.toLocaleLowerCase()
      if (labels.has(normalized)) duplicateLabels.add(normalized)
      labels.add(normalized)
    })
    const firstInvalidIndex = specifications.findIndex(
      ({ label, value }) => !label || !value || duplicateLabels.has(label.toLocaleLowerCase())
    )
    if (firstInvalidIndex >= 0) {
      setPresentationError('invalid-specifications')
      const { label } = specifications[firstInvalidIndex]!
      const field = !label || duplicateLabels.has(label.toLocaleLowerCase()) ? 'label' : 'value'
      const input = specificationFields.current?.querySelector<HTMLInputElement>(
        `#specification-${field}-${firstInvalidIndex}`
      )
      input?.scrollIntoView?.({ block: 'center' })
      input?.focus({ preventScroll: true })
      return { cancelled: true }
    }
    const normalized = normalizeProductPresentation(productPresentation)
    mutationLock.current = true
    setPresentationSaving(true)
    setPresentationError(null)
    try {
      const result = await updateCatalogProductPresentation(
        detailData.product.id,
        normalized,
        presentationExpectedVersion
      )
      setSavedPresentation(structuredClone(result.presentation))
      setProductPresentation(result.presentation)
      setPresentationExpectedVersion(result.version)
      setOptionExpectedVersion(result.version)
      return { success: true }
    } catch (error) {
      const normalized = normalizeApiError(error)
      setPresentationRequestError(normalized.message)
      return { success: false, error: normalized }
    } finally {
      mutationLock.current = false
      setPresentationSaving(false)
    }
  }, [
    detailData,
    optionPresentationReadonly,
    saveLoading,
    presentationExpectedVersion,
    productPresentation,
  ])
  const presentationControlsDisabled =
    optionPresentationReadonly || saveLoading || optionSaving || presentationSaving
  const moveSpecification = (index: number, offset: -1 | 1) => {
    setProductPresentation((current) => {
      const specifications = [...current.specifications]
      const target = index + offset
      if (target < 0 || target >= specifications.length) return current
      ;[specifications[index], specifications[target]] = [
        specifications[target]!,
        specifications[index]!,
      ]
      return { ...current, specifications }
    })
  }
  const spec = useMemo<BasicCrudFormSpec<CatalogFormValues>>(
    () => ({
      parsedMode,
      modeView,
      permissionDenied,
      detailLoading,
      detailError,
      saveLoading: saveLoading || optionSaving || presentationSaving,
      isReadonly: effectiveReadonly,
      form,
      initialValues: draftDefaults,
      title: t(isAddMode ? 'New product' : isReadonly ? 'Product details' : 'Edit product'),
      stateCopy: {
        submitSuccessMessage: t(isAddMode ? 'Product created' : 'Product saved'),
      },
      onBackToList: () => guardLeave(back),
      onRetryDetail: () => void loadDetail(),
      onResetAll: () => {
        setFiles({})
        form.resetFields()
        if (detailData) form.setFieldsValue(productDraftValues(detailData))
        savedForm.current = JSON.stringify(form.getFieldsValue(true))
        setSaveError(null)
      },
      onSubmit: async () => {
        if (
          permissionDenied ||
          effectiveReadonly ||
          mutationLock.current ||
          presentationEditor !== null
        )
          return
        mutationLock.current = true
        setSaveLoading(true)
        setSaveError(null)
        try {
          const payload = productDraftPayload(form.getFieldsValue(true), detailData)
          for (const media of payload.media) {
            const file = files[media.r2Key]
            if (file) await uploadCatalogMedia(media.r2Key, file)
            if (!alive.current) return
          }
          const saved = detailData
            ? await updateCatalogProduct(detailData.product.id, {
                ...payload,
                expectedVersion: optionExpectedVersion,
              })
            : await createCatalogProduct(payload)
          publishRefresh({ source: 'catalog-form' })
          if (!alive.current) return
          void message.success(translateNow(isAddMode ? 'Product created' : 'Product saved'))
          if (isAddMode) {
            const next = new URLSearchParams(searchParams)
            next.set('mode', 'modify')
            next.set('id', saved.id)
            navigate(`/catalog/products/form?${next}`, { replace: true })
          } else await loadDetail()
        } catch (cause) {
          if (alive.current) setSaveError(normalizeApiError(cause))
        } finally {
          mutationLock.current = false
          if (alive.current) setSaveLoading(false)
        }
      },
      sections: [
        {
          key: 'basic',
          title: t('Basic information'),
          renderFields: () => (
            <>
              {saveError && (
                <Alert
                  className="mb-4"
                  showIcon
                  type="error"
                  title={saveError.message}
                  action={
                    detailData && saveError.status === 409 ? (
                      <Button
                        onClick={() =>
                          modal.confirm({
                            title: t('Reload and discard local edits'),
                            content: t('Unsaved changes will be discarded.'),
                            okText: t('Reload'),
                            cancelText: t('Continue editing'),
                            onOk: loadDetail,
                          })
                        }
                      >
                        {t('Reload')}
                      </Button>
                    ) : undefined
                  }
                />
              )}
              <ProductIdentityFields
                onNameBlur={(name) => {
                  if (!isAddMode || form.isFieldTouched('slug') || form.getFieldValue('slug'))
                    return
                  const suggested = suggestEnglishSlug(name)
                  if (suggested) form.setFieldValue('slug', suggested)
                }}
              />
              {detailData && (
                <section aria-label={t('Product presentation')} className="space-y-3">
                  {productPresentation.brand && <p>{productPresentation.brand}</p>}
                  {productPresentation.specifications.length > 0 && (
                    <p>
                      {t('Specifications')} · {productPresentation.specifications.length}
                    </p>
                  )}
                  <Button
                    disabled={
                      saveLoading ||
                      optionSaving ||
                      presentationSaving ||
                      presentationEditor !== null
                    }
                    onClick={() => setPresentationEditor('presentation')}
                  >
                    {t(
                      isReadonly || optionPresentationReadonly
                        ? 'View product presentation'
                        : 'Edit product presentation'
                    )}
                  </Button>
                </section>
              )}
            </>
          ),
        },
        {
          key: 'media',
          title: t('Product images'),
          renderFields: () => (
            <DraftMediaFields
              detail={detailData}
              files={files}
              form={form}
              readonly={effectiveReadonly}
              onPick={(index, file) => {
                const old = form.getFieldValue(['media', index, 'r2Key'])
                const next = safeMediaKey(file)
                setFiles((current) => {
                  const updated = { ...current, [next]: file }
                  if (old) delete updated[old]
                  return updated
                })
                form.setFieldValue(['media', index, 'r2Key'], next)
              }}
            />
          ),
        },
        {
          key: 'variants',
          title: t('Variants and pricing'),
          renderFields: () => (
            <>
              <DraftVariantFields detail={detailData} isNew={isAddMode} />
              {detailData && optionDefinitions.length > 0 && (
                <section aria-label={t('Option presentation')} className="space-y-3">
                  <p>
                    {optionDefinitions
                      .map(
                        (definition) =>
                          `${definition.name}: ${definition.values.map(({ label }) => label).join(', ')}`
                      )
                      .join(' · ') || '—'}
                  </p>
                  <Button
                    disabled={
                      saveLoading ||
                      optionSaving ||
                      presentationSaving ||
                      presentationEditor !== null ||
                      optionDefinitions.length === 0
                    }
                    onClick={() => setPresentationEditor('options')}
                  >
                    {t(
                      isReadonly || optionPresentationReadonly
                        ? 'View option presentation'
                        : 'Edit option presentation'
                    )}
                  </Button>
                </section>
              )}
            </>
          ),
        },
        {
          key: 'sales',
          title: t('Sales settings'),
          renderFields: () => (
            <>
              {detailData?.product.status === 'archived' ? (
                <Form.Item label={t('Publication status')}>{t('Archived')}</Form.Item>
              ) : (
                <Form.Item
                  name="publicationStatus"
                  label={t('Publication status')}
                  rules={[{ required: true }]}
                >
                  <Select
                    options={[
                      { value: 'draft', label: t('Draft') },
                      { value: 'scheduled', label: t('Scheduled') },
                    ]}
                  />
                </Form.Item>
              )}
              <Form.Item
                noStyle
                shouldUpdate={(a, b) => a.publicationStatus !== b.publicationStatus}
              >
                {({ getFieldValue }) =>
                  getFieldValue('publicationStatus') === 'scheduled' && (
                    <Form.Item
                      name="scheduledAt"
                      label={t('Publish at')}
                      rules={[{ required: true, message: t('Choose an ISO publication time.') }]}
                    >
                      <Input type="datetime-local" />
                    </Form.Item>
                  )
                }
              </Form.Item>
              {detailData && (
                <Form.Item label={t('Product collections')}>
                  <div className="space-y-2">
                    <div>
                      {detailData.collections?.length
                        ? detailData.collections.map((c) => c.name).join(', ')
                        : t('This Product is not in any Collection.')}
                    </div>
                    {!isReadonly && (
                      <Button onClick={() => guardLeave(goToCollections, true)}>
                        {t('Manage Collection membership')}
                      </Button>
                    )}
                  </div>
                </Form.Item>
              )}
              <Form.Item
                name="categories"
                label={t('Tags')}
                rules={[
                  {
                    validator: async (_, items: CatalogFormValues['categories']) => {
                      if (items?.some((item) => item.name.length > 160))
                        throw Error(t('Tag names must be 160 characters or fewer.'))
                    },
                  },
                ]}
              >
                <ProductTagsField />
              </Form.Item>
            </>
          ),
        },
        { key: 'seo', title: t('Search engine listing'), renderFields: () => <ProductSeoFields /> },
      ],
    }),
    [
      saveError,
      modal,
      parsedMode,
      modeView,
      permissionDenied,
      detailLoading,
      detailError,
      saveLoading,
      optionSaving,
      presentationSaving,
      effectiveReadonly,
      form,
      t,
      isAddMode,
      isReadonly,
      back,
      guardLeave,
      loadDetail,
      detailData,
      presentationEditor,
      files,
      optionExpectedVersion,
      publishRefresh,
      message,
      translateNow,
      searchParams,
      navigate,
      productPresentation,
      optionPresentationReadonly,
      optionDefinitions,
      goToCollections,
    ]
  )

  if (
    detailData?.product.status === 'published' &&
    !permissionDenied &&
    !detailError &&
    !detailLoading
  ) {
    return (
      <PublishedProductRevisionEditor
        key={detailData.product.id}
        detail={detailData}
        canEdit={!isReadonly}
        onChanged={() => publishRefresh({ source: 'catalog-product-revision' })}
        onBack={back}
        onManageCollections={!isReadonly ? goToCollections : undefined}
        onReloadProduct={() => void loadDetail()}
      />
    )
  }
  return (
    <>
      <BasicCrudFormRecipe spec={spec} />
      {presentationEditor && detailData ? (
        <CrudFormDrawerRecipe
          key={presentationEditor}
          spec={{
            title: t(
              presentationEditor === 'options' ? 'Option presentation' : 'Product presentation'
            ),
            successTitle: t(
              presentationEditor === 'options'
                ? 'Option presentation saved'
                : 'Product presentation saved'
            ),
            parsedMode: {
              ok: true,
              mode: optionPresentationReadonly ? 'readonly' : 'modify',
              resourceKey: detailData.product.id,
            },
            permissionDenied,
            detailLoading: false,
            detailError: null,
            saveLoading: optionSaving || presentationSaving,
            actionBusy: saveLoading,
            nestedModalOpen: swatchConfirmOpen,
            isReadonly: optionPresentationReadonly,
            form: presentationForm,
            initialValues: {},
            onRetryDetail: () => undefined,
            hasUnsavedChanges: () =>
              presentationEditor === 'options'
                ? JSON.stringify(optionDefinitions) !== JSON.stringify(savedOptions)
                : JSON.stringify(normalizeProductPresentation(productPresentation)) !==
                  JSON.stringify(normalizeProductPresentation(savedPresentation)),
            onResetAll: () => {
              setOptionDefinitions(structuredClone(savedOptions))
              setProductPresentation(structuredClone(savedPresentation))
              setOptionErrors({})
              setPresentationRequestError(null)
              setPresentationError(null)
            },
            onClose: () => {
              setOptionDefinitions(structuredClone(savedOptions))
              setProductPresentation(structuredClone(savedPresentation))
              setOptionErrors({})
              setPresentationRequestError(null)
              setPresentationError(null)
              setPresentationEditor(null)
            },
            onSaved: async () => {
              publishRefresh({
                source:
                  presentationEditor === 'options'
                    ? 'catalog-option-presentation'
                    : 'catalog-product-presentation',
              })
            },
            onSubmit:
              presentationEditor === 'options' ? saveOptionDefinitions : saveProductPresentation,
            renderAfterForm: presentationRequestError ? (
              <Typography.Text type="danger">{presentationRequestError}</Typography.Text>
            ) : null,
            sections:
              presentationEditor === 'options'
                ? [
                    {
                      key: 'option-guidance',
                      title: null,
                      renderFields: () => (
                        <Typography.Paragraph type="secondary" className="!mb-0">
                          {t(
                            'Option names and values come from variants and cannot be changed here.'
                          )}
                        </Typography.Paragraph>
                      ),
                    },
                    ...optionDefinitions.map((definition, definitionIndex) => ({
                      key: definition.name,
                      title: definition.name,
                      renderFields: () => (
                        <>
                          <Form.Item
                            label={t('Presentation kind')}
                            htmlFor={`option-presentation-${definitionIndex}`}
                          >
                            <Select
                              id={`option-presentation-${definitionIndex}`}
                              aria-label={`${definition.name} ${t('Presentation kind')}`}
                              className="w-full"
                              disabled={presentationControlsDisabled}
                              value={definition.presentation}
                              options={[
                                { label: t('Text'), value: 'text' },
                                { label: t('Color'), value: 'color' },
                              ]}
                              onChange={(value) => changePresentation(definitionIndex, value)}
                            />
                          </Form.Item>
                          <ul>
                            {definition.values.map((value, valueIndex) => {
                              const error = optionErrors[`${definitionIndex}:${valueIndex}`]
                              const errorId = `option-swatch-error-${definitionIndex}-${valueIndex}`
                              const fieldId = `option-swatch-${definitionIndex}-${valueIndex}`
                              return (
                                <li key={value.label}>
                                  {definition.presentation === 'color' ? (
                                    <Form.Item
                                      label={value.label}
                                      htmlFor={fieldId}
                                      validateStatus={error ? 'error' : undefined}
                                      help={
                                        error ? (
                                          <span id={errorId}>
                                            {error.kind === 'invalid-swatch'
                                              ? t('Use an opaque color in #rrggbb format.')
                                              : error.message}
                                          </span>
                                        ) : undefined
                                      }
                                    >
                                      <div className="flex flex-wrap items-start gap-2">
                                        <ColorPicker
                                          aria-label={`${definition.name} ${value.label} ${t('Color picker')}`}
                                          disabled={presentationControlsDisabled}
                                          disabledAlpha
                                          value={value.swatch || '#000000'}
                                          onChangeComplete={(color) =>
                                            changeSwatch(
                                              definitionIndex,
                                              valueIndex,
                                              color.toHexString()
                                            )
                                          }
                                        />
                                        <Input
                                          id={fieldId}
                                          className="max-w-40"
                                          aria-label={`${definition.name} ${value.label} ${t('Swatch')}`}
                                          disabled={presentationControlsDisabled}
                                          aria-describedby={error ? errorId : undefined}
                                          aria-invalid={Boolean(error)}
                                          status={error ? 'error' : undefined}
                                          value={value.swatch ?? ''}
                                          onBlur={(event) =>
                                            changeSwatch(
                                              definitionIndex,
                                              valueIndex,
                                              event.target.value
                                            )
                                          }
                                          onChange={(event) =>
                                            changeSwatch(
                                              definitionIndex,
                                              valueIndex,
                                              event.target.value
                                            )
                                          }
                                        />
                                      </div>
                                    </Form.Item>
                                  ) : (
                                    <Typography.Paragraph>{value.label}</Typography.Paragraph>
                                  )}
                                </li>
                              )
                            })}
                          </ul>
                          {definitionIndex < optionDefinitions.length - 1 ? (
                            <Divider className="!my-0" />
                          ) : null}
                        </>
                      ),
                    })),
                  ]
                : [
                    {
                      key: 'display',
                      title: t('Display settings'),
                      renderFields: () => (
                        <>
                          <Typography.Paragraph type="secondary">
                            {t(
                              'These released fields supply the existing Product page; related products continue to follow collection order.'
                            )}
                          </Typography.Paragraph>
                          <Form.Item label={t('Brand')} htmlFor="presentation-brand">
                            <Input
                              id="presentation-brand"
                              disabled={presentationControlsDisabled}
                              value={productPresentation.brand ?? ''}
                              onChange={(event) =>
                                setProductPresentation((current) => ({
                                  ...current,
                                  brand: event.target.value,
                                }))
                              }
                            />
                          </Form.Item>
                          <Form.Item label={t('Default variant')} htmlFor="presentation-variant">
                            <Select
                              id="presentation-variant"
                              allowClear
                              className="w-full"
                              disabled={presentationControlsDisabled}
                              options={detailData.variants.map((variant) => ({
                                label: `${variant.sku} — ${variant.title}`,
                                value: variant.id,
                              }))}
                              value={productPresentation.defaultVariantId}
                              onChange={(value) =>
                                setProductPresentation((current) => ({
                                  ...current,
                                  defaultVariantId: value,
                                }))
                              }
                            />
                          </Form.Item>
                          <Form.Item label={t('Detail media')} htmlFor="presentation-media">
                            <Select
                              id="presentation-media"
                              allowClear
                              className="w-full"
                              disabled={presentationControlsDisabled}
                              options={detailData.media.map((media) => ({
                                label: `${media.alt_text} — ${media.r2_key}`,
                                value: media.id,
                              }))}
                              value={productPresentation.detailMediaId}
                              onChange={(value) =>
                                setProductPresentation((current) => ({
                                  ...current,
                                  detailMediaId: value,
                                }))
                              }
                            />
                          </Form.Item>
                        </>
                      ),
                    },
                    {
                      key: 'detail',
                      title: t('Detail content'),
                      renderFields: () => (
                        <>
                          {(
                            [
                              { field: 'eyebrow', label: t('Detail eyebrow'), rows: 2 },
                              { field: 'heading', label: t('Detail heading'), rows: 2 },
                              { field: 'body', label: t('Detail body'), rows: 4 },
                            ] as const
                          ).map(({ field, label, rows }) => (
                            <Form.Item key={field} label={label} htmlFor={`presentation-${field}`}>
                              <Input.TextArea
                                id={`presentation-${field}`}
                                disabled={presentationControlsDisabled}
                                rows={rows}
                                value={productPresentation.detail?.[field] ?? ''}
                                onChange={(event) =>
                                  setProductPresentation((current) => ({
                                    ...current,
                                    detail: {
                                      bullets: current.detail?.bullets ?? [],
                                      ...current.detail,
                                      [field]: event.target.value,
                                    },
                                  }))
                                }
                              />
                            </Form.Item>
                          ))}
                          <Form.Item label={t('Detail bullets')} htmlFor="presentation-bullets">
                            <Input.TextArea
                              id="presentation-bullets"
                              disabled={presentationControlsDisabled}
                              rows={5}
                              value={(productPresentation.detail?.bullets ?? []).join('\n')}
                              onChange={(event) =>
                                setProductPresentation((current) => ({
                                  ...current,
                                  detail: {
                                    ...current.detail,
                                    bullets: event.target.value.split('\n'),
                                  },
                                }))
                              }
                            />
                          </Form.Item>
                        </>
                      ),
                    },
                    {
                      key: 'specifications',
                      title: t('Specifications'),
                      renderFields: () => (
                        <div ref={specificationFields}>
                          {productPresentation.specifications.map((specification, index) => {
                            const labelInvalid = Boolean(
                              presentationError &&
                              (!specification.label.trim() ||
                                productPresentation.specifications.some(
                                  (other, otherIndex) =>
                                    otherIndex !== index &&
                                    other.label.trim().toLocaleLowerCase() ===
                                      specification.label.trim().toLocaleLowerCase()
                                ))
                            )
                            const valueInvalid = Boolean(
                              presentationError && !specification.value.trim()
                            )
                            return (
                              <div key={index} className="mb-6">
                                <Form.Item
                                  label={t('Specification label')}
                                  htmlFor={`specification-label-${index}`}
                                  required
                                  validateStatus={labelInvalid ? 'error' : undefined}
                                  help={
                                    labelInvalid ? (
                                      <span id={`specification-label-error-${index}`}>
                                        {t('Use a unique, non-empty specification label.')}
                                      </span>
                                    ) : undefined
                                  }
                                >
                                  <Input
                                    id={`specification-label-${index}`}
                                    aria-label={`${t('Specification label')} ${index + 1}`}
                                    aria-invalid={labelInvalid}
                                    aria-describedby={
                                      labelInvalid
                                        ? `specification-label-error-${index}`
                                        : undefined
                                    }
                                    disabled={presentationControlsDisabled}
                                    placeholder={t('Label')}
                                    value={specification.label}
                                    onChange={(event) =>
                                      setProductPresentation((current) => ({
                                        ...current,
                                        specifications: current.specifications.map(
                                          (item, itemIndex) =>
                                            itemIndex === index
                                              ? { ...item, label: event.target.value }
                                              : item
                                        ),
                                      }))
                                    }
                                  />
                                </Form.Item>
                                <Form.Item
                                  label={t('Specification value')}
                                  htmlFor={`specification-value-${index}`}
                                  required
                                  validateStatus={valueInvalid ? 'error' : undefined}
                                  help={
                                    valueInvalid ? (
                                      <span id={`specification-value-error-${index}`}>
                                        {t('Enter a specification value.')}
                                      </span>
                                    ) : undefined
                                  }
                                >
                                  <Input
                                    id={`specification-value-${index}`}
                                    aria-label={`${t('Specification value')} ${index + 1}`}
                                    aria-invalid={valueInvalid}
                                    aria-describedby={
                                      valueInvalid
                                        ? `specification-value-error-${index}`
                                        : undefined
                                    }
                                    disabled={presentationControlsDisabled}
                                    placeholder={t('Value')}
                                    value={specification.value}
                                    onChange={(event) =>
                                      setProductPresentation((current) => ({
                                        ...current,
                                        specifications: current.specifications.map(
                                          (item, itemIndex) =>
                                            itemIndex === index
                                              ? { ...item, value: event.target.value }
                                              : item
                                        ),
                                      }))
                                    }
                                  />
                                </Form.Item>
                                <SortActionGroup
                                  index={index}
                                  count={productPresentation.specifications.length}
                                  disabled={presentationControlsDisabled}
                                  moveUpLabel={`${t('Move specification up')} ${index + 1}`}
                                  moveDownLabel={`${t('Move specification down')} ${index + 1}`}
                                  removeLabel={`${t('Remove specification')} ${index + 1}`}
                                  onMoveUp={() => moveSpecification(index, -1)}
                                  onMoveDown={() => moveSpecification(index, 1)}
                                  onRemove={() =>
                                    setProductPresentation((current) => ({
                                      ...current,
                                      specifications: current.specifications.filter(
                                        (_, itemIndex) => itemIndex !== index
                                      ),
                                    }))
                                  }
                                />
                              </div>
                            )
                          })}
                          <Button
                            disabled={presentationControlsDisabled}
                            onClick={() =>
                              setProductPresentation((current) => ({
                                ...current,
                                specifications: [
                                  ...current.specifications,
                                  { label: '', value: '' },
                                ],
                              }))
                            }
                          >
                            {t('Add specification')}
                          </Button>
                        </div>
                      ),
                    },
                  ],
          }}
        />
      ) : null}
    </>
  )
}

export const CatalogFormPage = () => {
  const [params] = useSearchParams()
  const { role, permissions } = useAuth()
  return <ProductForm key={JSON.stringify([params.toString(), role, permissions])} />
}
