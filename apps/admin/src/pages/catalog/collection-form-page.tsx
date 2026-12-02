import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, App, Button, Checkbox, Form, Input, Modal, Select, Space, Typography } from 'antd'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import {
  createCatalogCollection,
  fetchCatalogCollection,
  fetchCatalogProducts,
  updateCatalogCollection,
  type CatalogCollection,
} from '../../services/catalog/api'
import { useCurrentTranslate, useI18n } from '../../shared/contexts/i18n-context'
import { ContentMediaSelect } from '../../shared/content/content-media-select'
import { suggestEnglishSlug } from '../../shared/content/suggest-english-slug'
import { localizeApiError } from '../../shared/i18n/api-error'
import {
  collectionFormPath,
  collectionRefreshChannel,
  productReturnPath,
} from './collection-navigation'
import { SortActionGroup } from '../../shared/components/sort-action-group'
import { CollectionVersionDetails } from './collection-details-drawer'
import { BasicCrudFormRecipe, type BasicCrudFormSpec } from '../../shared/template-kit/form'
import {
  goBackOrCloseWindow,
  useFormModeAccess,
  useListRefreshChannel,
} from '../../shared/template-kit/hooks'
import {
  CollectionBlockedDependencies,
  type CollectionBacklink,
} from './collection-blocked-dependencies'

void React

type Values = {
  coverAssetId?: string
  description: string
  name: string
  redirectFromOldSlug?: boolean
  seoDescription: string
  seoTitle: string
  slug: string
  status: CatalogCollection['status']
}

const defaults: Partial<Values> = {
  coverAssetId: undefined,
  description: '',
  redirectFromOldSlug: false,
  name: '',
  slug: '',
  seoDescription: '',
  seoTitle: '',
  status: 'draft',
}

const toValues = (collection: CatalogCollection): Values => ({
  coverAssetId: collection.coverAssetId ?? undefined,
  description: collection.description,
  name: collection.name,
  redirectFromOldSlug: collection.redirectFromOldSlug,
  seoDescription: collection.seo.description,
  seoTitle: collection.seo.title,
  slug: collection.slug,
  status: collection.status,
})

const withHandoff = (members: string[], productId: string | null) =>
  productId && !members.includes(productId) ? [...members, productId] : members

// Changing records must discard form state and retire requests for the previous record.
export const CollectionFormPage = () => {
  const [params] = useSearchParams()
  return (
    <CollectionForm
      key={`${params.get('mode')}:${params.get('resourceKey') ?? params.get('id')}`}
    />
  )
}

const CollectionForm = () => {
  const { modal } = App.useApp()
  const { t } = useI18n()
  const translateNow = useCurrentTranslate()
  const [form] = Form.useForm<Values>()
  const [reasonForm] = Form.useForm<{ reason: string }>()
  const [pending, setPending] = useState<Values | null>(null)
  const [searchParams] = useSearchParams()
  const { publishRefresh } = useListRefreshChannel(collectionRefreshChannel)
  const alive = useRef(true)
  const [detailRetry, setDetailRetry] = useState(0)
  const searchGeneration = useRef(0)
  const saveLock = useRef(false)
  const feedback = useRef<HTMLDivElement>(null)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const navigate = useNavigate()
  const { role, permissions } = useAuth()
  const canPublish = hasPermission(role, 'catalog.publish', permissions)
  const { parsedMode, modeView, isReadonly, permissionDenied } = useFormModeAccess({
    searchParams,
    role,
    grantedPermissions: permissions,
    permissions: { read: 'catalog.read', write: 'catalog.write' },
  })
  const id = parsedMode.ok ? parsedMode.resourceKey : undefined
  const returnTo = productReturnPath(searchParams)
  const handoffProductId = isReadonly ? null : searchParams.get('handoffProductId')
  const [detail, setDetail] = useState<CatalogCollection | null>(null)
  const targetStatus = Form.useWatch('status', form) ?? 'draft'
  const requiresReason = (detail !== null && detail.status !== 'draft') || targetStatus !== 'draft'
  const [detailLoading, setDetailLoading] = useState(Boolean(modeView?.canFetch))
  const [detailError, setDetailError] = useState<ApiError | null>(null)
  const [saveLoading, setSaveLoading] = useState(false)
  const [saveError, setSaveError] = useState<ApiError | null>(null)
  const conflict = saveError?.code === 'stale_collection_version'
  const editingLocked = isReadonly || saveLoading || conflict
  const [backlinks, setBacklinks] = useState<CollectionBacklink[]>([])
  const [products, setProducts] = useState<Array<{ id: string; name: string; slug: string }>>([])
  const [productQuery, setProductQuery] = useState('')
  const [productIds, setProductIds] = useState<string[]>(handoffProductId ? [handoffProductId] : [])

  const initialMembers = useRef<string[]>(withHandoff([], handoffProductId))
  const [productError, setProductError] = useState<ApiError | null>(null)
  const [retry, setRetry] = useState(0)
  const [handoffProduct, setHandoffProduct] = useState<{ id: string; name: string } | null>(null)
  const [handoffError, setHandoffError] = useState<ApiError | null>(null)

  useEffect(() => {
    if (permissionDenied || !modeView?.canFetch || !id) return
    let active = true
    const timer = window.setTimeout(() => {
      setDetailLoading(true)
      setDetailError(null)
      void fetchCatalogCollection(id)
        .then((next) => {
          if (!active) return
          setDetail(next)
          setSaveError(null)
          setBacklinks([])
          setProducts((current) => {
            const byId = new Map(current.map((product) => [product.id, product]))
            next.products.forEach((product) => byId.set(product.id, product))
            return [...byId.values()]
          })
          initialMembers.current = withHandoff(next.productIds, handoffProductId)
          setProductIds(initialMembers.current)
          form.setFieldsValue(toValues(next))
        })
        .catch((cause) => {
          if (active) setDetailError(normalizeApiError(cause))
        })
        .finally(() => {
          if (active) setDetailLoading(false)
        })
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [form, handoffProductId, id, modeView?.canFetch, permissionDenied, detailRetry])

  const needsHandoffName = Boolean(
    handoffProductId && (!id || detail) && !detail?.productIds.includes(handoffProductId)
  )
  useEffect(() => {
    if (!needsHandoffName || !handoffProductId || permissionDenied) return
    let active = true
    void fetchCatalogProducts({ id: handoffProductId, pageSize: 1 })
      .then(({ data }) => {
        const product = data.find((item) => item.id === handoffProductId)
        if (!product) throw new Error('Product not found')
        if (active) {
          setHandoffProduct(product)
          setHandoffError(null)
        }
      })
      .catch((cause) => {
        if (active) setHandoffError(normalizeApiError(cause))
      })
    return () => {
      active = false
    }
  }, [handoffProductId, needsHandoffName, permissionDenied, retry])

  useEffect(() => {
    if (!parsedMode.ok || isReadonly || permissionDenied) return
    let active = true
    const generation = ++searchGeneration.current
    const timer = window.setTimeout(() => {
      void fetchCatalogProducts({
        page: 1,
        pageSize: 100,
        query: productQuery.trim() || undefined,
      })
        .then(({ data }) => {
          if (!active || generation !== searchGeneration.current) return
          setProductError(null)
          setProducts((current) => {
            const selected = new Set(productIds)
            const byId = new Map(
              current
                .filter(({ id: productId }) => selected.has(productId))
                .map((product) => [product.id, product])
            )
            data.forEach((product) => byId.set(product.id, product))
            return [...byId.values()]
          })
        })
        .catch((cause) => {
          if (active && generation === searchGeneration.current)
            setProductError(normalizeApiError(cause))
        })
    }, 200)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [isReadonly, parsedMode.ok, permissionDenied, productIds, productQuery, retry])

  const productById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products]
  )
  const moveProduct = (index: number, offset: -1 | 1) => {
    setProductIds((current) => {
      const target = index + offset
      if (target < 0 || target >= current.length) return current
      const next = [...current]
      ;[next[index], next[target]] = [next[target]!, next[index]!]
      return next
    })
  }
  const onBackToList = () => {
    if (returnTo) {
      navigate(returnTo)
      return
    }
    if (searchParams.get('from') === 'setup-guide') {
      void navigate('/catalog/collections?from=setup-guide')
      return
    }
    goBackOrCloseWindow('/catalog/collections')
  }
  const leave = () => {
    if (saveLock.current) return
    const baseline = detail ? toValues(detail) : defaults
    const current = form.getFieldsValue(true)
    const dirty =
      (form.isFieldsTouched() &&
        Object.keys(baseline).some(
          (key) => (baseline[key as keyof Values] ?? '') !== (current[key as keyof Values] ?? '')
        )) ||
      JSON.stringify(initialMembers.current) !== JSON.stringify(productIds)
    if (isReadonly || permissionDenied || detailLoading || detailError || !dirty)
      return onBackToList()
    modal.confirm({
      title: t('Unsaved changes'),
      content: t('Unsaved changes will be discarded.'),
      okText: t('Discard and leave'),
      cancelText: t('Continue editing'),
      onOk: onBackToList,
    })
  }

  const saveCollection = async (values: Values, reason: string) => {
    if (
      isReadonly ||
      permissionDenied ||
      !alive.current ||
      saveLock.current ||
      (id && detail?.id !== id)
    )
      return
    if (values.status !== 'draft' && !canPublish) return
    saveLock.current = true
    setSaveLoading(true)
    setSaveError(null)
    setBacklinks([])
    const payload = {
      coverAssetId: values.coverAssetId?.trim() || null,
      description: values.description,
      ...(detail ? { expectedVersion: detail.version } : {}),
      name: values.name,
      productIds,
      reason,
      redirectFromOldSlug: values.redirectFromOldSlug ?? false,
      seoDescription: values.seoDescription,
      seoTitle: values.seoTitle,
      slug: values.slug,
      status: values.status,
    }
    try {
      const saved = detail
        ? await updateCatalogCollection(detail.id, payload)
        : await createCatalogCollection(payload)
      if (!alive.current) return
      initialMembers.current = saved.productIds
      setDetail(saved)
      setProductIds(saved.productIds)
      form.setFieldsValue(toValues(saved))
      setPending(null)
      if (pending) reasonForm.resetFields()
      publishRefresh()
      modal.success({
        title: translateNow(
          saved.status === 'published'
            ? 'Collection published for future storefront versions.'
            : detail
              ? 'Collection saved'
              : 'Collection created'
        ),
        okText: translateNow('Confirm'),
        closable: true,
        onOk: onBackToList,
      })
      if (!detail || handoffProductId) {
        // The originating product is an initial selection. A saved edit must survive a reload.
        const source = new URLSearchParams(searchParams)
        source.delete('handoffProductId')
        if (!returnTo) source.delete('returnTo')
        void navigate(collectionFormPath('modify', source, saved.id), { replace: true })
      }
    } catch (error) {
      const normalized = normalizeApiError(error)
      if (!alive.current) return
      setPending(null)
      setSaveError(normalized)
      const details = normalized.details as { backlinks?: CollectionBacklink[] } | undefined
      setBacklinks(details?.backlinks ?? [])
    } finally {
      saveLock.current = false
      if (alive.current) setSaveLoading(false)
    }
  }
  const spec: BasicCrudFormSpec<Values> = {
    parsedMode,
    modeView,
    permissionDenied,
    detailLoading,
    detailError,
    saveLoading,
    isReadonly: isReadonly || conflict,
    form,
    initialValues: defaults,
    title: isReadonly
      ? (detail?.name ?? t('Product collections'))
      : t(id ? 'Edit collection' : 'New collection'),
    contentWidthPreset: 'wide',
    stateCopy: {
      submitSuccessMessage: t('Collection saved'),
    },
    onBackToList: leave,
    onRetryDetail: () => setDetailRetry((n) => n + 1),
    onResetAll: () => {
      searchGeneration.current += 1
      form.resetFields()
      form.setFieldsValue(detail ? toValues(detail) : defaults)
      setProductQuery('')
      setRetry((n) => n + 1)
      setProducts(detail?.products ?? [])
      setProductIds(initialMembers.current)
      setSaveError((error) => (error?.code === 'stale_collection_version' ? error : null))
      setBacklinks([])
    },
    onSubmit: async (values) => {
      if (conflict) return
      if (requiresReason) setPending(values)
      else await saveCollection(values, '')
    },
    sections: [
      {
        key: 'identity',
        title: t('Basic information'),
        renderFields: () => (
          <>
            <Form.Item
              label={t('Name')}
              name="name"
              rules={[{ required: true, whitespace: true, max: 300 }]}
            >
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
            <Form.Item label={t('Description')} name="description" rules={[{ max: 50000 }]}>
              <Input.TextArea rows={5} />
            </Form.Item>
            <Form.Item label={t('Cover media')} name="coverAssetId">
              <ContentMediaSelect allowClear disabled={editingLocked} source="collection" />
            </Form.Item>
            <Form.Item
              label={t('Status')}
              name="status"
              rules={[
                { required: true },
                {
                  validator: (_, status) =>
                    canPublish || status === 'draft' || isReadonly
                      ? Promise.resolve()
                      : Promise.reject(
                          new Error(t('Publishing permission is required to save this status.'))
                        ),
                },
              ]}
              extra={
                targetStatus === 'published'
                  ? t(
                      'This collection becomes available to future storefront versions. The current storefront is unchanged.'
                    )
                  : undefined
              }
            >
              <Select
                options={[
                  { label: t('Draft'), value: 'draft' },
                  { disabled: !canPublish, label: t('Published'), value: 'published' },
                  { disabled: !canPublish, label: t('Archived'), value: 'archived' },
                ]}
              />
            </Form.Item>
            {detail && (
              <Form.Item name="redirectFromOldSlug" valuePropName="checked">
                <Checkbox>{t('Create a redirect when the slug changes')}</Checkbox>
              </Form.Item>
            )}
          </>
        ),
      },
      {
        key: 'membership',
        title: t('Products'),
        contentWidthPreset: 'wide',
        renderFields: () => (
          <Space orientation="vertical" className="w-full" size="middle">
            {productIds.length ? (
              productIds.map((productId, index) => {
                const product = productById.get(productId)
                const label =
                  product?.name ??
                  (handoffProduct?.id === productId
                    ? handoffProduct.name
                    : t('Product name unavailable'))
                return (
                  <div
                    key={productId}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[var(--ant-color-split)] py-2"
                  >
                    <span className="min-w-0 flex-1 basis-40 break-words">{label}</span>
                    {!isReadonly && (
                      <SortActionGroup
                        index={index}
                        count={productIds.length}
                        disabled={editingLocked}
                        moveUpLabel={t('Move {name} up', { name: label })}
                        moveDownLabel={t('Move {name} down', { name: label })}
                        removeLabel={t('Remove {name}', { name: label })}
                        onMoveUp={() => moveProduct(index, -1)}
                        onMoveDown={() => moveProduct(index, 1)}
                        onRemove={() =>
                          setProductIds((current) => current.filter((id) => id !== productId))
                        }
                      />
                    )}
                  </div>
                )
              })
            ) : (
              <Typography.Text type="secondary">
                {t('No products in this collection.')}
              </Typography.Text>
            )}
            {!isReadonly && (
              <Select
                aria-label={t('Add Product')}
                className="w-full"
                disabled={editingLocked}
                placeholder={t('Add Product')}
                showSearch
                filterOption={false}
                searchValue={productQuery}
                onSearch={setProductQuery}
                value={undefined}
                options={products
                  .filter(({ id: productId }) => !productIds.includes(productId))
                  .map((product) => ({
                    label: `${product.name} — ${product.slug}`,
                    value: product.id,
                  }))}
                onChange={(productId: string) => {
                  setProductIds((current) => withHandoff(current, productId))
                  setProductQuery('')
                }}
              />
            )}
            {productError ||
            (handoffError && handoffProductId && productIds.includes(handoffProductId)) ? (
              <Alert
                showIcon
                type="error"
                title={t('Product names could not be loaded')}
                action={<Button onClick={() => setRetry((n) => n + 1)}>{t('Retry')}</Button>}
              />
            ) : null}
          </Space>
        ),
      },
      {
        key: 'seo',
        title: t('Search engine listing'),
        renderFields: () => (
          <>
            <Form.Item
              label={t('SEO title')}
              name="seoTitle"
              rules={[{ max: 300 }]}
              extra={t('Leave blank to use the name.')}
            >
              <Input maxLength={300} />
            </Form.Item>
            <Form.Item label={t('SEO description')} name="seoDescription" rules={[{ max: 500 }]}>
              <Input.TextArea rows={3} />
            </Form.Item>
          </>
        ),
      },
    ],
    renderAfterForm: (
      <Space orientation="vertical" className="w-full">
        {detail && <CollectionVersionDetails collection={detail} />}
        {saveError && (
          <div ref={feedback}>
            {backlinks.length ? (
              <CollectionBlockedDependencies backlinks={backlinks} />
            ) : (
              <Alert
                type="error"
                showIcon
                title={localizeApiError(saveError, t)}
                action={
                  conflict ? (
                    <Button
                      disabled={false}
                      onClick={() => {
                        modal.confirm({
                          title: t('Reload the saved collection?'),
                          content: t('Unsaved changes will be discarded.'),
                          okText: t('Reload'),
                          cancelText: t('Continue editing'),
                          onOk: () => setDetailRetry((n) => n + 1),
                        })
                      }}
                    >
                      {t('Reload')}
                    </Button>
                  ) : undefined
                }
              />
            )}
          </div>
        )}
      </Space>
    ),
  }
  return (
    <>
      <BasicCrudFormRecipe spec={spec} />
      <Modal
        open={pending !== null}
        afterClose={() => feedback.current?.scrollIntoView?.({ block: 'nearest' })}
        title={t('Confirm collection changes')}
        cancelText={t('Continue editing')}
        okText={t('Save changes')}
        confirmLoading={saveLoading}
        closable={!saveLoading}
        mask={{ closable: !saveLoading }}
        keyboard={!saveLoading}
        onCancel={() => {
          if (!saveLock.current) {
            reasonForm.resetFields()
            setPending(null)
          }
        }}
        onOk={() => reasonForm.submit()}
      >
        <Form
          form={reasonForm}
          layout="vertical"
          onFinish={({ reason }: { reason: string }) =>
            pending && void saveCollection(pending, reason.trim())
          }
        >
          <Form.Item
            name="reason"
            label={t('Change reason')}
            rules={[{ required: true, min: 3, max: 500, transform: (value) => value?.trim() }]}
          >
            <Input.TextArea rows={3} maxLength={500} disabled={saveLoading} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}
