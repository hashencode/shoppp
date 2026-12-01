import { Form, Input } from 'antd'
import React from 'react'
import { useI18n } from '../../shared/contexts/i18n-context'

void React

export function ProductIdentityFields({
  onNameBlur,
  slugReadonly = false,
}: {
  onNameBlur?: (name: string) => void
  slugReadonly?: boolean
}) {
  const { t } = useI18n()
  return (
    <>
      <Form.Item
        label={t('Name')}
        name="name"
        rules={[{ required: true, whitespace: true, max: 200 }]}
      >
        <Input maxLength={200} onBlur={(event) => onNameBlur?.(event.target.value)} />
      </Form.Item>
      <Form.Item
        label={t('URL suffix')}
        name="slug"
        rules={
          slugReadonly
            ? []
            : [
                { required: true },
                {
                  pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
                  message: t('Use lowercase URL-safe text.'),
                },
              ]
        }
      >
        <Input readOnly={slugReadonly} />
      </Form.Item>
      <Form.Item
        label={t('Description')}
        name="description"
        rules={[{ required: true, whitespace: true, max: 20_000 }]}
      >
        <Input.TextArea maxLength={20_000} rows={5} />
      </Form.Item>
    </>
  )
}

export function ProductSeoFields() {
  const { t } = useI18n()
  return (
    <>
      <Form.Item
        label={t('SEO title')}
        name="seoTitle"
        rules={[{ required: true, whitespace: true, max: 70 }]}
      >
        <Input maxLength={70} />
      </Form.Item>
      <Form.Item
        label={t('SEO description')}
        name="seoDescription"
        rules={[{ required: true, whitespace: true, max: 320 }]}
      >
        <Input.TextArea maxLength={320} rows={3} />
      </Form.Item>
    </>
  )
}
