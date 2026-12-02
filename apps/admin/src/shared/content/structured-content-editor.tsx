import type { StorefrontContentSection } from '@shoppp/contracts'
import { arrayMove } from '@dnd-kit/sortable'
import { PlusOutlined } from '@ant-design/icons'
import { Button, Dropdown, Form, Input, Select, Space } from 'antd'
import React, { useId } from 'react'

import { SortActionGroup } from '../components/sort-action-group'
import { useI18n } from '../contexts/i18n-context'
import { ContentLinkTargetSelect } from './content-link-target-select'
import { ContentMediaSelect } from './content-media-select'

void React

type Props = Pick<
  React.HTMLAttributes<HTMLDivElement>,
  'id' | 'aria-describedby' | 'aria-invalid' | 'aria-required'
> & {
  contentMode?: 'policy' | 'publishable'
  disabled?: boolean
  onChange?: (value: StorefrontContentSection[]) => void
  value?: StorefrontContentSection[]
}

const sectionId = () => `section.${crypto.randomUUID()}`
const sectionKindLabel: Record<StorefrontContentSection['kind'], string> = {
  heading: 'Heading',
  image: 'Image',
  link: 'Link',
  list: 'List',
  paragraph: 'Paragraph',
}

export const StructuredContentEditor = ({
  contentMode = 'policy',
  disabled = false,
  onChange = () => undefined,
  value = [],
  ...fieldProps
}: Props) => {
  const { t } = useI18n()
  const editorId = useId()
  const replace = (index: number, section: StorefrontContentSection) =>
    onChange(value.map((item, itemIndex) => (itemIndex === index ? section : item)))
  const append = (kind: StorefrontContentSection['kind']) => {
    const id = sectionId()
    const section: StorefrontContentSection =
      kind === 'heading'
        ? { id, kind, level: 2, text: '' }
        : kind === 'paragraph'
          ? { id, kind, text: '' }
          : kind === 'list'
            ? { id, kind, items: [''] }
            : kind === 'image'
              ? { alt: '', assetId: '', id, kind }
              : {
                  id,
                  kind,
                  link: {
                    label: '',
                    target: { kind: 'external', url: '' },
                    targetBehavior: 'same-window',
                  },
                }
    onChange([...value, section])
  }
  const kinds: StorefrontContentSection['kind'][] = [
    'heading',
    'paragraph',
    ...(contentMode === 'policy' ? ['list' as const] : []),
    'image',
    'link',
  ]
  return (
    <div
      {...fieldProps}
      role="group"
      aria-label={t(contentMode === 'policy' ? 'Structured content' : 'Content blocks')}
      className="min-w-0"
    >
      <ol className="m-0 list-none divide-y divide-[var(--ant-color-border-secondary)] p-0">
        {value.map((section, index) => {
          const block = t('{kind} block {index}', {
            kind: t(sectionKindLabel[section.kind]),
            index: index + 1,
          })
          return (
            <li key={section.id} aria-label={block} className="min-w-0 space-y-3 py-4 first:pt-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="font-medium">{t(sectionKindLabel[section.kind])}</strong>
                {!disabled && (
                  <SortActionGroup
                    index={index}
                    count={value.length}
                    moveUpLabel={t('Move {name} up', { name: block })}
                    moveDownLabel={t('Move {name} down', { name: block })}
                    removeLabel={t('Remove {name}', { name: block })}
                    onMoveUp={() => onChange(arrayMove(value, index, index - 1))}
                    onMoveDown={() => onChange(arrayMove(value, index, index + 1))}
                    onRemove={() => onChange(value.filter((_, itemIndex) => itemIndex !== index))}
                  />
                )}
              </div>
              {section.kind === 'heading' ? (
                <Space orientation="vertical" className="w-full">
                  <Select
                    aria-label={t('Heading level {index}', { index: index + 1 })}
                    disabled={disabled}
                    value={section.level}
                    options={[2, 3].map((level) => ({ label: `H${level}`, value: level }))}
                    onChange={(level) => replace(index, { ...section, level })}
                  />
                  <Input
                    aria-label={t('Heading text {index}', { index: index + 1 })}
                    disabled={disabled}
                    maxLength={200}
                    value={section.text}
                    onChange={(event) => replace(index, { ...section, text: event.target.value })}
                  />
                </Space>
              ) : section.kind === 'paragraph' ? (
                <Input.TextArea
                  aria-label={t('Paragraph {index}', { index: index + 1 })}
                  disabled={disabled}
                  maxLength={5000}
                  rows={4}
                  value={section.text}
                  onChange={(event) => replace(index, { ...section, text: event.target.value })}
                />
              ) : section.kind === 'list' ? (
                <Input.TextArea
                  aria-label={t('List {index}', { index: index + 1 })}
                  disabled={disabled}
                  rows={4}
                  value={section.items.join('\n')}
                  onChange={(event) =>
                    replace(index, {
                      ...section,
                      items: event.target.value
                        .split('\n')
                        .slice(0, 20)
                        .map((item) => item.slice(0, 500)),
                    })
                  }
                />
              ) : section.kind === 'image' ? (
                <div className="space-y-3 [&_.ant-form-item]:!mb-0">
                  <Form.Item
                    layout="vertical"
                    label={t('Image asset')}
                    htmlFor={`${editorId}-${section.id}-asset`}
                  >
                    <ContentMediaSelect
                      id={`${editorId}-${section.id}-asset`}
                      disabled={disabled}
                      value={section.assetId}
                      onChange={(assetId) => replace(index, { ...section, assetId: assetId ?? '' })}
                    />
                  </Form.Item>
                  <Form.Item
                    layout="vertical"
                    label={t('Image alternative text')}
                    htmlFor={`${editorId}-${section.id}-alt`}
                  >
                    <Input
                      id={`${editorId}-${section.id}-alt`}
                      disabled={disabled}
                      maxLength={300}
                      value={section.alt}
                      onChange={(event) => replace(index, { ...section, alt: event.target.value })}
                    />
                  </Form.Item>
                </div>
              ) : (
                <div className="space-y-3 [&_.ant-form-item]:!mb-0">
                  <Form.Item
                    layout="vertical"
                    label={t('Link label')}
                    htmlFor={`${editorId}-${section.id}-link-label`}
                  >
                    <Input
                      id={`${editorId}-${section.id}-link-label`}
                      disabled={disabled}
                      maxLength={120}
                      value={section.link.label}
                      onChange={(event) =>
                        replace(index, {
                          ...section,
                          link: { ...section.link, label: event.target.value },
                        })
                      }
                    />
                  </Form.Item>
                  <Form.Item
                    layout="vertical"
                    label={t('Destination type')}
                    htmlFor={`${editorId}-${section.id}-link-kind`}
                  >
                    <Select
                      id={`${editorId}-${section.id}-link-kind`}
                      disabled={disabled}
                      value={section.link.target.kind}
                      options={[
                        { label: t('Internal resource'), value: 'internal' },
                        { label: t('External HTTPS'), value: 'external' },
                      ]}
                      onChange={(kind: 'external' | 'internal') =>
                        replace(index, {
                          ...section,
                          link: {
                            ...section.link,
                            target:
                              kind === 'external'
                                ? { kind, url: '' }
                                : { kind, reference: { id: '', kind: 'page' } },
                          },
                        })
                      }
                    />
                  </Form.Item>
                  {section.link.target.kind === 'external' ? (
                    <Form.Item
                      layout="vertical"
                      label={t('HTTPS URL')}
                      htmlFor={`${editorId}-${section.id}-external`}
                    >
                      <Input
                        id={`${editorId}-${section.id}-external`}
                        disabled={disabled}
                        placeholder="https://example.com/path"
                        value={section.link.target.url}
                        onChange={(event) =>
                          replace(index, {
                            ...section,
                            link: {
                              ...section.link,
                              target: { kind: 'external', url: event.target.value },
                            },
                          })
                        }
                      />
                    </Form.Item>
                  ) : (
                    <ContentLinkTargetSelect
                      source={contentMode === 'policy' ? 'policy' : 'content'}
                      disabled={disabled}
                      value={section.link.target.reference}
                      onChange={(reference) =>
                        replace(index, {
                          ...section,
                          link: { ...section.link, target: { kind: 'internal', reference } },
                        })
                      }
                    />
                  )}
                  <Form.Item
                    layout="vertical"
                    label={t('Open behavior')}
                    htmlFor={`${editorId}-${section.id}-window`}
                  >
                    <Select
                      id={`${editorId}-${section.id}-window`}
                      disabled={disabled}
                      value={section.link.targetBehavior}
                      options={[
                        { label: t('Same window'), value: 'same-window' },
                        { label: t('New window'), value: 'new-window' },
                      ]}
                      onChange={(targetBehavior) =>
                        replace(index, {
                          ...section,
                          link: { ...section.link, targetBehavior },
                        })
                      }
                    />
                  </Form.Item>
                </div>
              )}
            </li>
          )
        })}
      </ol>
      {!disabled && (
        <Dropdown
          trigger={['click']}
          menu={{
            items: kinds.map((kind) => ({
              key: kind,
              label: t(sectionKindLabel[kind]),
              onClick: () => append(kind),
            })),
          }}
          disabled={value.length >= 40}
        >
          <Button type="dashed" icon={<PlusOutlined aria-hidden />} disabled={value.length >= 40}>
            {t('Add block')}
          </Button>
        </Dropdown>
      )}
    </div>
  )
}
