import React, { useId } from 'react'
import { Alert, Form, Input, InputNumber, Select, Space, Switch } from 'antd'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../infrastructure/auth/use-auth'
import { hasPermission } from '../../../infrastructure/auth/permissions'
import type {
  AssetReference,
  ExperienceResourceBinding,
  PageTemplate,
  SettingDefinition,
  StorefrontLink,
} from '@shoppp/contracts'
import { useI18n } from '../../../shared/contexts/i18n-context'
import { EditorImagePicker } from '../editor-image-picker'
import { CatalogMediaPicker } from '../catalog-media-picker'
import {
  editorResourceOption,
  StorefrontLinkEditor,
  type StorefrontEditorResource,
} from '../storefront-link-editor'

void React
type Value = PageTemplate['sections'][number]['settings'][string]
type Props = {
  regionType: string
  previewPath?: string
  defaultSettings?: Record<string, Value>
  onLibraryImageChange?: () => void
  menus?: Array<{ id: string; placement: 'header' | 'footer' }>
  errors?: Record<string, string>
  onClear?: (settingId: string) => void
  instanceId: string
  definitions: SettingDefinition[]
  settings: Record<string, Value>
  bindings: ExperienceResourceBinding[]
  storeLoaded: boolean
  disabled: boolean
  block: boolean
  resources: StorefrontEditorResource[]
  onChange: (settingId: string, value: Value, group?: boolean) => void
  onReference: (settingId: string, kind: 'product' | 'collection', id?: string) => void
}

// Only expose settings whose values the Fashion Store components actually consume.
const fashionFields: Record<string, readonly string[]> = {
  shell: [
    'header-menu',
    'footer-menu',
    'header-highlight-page',
    'header-legal-link',
    'footer-legal-link',
    'identity-logo-visible',
  ],
  hero: [],
  'hero-slide': ['product-image', 'title', 'price', 'button-label', 'destination'],
  services: [],
  service: ['title', 'description', 'variant'],
  categories: [],
  category: ['image', 'name', 'collection'],
  products: ['product-layout', 'featured-collection', 'featured-product'],
  promotion: [],
  'promotion-item': ['message', 'label', 'collection'],
  'collection-feature': ['featured-collection'],
  'brand-strip': [],
  brand: ['image', 'name'],
  marquee: [],
  'marquee-item': ['message'],
  editorial: [],
  'editorial-card': ['image', 'title', 'article'],
  'product-merchandising': ['featured-collection', 'featured-product'],
  product: ['related-collection'],
  collection: ['intro-title', 'intro-copy', 'default-collection'],
  cart: ['help-copy', 'policy-link'],
  checkout: ['help-copy', 'policy-link'],
}

export const isContentGroup = (type: string) =>
  type.startsWith('fashion-store.') &&
  fashionFields[type.slice('fashion-store.'.length)]?.length === 0

const heroLabels: Record<string, string> = {
  'product-image': 'Campaign image',
  price: 'Manual starting price',
  'button-label': 'Button text',
  destination: 'Destination',
}
const contentLabels: Record<string, string> = {
  heading: 'Title',
  message: 'Description',
  image: 'Image',
  link: 'Link',
  'featured-article': 'Featured article',
  document: 'Policy document',
  'related-link': 'Policy related link',
}

const serviceIcons: Record<string, string> = {
  package: 'Package',
  'credit-card': 'Credit card',
  'refresh-cw': 'Returns',
  phone: 'Phone',
}

export const SettingsInspector = (props: Props) => {
  const { t } = useI18n()
  const prefix = useId()
  const { role, permissions } = useAuth()
  const canReadMenus = hasPermission(role, 'navigation.read', permissions)
  const canEditMenus = canReadMenus && hasPermission(role, 'navigation.write', permissions)
  const region = props.regionType.startsWith('fashion-store.')
    ? props.regionType.slice('fashion-store.'.length)
    : ''
  const releasedContent =
    region === 'content' &&
    props.resources.find(
      ({ kind, path }) => path === props.previewPath && (kind === 'page' || kind === 'article')
    )
  if (releasedContent) {
    const writable = hasPermission(role, 'content.write', permissions)
    if (!writable || !hasPermission(role, 'content.read', permissions)) return null
    const page = releasedContent.kind === 'page'
    return (
      <Link
        to={`/content/${page ? 'pages' : 'articles'}/form?mode=modify&id=${encodeURIComponent(releasedContent.id)}`}
        target="_blank"
        rel="noopener"
      >
        {t(page ? 'Edit page' : 'Edit article')}
      </Link>
    )
  }
  const editableProduct =
    region === 'product' && props.storeLoaded &&
    hasPermission(role, 'catalog.read', permissions) && hasPermission(role, 'catalog.write', permissions)
      ? props.resources.find(({ kind, path }) => kind === 'product' && path === props.previewPath)
      : undefined
  const fields = fashionFields[region]
  const definitions = fields
    ? fields.flatMap((id) => props.definitions.filter((def) => def.id === id))
    : props.definitions
  const path = props.previewPath ?? ''
  const contentKey = path.startsWith('/policies/')
    ? 'policy'
    : path.startsWith('/orders/')
      ? 'order'
      : path.slice(1).replaceAll('/', '.')

  const isHiddenInV2 = region === 'marquee' || region === 'marquee-item'

  return (
    <Form layout="vertical" component="div">
      {isHiddenInV2 && (
        <Form.Item>
          <Alert
            type="info"
            showIcon
            title={t('Hidden in the current storefront layout. Existing items are preserved.')}
          />
        </Form.Item>
      )}
      {editableProduct && (
        <Form.Item>
          <Link to={`/catalog/products/form?mode=modify&id=${encodeURIComponent(editableProduct.id)}`}
            target="_blank" rel="noopener">
            {t('Edit product')}
          </Link>
        </Form.Item>
      )}
      {definitions.map((definition) => {
        const contentField = definition.id.slice(contentKey.length + 1)
        if (
          region === 'content' &&
          (!contentKey || !definition.id.startsWith(`${contentKey}.`) || contentField.includes('.'))
        )
          return null
        if (
          region === 'products' &&
          definition.id === 'featured-product' &&
          (props.settings['product-layout'] ??
            (props.instanceId.includes('featured') ? 'featured-products' : 'best-sellers')) !==
            'featured-products'
        )
          return null
        if (definition.kind === 'navigation-reference' && !canReadMenus) return null
        const value = props.settings[definition.id]
        const label = t(
          (region === 'hero-slide'
            ? heroLabels[definition.id]
            : region === 'service' && definition.id === 'variant'
              ? 'Icon'
              : region === 'content'
                ? contentLabels[contentField]
                : undefined) ??
            definition.label ??
            definition.id
        )
        const id = `${prefix}-${definition.id}`
        const common = {
          id,
          disabled: props.disabled,
          'aria-label': label,
          'aria-invalid': Boolean(props.errors?.[definition.id]),
          'aria-describedby': props.errors?.[definition.id] ? `${id}-error` : undefined,
        }
        let control: React.ReactNode
        if (definition.kind === 'text')
          control = (
            <Input.TextArea
              {...common}
              autoSize={{ minRows: 1, maxRows: 6 }}
              maxLength={definition.maxLength}
              value={typeof value === 'string' ? value : (definition.default ?? '')}
              onChange={(event) => props.onChange(definition.id, event.target.value, true)}
            />
          )
        else if (definition.kind === 'number')
          control = (
            <InputNumber
              {...common}
              className="w-full"
              min={definition.min}
              max={definition.max}
              step={definition.step}
              value={
                typeof value === 'number' ? value : value === undefined ? definition.default : null
              }
              onChange={(next) => props.onChange(definition.id, next ?? '')}
            />
          )
        else if (definition.kind === 'boolean')
          control = (
            <Switch
              {...common}
              checked={typeof value === 'boolean' ? value : definition.default}
              onChange={(next) => props.onChange(definition.id, next)}
            />
          )
        else if (definition.kind === 'select')
          control = (
            <Select
              {...common}
              className="w-full"
              value={typeof value === 'string' ? value : definition.default}
              options={definition.options.map((option) => ({
                ...option,
                label: t(
                  region === 'service' && definition.id === 'variant'
                    ? (serviceIcons[option.value] ?? option.label)
                    : option.label
                ),
              }))}
              onChange={(next) => props.onChange(definition.id, next)}
            />
          )
        else if (definition.kind === 'asset') {
          const asset = (value ?? definition.default) as AssetReference
          control = definition.allowCatalogMedia ? (
            <EditorImagePicker
              id={id}
              label={label}
              value={asset}
              defaultValue={
                (props.defaultSettings?.[definition.id] ?? definition.default) as AssetReference
              }
              disabled={props.disabled}
              onChange={(next) => props.onChange(definition.id, next)}
              onLibraryImageChange={props.onLibraryImageChange}
            />
          ) : props.block || definition.themeOptions?.length ? (
            <Select
              {...common}
              className="w-full"
              value={asset.kind === 'theme' ? asset.path : undefined}
              options={(
                definition.themeOptions ?? [
                  { label: t('Default image'), value: definition.default },
                ]
              ).map((option) => ({
                label: t(option.label),
                value: option.value.kind === 'theme' ? option.value.path : option.label,
              }))}
              onChange={(path) => {
                const option = definition.themeOptions?.find((option) => option.value.path === path)
                if (option) props.onChange(definition.id, option.value)
              }}
            />
          ) : (
            <CatalogMediaPicker
              label={label}
              showLabel={false}
              disabled={props.disabled}
              value={asset}
              defaultValue={definition.default}
              onChange={(next) => props.onChange(definition.id, next)}
            />
          )
        } else if (definition.kind === 'navigation-reference') {
          const reference =
            typeof value === 'object' &&
            value !== null &&
            'kind' in value &&
            value.kind === 'navigation'
              ? value
              : undefined
          const selected = props.menus?.find((menu) => menu.id === reference?.id)
          const placement =
            selected?.placement ?? (definition.id === 'footer-menu' ? 'footer' : 'header')
          const missing = props.storeLoaded && reference && !selected
          control = (
            <Space orientation="vertical" className="w-full">
              <Select
                {...common}
                className="w-full"
                allowClear
                disabled={props.disabled || !props.storeLoaded}
                showSearch={{ optionFilterProp: 'label' }}
                value={props.storeLoaded ? reference?.id : undefined}
                labelRender={({ label }) => (missing ? t('Selected resource unavailable') : label)}
                status={missing ? 'error' : undefined}
                placeholder={t('Theme default')}
                options={(props.menus ?? []).map((menu) => ({
                  label: t(menu.placement === 'header' ? 'Header menu' : 'Footer menu'),
                  value: menu.id,
                }))}
                onChange={(id?: string) => {
                  if (id) props.onChange(definition.id, { kind: 'navigation', id })
                  else props.onClear?.(definition.id)
                }}
              />
              {canEditMenus && (
                <Link
                  to={`/storefront/navigation?placement=${placement}`}
                  target="_blank"
                  rel="noopener"
                >
                  {t('Edit menu')}
                </Link>
              )}
            </Space>
          )
        } else if (definition.kind === 'link') {
          const link = (value ?? definition.default) as StorefrontLink | undefined
          control = (
            <StorefrontLinkEditor
              id={id}
              disabled={props.disabled}
              label={label}
              showLabel={false}
              value={link}
              resources={props.resources}
              storeLoaded={props.storeLoaded}
              editLabel={region !== 'hero-slide' || definition.id !== 'destination'}
              allowedTargets={definition.allowedTargets}
              onClear={
                !definition.required && props.onClear
                  ? () => props.onClear?.(definition.id)
                  : undefined
              }
              onChange={(next) => props.onChange(definition.id, next)}
            />
          )
        } else {
          const kind = definition.kind.replace('-reference', '')
          const binding = props.bindings.find(
            (binding) =>
              binding.kind === 'catalog' &&
              binding.instanceId === props.instanceId &&
              binding.settingId === definition.id
          )
          const reference =
            binding?.kind === 'catalog'
              ? binding.reference
              : typeof value === 'object' && value !== null && 'id' in value
                ? value
                : undefined
          const options = props.resources.filter((resource) => resource.kind === kind)
          const missing =
            props.storeLoaded &&
            Boolean(reference?.id) &&
            !options.some(({ id }) => id === reference?.id)
          control = (
            <Select
              {...common}
              className="w-full"
              disabled={props.disabled || !props.storeLoaded}
              showSearch={{ optionFilterProp: 'title' }}
              allowClear={!definition.required}
              status={missing ? 'error' : undefined}
              value={props.storeLoaded ? reference?.id : undefined}
              labelRender={({ label }) => (missing ? t('Selected resource unavailable') : label)}
              options={options.map((resource) => editorResourceOption(resource))}
              onChange={(next) => {
                if (!next) props.onClear?.(definition.id)
                else if (props.block)
                  props.onChange(definition.id, {
                    id: next,
                    kind: kind as 'product' | 'collection' | 'page' | 'article' | 'policy',
                  })
                else if (kind === 'product' || kind === 'collection')
                  props.onReference(definition.id, kind, next)
                else
                  props.onChange(definition.id, {
                    id: next,
                    kind: kind as 'page' | 'article' | 'policy',
                  })
              }}
            />
          )
        }
        return (
          <Form.Item
            key={definition.id}
            label={label}
            htmlFor={id}
            required={definition.required}
            validateStatus={props.errors?.[definition.id] ? 'error' : undefined}
            help={
              props.errors?.[definition.id] ? (
                <span id={`${id}-error`}>{t('Enter a valid value for {label}.', { label })}</span>
              ) : undefined
            }
          >
            {control}
          </Form.Item>
        )
      })}
    </Form>
  )
}
