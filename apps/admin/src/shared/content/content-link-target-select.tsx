import type { StorefrontResourceReference } from '@shoppp/contracts'
import { Alert, Button, Form, Select } from 'antd'
import React, { useId, useState } from 'react'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import { fetchContentLinkTargets } from '../../services/content/api'
import { RemoteSearchSelect } from '../components/remote-search-select'
import { useI18n } from '../contexts/i18n-context'
import { localizeApiError } from '../i18n/api-error'

void React

type Props = {
  value: StorefrontResourceReference
  disabled: boolean
  source: 'content' | 'policy'
  onChange: (reference: StorefrontResourceReference) => void
}

export function ContentLinkTargetSelect({ value, disabled, source, onChange }: Props) {
  const { t } = useI18n()
  const id = useId()
  const [error, setError] = useState<ApiError | null>(null)
  const [attempt, setAttempt] = useState(0)
  const { kind } = value

  return (
    <div className="space-y-3">
      <Form.Item layout="vertical" label={t('Resource type')} htmlFor={id + '-kind'}>
        <Select<StorefrontResourceReference['kind']>
          id={id + '-kind'}
          disabled={disabled}
          value={kind}
          options={[
            { value: 'product', label: t('Product') },
            { value: 'collection', label: t('Collection') },
            { value: 'page', label: t('Page') },
            { value: 'article', label: t('Article') },
            { value: 'policy', label: t('Policy') },
          ]}
          onChange={(next) => onChange({ kind: next, id: '' })}
        />
      </Form.Item>
      <Form.Item layout="vertical" label={t('Link destination')} htmlFor={id + '-destination'}>
        <RemoteSearchSelect
          key={`${source}-${kind}-${attempt}`}
          id={id + '-destination'}
          className="w-full"
          disabled={disabled}
          value={value.id || undefined}
          labelRender={({ label }) => label ?? t('Selected destination')}
          fetchOptions={async (query, page = 1) => {
            setError(null)
            const includeSelected = page === 1 && !query && value.id
            const { data, selectedResource } = await fetchContentLinkTargets(source, {
              kind,
              page,
              pageSize: 20,
              query,
              ...(includeSelected && { selected: value.id }),
            })
            const records =
              selectedResource && !data.some((item) => item.id === selectedResource.id)
                ? [selectedResource, ...data]
                : data
            const options = records.map((item) => ({
              label: item.name + ' · ' + item.path,
              value: item.id,
            }))
            return includeSelected && !records.some((item) => item.id === value.id)
              ? [
                  ...options,
                  { disabled: true, value: value.id, label: t('Selected resource unavailable') },
                ]
              : options
          }}
          onFetchError={(cause) => setError(normalizeApiError(cause))}
          onChange={(next) => onChange({ kind, id: next ?? '' })}
        />
      </Form.Item>
      {error && (
        <Alert
          type="error"
          showIcon
          title={t('References could not be loaded')}
          description={localizeApiError(error, t)}
          action={
            <Button size="small" onClick={() => setAttempt((count) => count + 1)}>
              {t('Retry')}
            </Button>
          }
        />
      )}
    </div>
  )
}
