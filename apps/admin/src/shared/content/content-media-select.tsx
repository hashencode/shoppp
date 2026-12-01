import { Alert, Space } from 'antd'
import React, { useCallback, useMemo, useState } from 'react'

import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import {
  fetchContentMedia,
  type ContentMediaAsset,
  type ContentMediaSource,
} from '../../services/content/api'
import { RemoteSearchSelect } from '../components/remote-search-select'
import { useI18n } from '../contexts/i18n-context'
import { localizeApiError } from '../i18n/api-error'

void React

export const ContentMediaSelect = ({
  allowClear = false,
  disabled = false,
  id,
  initialSelection,
  onMediaAvailability,
  retryVersion = 0,
  onChange,
  source = 'content',
  value,
  ...fieldAria
}: {
  allowClear?: boolean
  disabled?: boolean
  id?: string
  initialSelection?: ContentMediaAsset
  onMediaAvailability?: (fieldId: string, available: boolean) => void
  retryVersion?: number
  onChange?: (value: string | undefined) => void
  source?: ContentMediaSource
  value?: string
} & Pick<React.AriaAttributes, 'aria-describedby' | 'aria-invalid' | 'aria-required'>) => {
  const { t } = useI18n()
  const [error, setError] = useState<ApiError | null>(null)

  const defaultOptions = useMemo(
    () =>
      initialSelection
        ? [{ value: initialSelection.id, label: initialSelection.alt, raw: initialSelection }]
        : undefined,
    [initialSelection]
  )

  const fetchOptions = useCallback(
    async (query: string, page = 1) => {
      setError(null)
      const items = await fetchContentMedia(
        query,
        source,
        page,
        source === 'identity' ? value : undefined
      )
      if (id) onMediaAvailability?.(id, true)
      return items.map((item) => ({
        label: item.productName ? `${item.productName} · ${item.alt}` : item.alt,
        value: item.id,
        raw: item,
      }))
    },
    [id, onMediaAvailability, source, value]
  )

  return (
    <Space orientation="vertical" className="w-full">
      {error && !onMediaAvailability ? (
        <Alert
          type="error"
          title={t('Media could not be loaded')}
          description={localizeApiError(error, t)}
        />
      ) : null}
      <RemoteSearchSelect<ContentMediaAsset, string>
        key={`${source}-${retryVersion}`}
        {...fieldAria}
        allowClear={allowClear}
        id={id}
        className="w-full"
        disabled={disabled}
        defaultOptions={defaultOptions}
        labelRender={
          source === 'identity' ? ({ label }) => label ?? t('Selected image') : undefined
        }
        fetchOptions={fetchOptions}
        loadOnOpen={Boolean(error)}
        onFetchError={(reason) => {
          setError(normalizeApiError(reason))
          if (id) onMediaAvailability?.(id, false)
        }}
        placeholder={
          source === 'identity' ? t('Select an image') : t('Select approved Catalog media')
        }
        showSearch
        value={value || undefined}
        onChange={onChange}
      />
    </Space>
  )
}
