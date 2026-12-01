import {
  Alert,
  Button,
  Form,
  Image,
  Input,
  InputNumber,
  Select,
  Upload,
  type FormInstance,
} from 'antd'
import React, { useEffect, useRef, useState } from 'react'
import {
  fetchCatalogTags,
  type ProductDetail,
  type ProductDraftPayload,
} from '../../services/catalog/api'
import { FilePicker } from '../../shared/components/file-picker'
import { suggestEnglishSlug } from '../../shared/content/suggest-english-slug'
import { useI18n } from '../../shared/contexts/i18n-context'

void React

type ProductTag = { name: string; slug: string }

export type CatalogFormValues = {
  name: string
  slug: string
  description: string
  seoTitle: string
  seoDescription: string
  publicationStatus: 'draft' | 'scheduled'
  scheduledAt?: string
  categories: ProductTag[]
  media: Array<ProductDraftPayload['media'][number] & { existingId?: string }>
  variants: ProductDraftPayload['variants']
  initialColor?: string
}

export const draftDefaults: Partial<CatalogFormValues> = {
  publicationStatus: 'draft',
  categories: [],
  media: [{ height: 1200, width: 1200, r2Key: '', altText: '' }],
  variants: [
    {
      sku: '',
      title: '',
      optionValues: {},
      weightGrams: 0,
      dimensionsMm: { length: 0, width: 0, height: 0 },
      prices: [{ amount: 0, currency: 'USD', priceListCode: 'GLOBAL-USD' }],
    },
  ],
}

function localSchedule(value?: string | null) {
  if (!value) return undefined
  const scheduled = new Date(value)
  return new Date(scheduled.getTime() - scheduled.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16)
}

export function productDraftValues(detail: ProductDetail): CatalogFormValues {
  return {
    name: detail.product.name,
    slug: detail.product.slug,
    description: detail.product.description,
    seoTitle: detail.product.seo_title,
    seoDescription: detail.product.seo_description,
    publicationStatus: detail.product.status === 'scheduled' ? 'scheduled' : 'draft',
    scheduledAt: localSchedule(detail.product.scheduled_at),
    categories: (detail.categories ?? []).map(({ slug, name }) => ({ slug, name })),
    media: detail.media.map(({ id, r2_key, alt_text, width, height }) => ({
      existingId: id,
      r2Key: r2_key,
      altText: alt_text,
      width,
      height,
    })),
    variants: detail.variants.map((variant) => ({
      sku: variant.sku,
      title: variant.title,
      optionValues: JSON.parse(variant.option_values_json) as Record<string, string>,
      weightGrams: variant.weight_grams,
      dimensionsMm: {
        length: variant.length_mm ?? 0,
        width: variant.width_mm ?? 0,
        height: variant.height_mm ?? 0,
      },
      prices: detail.prices
        .filter((price) => price.variant_id === variant.id)
        .map((price) => ({
          amount: price.amount,
          compareAtAmount: price.compare_at_amount ?? undefined,
          currency: price.currency,
          priceListCode: price.price_list_code,
        })),
    })),
  }
}

export function productDraftPayload(
  values: CatalogFormValues,
  detail: ProductDetail | null
): ProductDraftPayload {
  const initialColor = !detail && values.initialColor?.trim()
  return {
    name: values.name,
    slug: values.slug,
    description: values.description,
    categories: values.categories ?? [],
    collections: (detail?.collections ?? []).map(({ name, slug }) => ({ name, slug })),
    media: values.media.map(({ existingId, r2Key, altText, height, width }) => ({
      ...(existingId && detail?.media.some((media) => media.id === existingId)
        ? { id: existingId }
        : {}),
      r2Key,
      altText,
      height,
      width,
    })),
    variants: values.variants.map((variant) => ({
      ...variant,
      optionValues: initialColor ? { color: initialColor } : (variant.optionValues ?? {}),
      prices: variant.prices.map((price) => ({
        ...price,
        compareAtAmount: price.compareAtAmount ?? undefined,
        currency: price.currency.toUpperCase(),
      })),
    })),
    ...(!detail
      ? {
          optionDefinitions: initialColor
            ? [{ name: 'color', presentation: 'text' as const, values: [{ label: initialColor }] }]
            : [],
        }
      : {}),
    publicationStatus: values.publicationStatus,
    scheduledAt:
      values.publicationStatus === 'scheduled' && values.scheduledAt
        ? detail?.product.scheduled_at &&
          values.scheduledAt === localSchedule(detail.product.scheduled_at)
          ? detail.product.scheduled_at
          : new Date(values.scheduledAt).toISOString()
        : null,
    seoTitle: values.seoTitle,
    seoDescription: values.seoDescription,
  }
}

export function ProductTagsField({
  value = [],
  onChange,
  id,
}: {
  value?: ProductTag[]
  onChange?: (value: ProductTag[]) => void
  id?: string
}) {
  const { t } = useI18n()
  const [tags, setTags] = useState<ProductTag[] | null>(null)
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)
  const loadingRef = useRef(false)
  const load = async () => {
    if (tags || loadingRef.current) return
    loadingRef.current = true
    setLoading(true)
    setError(false)
    try {
      setTags(await fetchCatalogTags())
    } catch {
      setError(true)
    } finally {
      loadingRef.current = false
      setLoading(false)
    }
  }
  const options = [...new Map([...value, ...(tags ?? [])].map((tag) => [tag.slug, tag])).values()]
  return (
    <>
      <Select
        id={id}
        mode={tags ? 'tags' : 'multiple'}
        showSearch
        loading={loading}
        value={value.map((tag) => tag.slug)}
        optionFilterProp="label"
        options={options.map((tag) => ({ value: tag.slug, label: tag.name }))}
        onOpenChange={(open) => {
          if (open) void load()
        }}
        onChange={(values: string[]) => {
          const selected = values
            .map((entry) => {
              const name = entry.trim().normalize('NFC')
              if (!name) return null
              const existing = options.find(
                (tag) => tag.slug === entry || tag.name.normalize('NFC') === name
              )
              if (existing) return existing
              const suggested = suggestEnglishSlug(name)
              const slug =
                suggested && !options.some((tag) => tag.slug === suggested)
                  ? suggested
                  : 'tag-u-' +
                    Array.from(name, (char) => char.codePointAt(0)!.toString(36)).join('-')
              return { name, slug }
            })
            .filter((tag): tag is ProductTag => tag !== null)
          onChange?.([...new Map(selected.map((tag) => [tag.slug, tag])).values()])
        }}
      />
      {error && (
        <Alert
          type="error"
          showIcon
          title={t('Product tags could not be loaded.')}
          action={<Button onClick={() => void load()}>{t('Retry')}</Button>}
        />
      )}
    </>
  )
}

export function DraftVariantFields({
  detail,
  isNew,
}: {
  detail: ProductDetail | null
  isNew: boolean
}) {
  const { t } = useI18n()
  return (
    <>
      <Form.List name="variants">
        {(fields) =>
          fields.map(({ key, name }) => (
            <section
              key={key}
              className="mb-6 space-y-4 border-0 border-b border-solid border-[var(--ant-color-border-secondary)] pb-4 last:border-0 last:pb-0"
            >
              {fields.length > 1 && (
                <h3 className="text-base font-medium">{detail?.variants[name]?.title}</h3>
              )}
              <Form.Item name={[name, 'sku']} label="SKU" rules={[{ required: true, max: 100 }]}>
                <Input />
              </Form.Item>
              <Form.Item
                name={[name, 'title']}
                label={t('Variant title')}
                rules={[{ required: true, max: 160 }]}
              >
                <Input />
              </Form.Item>
              {detail?.variants[name] && (
                <div>
                  {Object.entries(
                    JSON.parse(detail.variants[name]!.option_values_json) as Record<string, string>
                  ).map(([option, val]) => (
                    <span key={option} className="me-4">
                      {option} · {val}
                    </span>
                  ))}
                </div>
              )}
              <Form.Item
                name={[name, 'weightGrams']}
                label={t('Weight (grams)')}
                rules={[{ required: true }]}
              >
                <InputNumber min={0} precision={0} className="w-full" />
              </Form.Item>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-x-4">
                {(
                  [
                    ['length', 'Length (mm)'],
                    ['width', 'Width (mm)'],
                    ['height', 'Height (mm)'],
                  ] as const
                ).map(([field, label]) => (
                  <Form.Item
                    key={field}
                    name={[name, 'dimensionsMm', field]}
                    label={t(label)}
                    rules={[{ required: true }]}
                  >
                    <InputNumber min={0} precision={0} className="w-full" />
                  </Form.Item>
                ))}
              </div>
              <Form.List name={[name, 'prices']}>
                {(prices) =>
                  prices.map(({ key: priceKey, name: price }) => (
                    <div
                      key={priceKey}
                      className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-x-4"
                    >
                      <Form.Item
                        name={[price, 'amount']}
                        label={t('Price (minor currency units)')}
                        rules={[{ required: true }]}
                      >
                        <InputNumber min={0} precision={0} className="w-full" />
                      </Form.Item>
                      <Form.Item
                        name={[price, 'compareAtAmount']}
                        label={t('Compare-at price (minor currency units)')}
                        dependencies={[['variants', name, 'prices', price, 'amount']]}
                        rules={[
                          ({ getFieldValue }) => ({
                            validator: async (_, value?: number) => {
                              if (
                                value != null &&
                                value <=
                                  Number(
                                    getFieldValue(['variants', name, 'prices', price, 'amount'])
                                  )
                              )
                                throw Error(
                                  t('Compare-at price must be greater than the current price.')
                                )
                            },
                          }),
                        ]}
                      >
                        <InputNumber min={0} precision={0} className="w-full" />
                      </Form.Item>
                      <Form.Item
                        name={[price, 'currency']}
                        label={t('Currency')}
                        rules={[{ required: true, len: 3 }]}
                      >
                        <Input maxLength={3} />
                      </Form.Item>
                      <Form.Item
                        name={[price, 'priceListCode']}
                        label={t('Price list code')}
                        rules={[{ required: true, min: 2, max: 64 }]}
                      >
                        <Input />
                      </Form.Item>
                    </div>
                  ))
                }
              </Form.List>
            </section>
          ))
        }
      </Form.List>
      {isNew && (
        <Form.Item name="initialColor" label={t('Initial color option value')}>
          <Input />
        </Form.Item>
      )}
    </>
  )
}

function PendingProductImage({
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
    if (!image.current) return
    const url = URL.createObjectURL(file)
    image.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return (
    <img
      ref={image}
      alt={alt}
      width={120}
      height={120}
      className="rounded object-contain"
      onLoad={(event) =>
        onSize(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)
      }
    />
  )
}

export function DraftMediaFields({
  detail,
  files,
  form,
  onPick,
  readonly,
}: {
  detail: ProductDetail | null
  files: Record<string, File>
  form: FormInstance<CatalogFormValues>
  onPick: (index: number, file: File) => void
  readonly: boolean
}) {
  const { t } = useI18n()
  return (
    <Form.List name="media">
      {(fields) =>
        fields.map(({ key, name }) => (
          <section
            key={key}
            className="mb-6 space-y-4 border-0 border-b border-solid border-[var(--ant-color-border-secondary)] pb-4 last:border-0 last:pb-0"
          >
            <Form.Item noStyle shouldUpdate>
              {({ getFieldValue }) => {
                const item = getFieldValue(['media', name]) as
                  CatalogFormValues['media'][number] | undefined
                const pending = item && files[item.r2Key]
                if (pending)
                  return (
                    <PendingProductImage
                      key={item.r2Key}
                      file={pending}
                      alt={item.altText}
                      onSize={(width, height) => {
                        if (
                          !width ||
                          !height ||
                          getFieldValue(['media', name, 'r2Key']) !== item.r2Key
                        )
                          return
                        form.setFieldValue(['media', name, 'width'], width)
                        form.setFieldValue(['media', name, 'height'], height)
                      }}
                    />
                  )
                const url = detail?.media[name]?.url
                return url ? (
                  <Image
                    src={url}
                    alt={item?.altText ?? ''}
                    width={120}
                    height={120}
                    className="rounded object-contain"
                  />
                ) : null
              }}
            </Form.Item>
            <Form.Item
              name={[name, 'r2Key']}
              hidden={readonly}
              rules={[{ required: true, message: t('Select an image') }]}
            >
              <MediaChoice
                disabled={readonly}
                select={(file) => onPick(name, file)}
                onError={(message) =>
                  form.setFields([{ name: ['media', name, 'r2Key'], errors: [message] }])
                }
              />
            </Form.Item>
            <Form.Item
              name={[name, 'altText']}
              label={t('Alt text')}
              rules={[{ required: true, whitespace: true, max: 300 }]}
            >
              <Input />
            </Form.Item>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-x-4">
              <Form.Item
                name={[name, 'width']}
                label={t('Image width')}
                rules={[{ required: true }]}
              >
                <InputNumber min={1} precision={0} className="w-full" />
              </Form.Item>
              <Form.Item
                name={[name, 'height']}
                label={t('Image height')}
                rules={[{ required: true }]}
              >
                <InputNumber min={1} precision={0} className="w-full" />
              </Form.Item>
            </div>
          </section>
        ))
      }
    </Form.List>
  )
}

function MediaChoice({
  select,
  disabled,
  onError,
  id,
}: {
  select: (file: File) => void
  disabled: boolean
  onError: (message: string) => void
  id?: string
}) {
  const { t } = useI18n()
  if (disabled) return null
  return (
    <FilePicker
      displayMode="button"
      nativeUploadProps={{
        accept: 'image/jpeg,image/png,image/webp,image/gif',
        maxCount: 1,
        showUploadList: false,
        beforeUpload: (file) => {
          if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
            onError(t('Only JPEG, PNG, WebP, and GIF are allowed.'))
            return Upload.LIST_IGNORE
          }
          if (file.size > 10 * 1024 * 1024) {
            onError(t('Catalog media must not exceed 10 MiB.'))
            return Upload.LIST_IGNORE
          }
          select(file)
          return false
        },
      }}
    >
      <Button id={id}>{t('Choose image')}</Button>
    </FilePicker>
  )
}
