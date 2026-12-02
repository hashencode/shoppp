import {
  credentialFreeHttpsUrlSchema,
  publishableContentSectionSchema,
  type StorefrontResourceReference,
} from '@shoppp/contracts'
import { Form, Input, Modal, Select } from 'antd'
import React from 'react'
import { ContentLinkTargetSelect } from '../../shared/content/content-link-target-select'
import { ContentMediaSelect } from '../../shared/content/content-media-select'
import { useI18n } from '../../shared/contexts/i18n-context'
import type { ArticleMarkdownReference } from './article-markdown-document'

void React

type Fields = {
  label: string
  caption?: string
  assetId?: string
  destination: 'external' | 'internal'
  url?: string
  reference: StorefrontResourceReference
  behavior: 'same-window' | 'new-window'
}

export function ArticleReferenceDialog({
  kind,
  reference,
  label,
  onCancel,
  onApply,
}: {
  kind: ArticleMarkdownReference['kind']
  reference?: ArticleMarkdownReference
  label: string
  onCancel: () => void
  onApply: (reference: ArticleMarkdownReference) => void
}) {
  const { t } = useI18n()
  const [form] = Form.useForm<Fields>()
  const link = reference?.kind === 'link' ? reference.link : undefined
  const image = reference?.kind === 'image' ? reference : undefined
  const destination = Form.useWatch('destination', form) ?? link?.target.kind ?? 'external'

  function apply(values: Fields) {
    const id = reference?.id ?? 'section.' + crypto.randomUUID()
    let section: ArticleMarkdownReference
    if (kind === 'image') {
      const caption = values.caption?.trim()
      section = {
        kind,
        id,
        assetId: values.assetId!,
        alt: values.label.trim(),
        ...(caption ? { caption } : {}),
      }
    } else {
      const target =
        values.destination === 'internal'
          ? { kind: 'internal' as const, reference: values.reference }
          : { kind: 'external' as const, url: values.url!.trim() }
      section = {
        kind,
        id,
        link: { label: values.label.trim(), target, targetBehavior: values.behavior },
      }
    }
    const result = publishableContentSectionSchema.safeParse(section)
    if (!result.success) {
      const name =
        kind === 'image' ? 'caption' : values.destination === 'internal' ? 'reference' : 'url'
      form.setFields([
        {
          name,
          errors: [
            kind === 'image'
              ? t('Use plain text for the image caption.')
              : t('Choose a valid link destination.'),
          ],
        },
      ])
      return
    }
    if (result.data.kind === 'image' || result.data.kind === 'link') onApply(result.data)
  }

  return (
    <Modal
      open
      title={kind === 'image' ? t('Article image') : t('Article link')}
      okText={reference ? t('Apply') : t('Insert')}
      cancelText={t('Cancel')}
      onCancel={onCancel}
      onOk={() => form.submit()}
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={apply}
        initialValues={{
          label,
          caption: image?.caption,
          assetId: image?.assetId,
          destination: link?.target.kind ?? 'external',
          url: link?.target.kind === 'external' ? link.target.url : '',
          reference:
            link?.target.kind === 'internal' ? link.target.reference : { kind: 'page', id: '' },
          behavior: link?.targetBehavior ?? 'same-window',
        }}
      >
        {kind === 'image' && (
          <Form.Item
            name="assetId"
            label={t('Image')}
            rules={[{ required: true, message: t('Select an image') }]}
          >
            <ContentMediaSelect />
          </Form.Item>
        )}
        <Form.Item
          name="label"
          label={kind === 'image' ? t('Image description') : t('Link label')}
          rules={[{ required: true, whitespace: true, message: t('Enter the display text.') }]}
        >
          <Input maxLength={kind === 'image' ? 300 : 120} />
        </Form.Item>
        {kind === 'image' ? (
          <Form.Item label={t('Caption')} name="caption">
            <Input maxLength={500} />
          </Form.Item>
        ) : (
          <>
            <Form.Item label={t('Destination type')} name="destination">
              <Select
                options={[
                  { value: 'external', label: t('External HTTPS') },
                  { value: 'internal', label: t('Internal resource') },
                ]}
              />
            </Form.Item>
            {destination === 'external' ? (
              <Form.Item
                label={t('HTTPS URL')}
                name="url"
                rules={[
                  {
                    validator: (_, value?: string) =>
                      credentialFreeHttpsUrlSchema.safeParse(value?.trim()).success
                        ? Promise.resolve()
                        : Promise.reject(new Error(t('Enter a valid HTTPS link.'))),
                  },
                ]}
              >
                <Input placeholder="https://example.com" />
              </Form.Item>
            ) : (
              <Form.Item
                name="reference"
                rules={[
                  {
                    validator: (_, value?: StorefrontResourceReference) =>
                      value?.id
                        ? Promise.resolve()
                        : Promise.reject(new Error(t('Choose a link destination.'))),
                  },
                ]}
              >
                <DestinationField />
              </Form.Item>
            )}
            <Form.Item label={t('Open behavior')} name="behavior">
              <Select
                options={[
                  { value: 'same-window', label: t('Same window') },
                  { value: 'new-window', label: t('New window') },
                ]}
              />
            </Form.Item>
          </>
        )}
      </Form>
    </Modal>
  )
}

function DestinationField({
  value,
  onChange,
}: {
  value?: StorefrontResourceReference
  onChange?: (next: StorefrontResourceReference) => void
}) {
  return (
    <ContentLinkTargetSelect
      disabled={false}
      source="content"
      value={value ?? { kind: 'page', id: '' }}
      onChange={(next) => onChange?.(next)}
    />
  )
}
