import { Alert, Button, Input, Select, Space, Spin, Typography } from 'antd'
import { CloseCircleFilled } from '@ant-design/icons'
import type { GetRef } from 'antd'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { normalizeApiError } from '../../infrastructure/http/api-client'
import { useI18n } from '../../shared/contexts/i18n-context'
import { localizeApiError } from '../../shared/i18n/api-error'
import { resourceKindMessages } from './theme-feedback'
import { StorefrontFieldGroup } from './storefront-field-group'
import {
  fetchStorefrontCatalogResources,
  type StorefrontCatalogResource,
} from '../../services/storefront/api'

void React

type ResourcePage = {
  data: StorefrontCatalogResource[]
  selectedResource?: StorefrontCatalogResource | null
  page: number
  pageSize: number
  total: number
}

const PAGE_SIZE = 12

export const StorefrontResourcePicker = ({
  disabled,
  kind,
  label,
  missing,
  loadResources,
  onChange,
  releaseId,
  selected,
  showLabel = true,
  value,
}: {
  disabled: boolean
  kind: StorefrontCatalogResource['kind']
  label: string
  missing: boolean
  loadResources?: (input: {
    kind: StorefrontCatalogResource['kind']
    page: number
    pageSize: number
    query: string
    selected?: string
  }) => Promise<ResourcePage>
  onChange: (id?: string) => void
  releaseId?: string
  selected?: StorefrontCatalogResource
  showLabel?: boolean
  value?: string
}) => {
  const { t } = useI18n()
  const kindLabel = Object.hasOwn(resourceKindMessages, kind) ? t(resourceKindMessages[kind]) : kind
  const selectRef = React.useRef<GetRef<typeof Select>>(null)
  const requestGeneration = useRef(0)
  const [items, setItems] = useState<StorefrontCatalogResource[]>([])
  const [resolvedSelection, setResolvedSelection] = useState<StorefrontCatalogResource | null>(null)
  const selectedId = loadResources ? value : undefined
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const available = Boolean(releaseId || loadResources)

  const load = useCallback(async () => {
    const generation = ++requestGeneration.current
    if (!available) {
      setItems([])
      setTotal(0)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const result: ResourcePage = loadResources
        ? await loadResources({ kind, page, pageSize: PAGE_SIZE, query, selected: selectedId })
        : await fetchStorefrontCatalogResources({
            kind,
            page,
            pageSize: PAGE_SIZE,
            query,
            releaseId: releaseId!,
          })
      if (generation !== requestGeneration.current) return
      setResolvedSelection(result.selectedResource ?? null)
      setItems(result.data)
      setTotal(result.total)
    } catch (cause) {
      if (generation !== requestGeneration.current) return
      setError(normalizeApiError(cause))
    } finally {
      if (generation === requestGeneration.current) setLoading(false)
    }
  }, [available, kind, loadResources, page, query, releaseId, selectedId])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => {
      window.clearTimeout(timer)
      requestGeneration.current += 1
    }
  }, [load])

  const options = items.filter((resource) => resource.kind === kind)
  const current = selected ?? (resolvedSelection?.id === value ? resolvedSelection : null)
  if (current?.kind === kind && !options.some(({ id }) => id === current.id))
    options.unshift(current)
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <StorefrontFieldGroup label={label} showLabel={showLabel}>
      <Space orientation="vertical" className="w-full">
        <Input.Search
          aria-label={t('{label} Search', { label })}
          allowClear={{ clearIcon: <CloseCircleFilled aria-label={t('Clear search')} /> }}
          disabled={disabled || !available}
          onSearch={(next) => {
            setPage(1)
            setQuery(next.trim())
          }}
          placeholder={t('Search {kind}', { kind: kindLabel })}
          enterButton={t('Search')}
        />
        <Select
          ref={selectRef}
          aria-label={label}
          allowClear={{ clearIcon: <CloseCircleFilled aria-label={t('Clear selection')} /> }}
          className="w-full"
          disabled={disabled || !available || loading}
          loading={loading}
          status={missing ? 'error' : undefined}
          value={missing ? undefined : value}
          labelRender={
            loadResources
              ? ({ label: optionLabel }) => optionLabel ?? t('Selected resource unavailable')
              : undefined
          }
          options={options.map((resource) => ({
            label: `${resource.name} · ${resource.path}`,
            value: resource.id,
          }))}
          onChange={(next) => {
            onChange(next)
            window.requestAnimationFrame(() => selectRef.current?.focus())
          }}
        />
        {loading ? (
          <Space>
            <Spin size="small" />
            <span>{t('Loading references…')}</span>
          </Space>
        ) : error ? (
          <Alert
            type="error"
            showIcon
            title={t('References could not be loaded')}
            description={localizeApiError(error, t)}
            action={
              <Button size="small" onClick={() => void load()}>
                {t('Retry references')}
              </Button>
            }
          />
        ) : items.length === 0 ? (
          <Typography.Text type="secondary">
            {t('No matching {kind} references.', { kind: kindLabel })}
          </Typography.Text>
        ) : null}
        {missing ? (
          <Typography.Text type="danger">
            {t('The selected reference is missing from the current release. Choose a replacement.')}
          </Typography.Text>
        ) : null}
        <Space wrap>
          <Button
            disabled={disabled || loading || page <= 1}
            onClick={() => setPage((value) => value - 1)}
          >
            {t('Previous references')}
          </Button>
          <span>{t('Page {page} of {pages}', { page, pages })}</span>
          <Button
            disabled={disabled || loading || page >= pages}
            onClick={() => setPage((value) => value + 1)}
          >
            {t('Next references')}
          </Button>
        </Space>
      </Space>
    </StorefrontFieldGroup>
  )
}
