import { type StorefrontLink, type StorefrontResourceReference } from '@shoppp/contracts'
import { Form, Input, Select } from 'antd'
import React, { useId } from 'react'
import { useI18n } from '../../shared/contexts/i18n-context'
import { resourceKindMessages } from './theme-feedback'
import { StorefrontFieldGroup } from './storefront-field-group'

void React

export type StorefrontEditorResource = StorefrontResourceReference & {
  label: string
  path: string
  thumbnail?: string
}

export function editorResourceOption(resource: StorefrontEditorResource, value = resource.id) {
  return {
    value,
    title: resource.label,
    label: resource.thumbnail ? (
      <span className="inline-flex max-w-full items-center gap-2 align-middle">
        <img src={resource.thumbnail} alt="" className="size-5 shrink-0 rounded object-cover" />
        <span className="truncate">{resource.label}</span>
      </span>
    ) : (
      resource.label
    ),
  }
}

export const StorefrontLinkEditor = ({
  id,
  disabled,
  label,
  onChange,
  onClear,
  allowedTargets,
  resources,
  storeLoaded = true,
  showLabel = true,
  editLabel = true,
  value,
}: {
  id?: string
  disabled: boolean
  label: string
  onChange: (value: StorefrontLink) => void
  onClear?: () => void
  allowedTargets: Array<StorefrontResourceReference['kind'] | 'external'>
  resources: StorefrontEditorResource[]
  storeLoaded?: boolean
  showLabel?: boolean
  editLabel?: boolean
  value?: StorefrontLink
}) => {
  const { t } = useI18n()
  const fieldId = useId()
  const reference = value?.target.kind === 'internal' ? value.target.reference : undefined
  const allowed = resources.filter(({ kind }) => allowedTargets.includes(kind))
  const selected =
    reference && allowed.find(({ kind, id }) => kind === reference.kind && id === reference.id)
  const missing = storeLoaded && reference && !selected
  const externalOnly = allowedTargets.length === 1 && allowedTargets[0] === 'external'
  const external = value?.target.kind === 'external' || externalOnly
  const selectId = id ?? `${fieldId}-destination`
  const urlId = externalOnly && id ? id : `${fieldId}-url`
  const canChoose = allowedTargets.includes('external') || (storeLoaded && allowed.length > 0)
  const canClear = Boolean(onClear && reference && storeLoaded)
  const choices = allowedTargets
    .filter((kind) => kind !== 'external')
    .flatMap((kind) => {
      const options = allowed
        .filter((item) => item.kind === kind)
        .map((item) => editorResourceOption(item, `${kind}:${item.id}`))
      return options.length ? [{ label: t(resourceKindMessages[kind]), options }] : []
    })

  return (
    <StorefrontFieldGroup label={label} showLabel={showLabel}>
      <div className="grid gap-2">
        {!externalOnly && (
          <Form.Item
            layout="vertical"
            className="!mb-0"
            label={showLabel ? t('Destination') : undefined}
            htmlFor={selectId}
            validateStatus={missing ? 'error' : undefined}
            help={
              missing ? t('The selected destination is unavailable. Choose another.') : undefined
            }
          >
            <Select
              id={selectId}
              aria-label={showLabel ? t('{label} destination', { label }) : label}
              className="w-full"
              disabled={disabled || (!canChoose && !canClear)}
              placeholder={
                canChoose
                  ? undefined
                  : t(storeLoaded ? 'No available destinations' : 'Preview unavailable')
              }
              allowClear={Boolean(onClear)}
              showSearch={{ optionFilterProp: 'title' }}
              value={
                external
                  ? 'external'
                  : reference && storeLoaded
                    ? `${reference.kind}:${reference.id}`
                    : undefined
              }
              labelRender={({ label }) => (missing ? t('Selected resource unavailable') : label)}
              options={[
                ...choices,
                ...(allowedTargets.includes('external')
                  ? [{ value: 'external', label: t('External URL'), title: t('External URL') }]
                  : []),
              ]}
              onChange={(next) => {
                if (!next) return onClear?.()
                if (next === 'external') {
                  onChange({
                    label: value?.label ?? '',
                    targetBehavior: 'new-window',
                    target: { kind: 'external', url: '' },
                  })
                  return
                }
                const resource = allowed.find((item) => `${item.kind}:${item.id}` === next)
                if (resource)
                  onChange({
                    label: value?.label || resource.label,
                    targetBehavior:
                      value?.target.kind === 'internal' ? value.targetBehavior : 'same-window',
                    target: {
                      kind: 'internal',
                      reference: { kind: resource.kind, id: resource.id },
                    },
                  })
              }}
            />
          </Form.Item>
        )}
        {external && (
          <Form.Item layout="vertical" className="!mb-0" label={t('HTTPS URL')} htmlFor={urlId}>
            <Input
              id={urlId}
              aria-label={t('{label} external URL', { label })}
              disabled={disabled}
              placeholder="https://"
              value={value?.target.kind === 'external' ? value.target.url : ''}
              onChange={(event) => {
                const url = event.target.value.trim()
                if (!url && externalOnly && onClear) return onClear()
                onChange({
                  label: value?.label ?? '',
                  targetBehavior: value?.targetBehavior ?? 'new-window',
                  target: { kind: 'external', url },
                })
              }}
            />
          </Form.Item>
        )}
        {value && editLabel && (
          <Form.Item
            layout="vertical"
            className="!mb-0"
            label={t('Link label')}
            htmlFor={`${fieldId}-label`}
          >
            <Input
              id={`${fieldId}-label`}
              aria-label={t('{label} label', { label })}
              disabled={disabled}
              maxLength={120}
              value={value.label}
              onChange={(event) => onChange({ ...value, label: event.target.value })}
            />
          </Form.Item>
        )}
      </div>
    </StorefrontFieldGroup>
  )
}
