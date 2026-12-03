import type { AssetReference } from '@shoppp/contracts'
import { CheckOutlined, CloseCircleFilled } from '@ant-design/icons'
import { Alert, Button, Input, Pagination, Space, Spin, Typography } from 'antd'
import React, { useEffect, useState } from 'react'
import {
  fetchStorefrontCatalogMedia,
  type StorefrontCatalogMedia,
} from '../../services/storefront/api'
import { normalizeApiError } from '../../infrastructure/http/api-client'
import { useI18n } from '../../shared/contexts/i18n-context'
import { localizeApiError } from '../../shared/i18n/api-error'
import { StorefrontFieldGroup } from './storefront-field-group'

void React

const PAGE_SIZES = [4, 6, 8, 12, 24]

export const CatalogMediaLibrary = ({
  label,
  disabled,
  onSelect,
  defaultPageSize = 12,
  refreshKey,
  currentKey,
  selectedKey,
  toolbarAction,
}: {
  defaultPageSize?: number
  refreshKey?: number
  currentKey?: string
  toolbarAction?: React.ReactNode
  selectedKey?: string
  label: string
  disabled: boolean
  onSelect: (item: StorefrontCatalogMedia) => void
}) => {
  const { t } = useI18n()
  const [items, setItems] = useState<StorefrontCatalogMedia[]>([])
  const [chosenPageSize, setChosenPageSize] = useState<number>()
  const pageSize = chosenPageSize ?? defaultPageSize
  const [offset, setOffset] = useState(0)
  const page = Math.floor(offset / pageSize) + 1
  const [query, setQuery] = useState('')
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      setError(null)
      try {
        const result = await fetchStorefrontCatalogMedia({ page, pageSize, query })
        if (!active) return
        setItems(result.data)
        setTotal(result.total)
        const lastPage = Math.max(1, Math.ceil(result.total / pageSize))
        if (page > lastPage) setOffset((lastPage - 1) * pageSize)
      } catch (cause) {
        if (active) setError(normalizeApiError(cause))
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [page, pageSize, query, attempt, refreshKey])

  return (
    <div className="catalog-media-library flex w-full flex-col gap-2">
      <div className="catalog-media-toolbar">
        <Input.Search
          aria-label={`${label} ${t('Search images')}`}
          allowClear={{ clearIcon: <CloseCircleFilled aria-label={t('Clear search')} /> }}
          disabled={disabled}
          placeholder={t('Search images')}
          enterButton={t('Search')}
          onSearch={(next) => {
            setOffset(0)
            setQuery(next.trim())
          }}
        />
        {toolbarAction}
      </div>
      <div className="catalog-media-results" key={page + ':' + pageSize + ':' + query}>
        {loading ? (
          <Spin size="small" aria-label={t('Loading')} />
        ) : error ? (
          <Alert
            type="error"
            showIcon
            title={t('Media could not be loaded')}
            description={localizeApiError(error, t)}
            action={
              <Button size="small" onClick={() => setAttempt((value) => value + 1)}>
                {t('Retry')}
              </Button>
            }
          />
        ) : items.length === 0 ? (
          <Typography.Text type="secondary">{t('No images found')}</Typography.Text>
        ) : (
          <ul className="catalog-media-grid grid grid-cols-2 gap-2 lg:grid-cols-3">
            {items.map((item) => (
              <li key={item.key}>
                <button
                  type="button"
                  aria-label={t('Select {name}', { name: item.alt })}
                  aria-current={item.key === currentKey || undefined}
                  aria-pressed={selectedKey === undefined ? undefined : selectedKey === item.key}
                  className="catalog-media-card relative w-full rounded border border-solid border-[var(--ant-color-border-secondary)] p-2 text-left disabled:opacity-50"
                  disabled={disabled}
                  onClick={() => onSelect(item)}
                >
                  <img
                    alt={item.alt}
                    className="mb-2 aspect-square w-full object-cover"
                    height={item.height}
                    src={item.src}
                    width={item.width}
                  />
                  {(item.key === selectedKey || item.key === currentKey) && (
                    <span className="catalog-media-badge">
                      <CheckOutlined aria-hidden />{' '}
                      {t(item.key === selectedKey ? 'Selected' : 'In use')}
                    </span>
                  )}
                  <span className="catalog-media-name block text-sm" title={item.alt}>
                    {selectedKey !== undefined ? item.alt : item.productName || item.alt}
                  </span>
                  <Typography.Text type="secondary" className="block text-xs">
                    {item.width} × {item.height}
                  </Typography.Text>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {total > 0 && (
        <Pagination
          className="catalog-media-pager"
          size="small"
          current={page}
          total={total}
          pageSize={pageSize}
          pageSizeOptions={PAGE_SIZES}
          showSizeChanger={{
            showSearch: false,
            placement: 'topRight',
            'aria-label': t('Images per page'),
          }}
          locale={{ items_per_page: t('images / page') }}
          showLessItems
          disabled={disabled || loading}
          onChange={(next, size) => {
            if (size !== pageSize) {
              setChosenPageSize(size)
              setOffset(0)
            } else {
              setOffset((next - 1) * size)
            }
          }}
        />
      )}
    </div>
  )
}

export const CatalogMediaPicker = ({
  defaultValue,
  disabled,
  label,
  onChange,
  showLabel = true,
  value,
}: {
  defaultValue: AssetReference
  disabled: boolean
  label: string
  onChange: (value: AssetReference) => void
  showLabel?: boolean
  value: AssetReference
}) => {
  const { t } = useI18n()
  const currentDescription =
    value.kind === 'catalog'
      ? `${value.alt} · ${value.width} × ${value.height}`
      : t('Theme asset · {width} × {height}', { width: value.width, height: value.height })

  return (
    <StorefrontFieldGroup label={label} showLabel={showLabel}>
      <Space orientation="vertical" className="w-full">
        <Typography.Text type="secondary">{currentDescription}</Typography.Text>
        <CatalogMediaLibrary
          label={label}
          disabled={disabled}
          onSelect={(item) =>
            onChange({
              kind: 'catalog',
              key: item.key,
              alt: item.alt,
              width: item.width,
              height: item.height,
            })
          }
        />
        <Button
          aria-label={t('Reset {label}', { label })}
          disabled={disabled}
          onClick={() => onChange(structuredClone(defaultValue))}
        >
          {t('Reset asset')}
        </Button>
      </Space>
    </StorefrontFieldGroup>
  )
}
