import React, { useState } from 'react'
import { Button, Modal, Tabs } from 'antd'
import { LayoutOutlined, PlusOutlined } from '@ant-design/icons'
import { MAX_STOREFRONT_SECTIONS, type PageTemplate, type ThemePackage } from '@shoppp/contracts'
import { useI18n } from '../../../shared/contexts/i18n-context'
import { editorSectionTitle } from './editor-labels'

void React
type Section = PageTemplate['sections'][number]
const previewGroups: Record<string, string> = {
  'fashion-store-home-categories': 'Products and collections',
  'fashion-store-home-best-sellers': 'Products and collections',
  'fashion-store-home-featured-products': 'Products and collections',
  'fashion-store-home-collection': 'Products and collections',
  'fashion-store-home-product-merchandising': 'Products and collections',
  'fashion-store-home': 'Images and text',
  'fashion-store-home-promotion': 'Images and text',
  'fashion-store-home-magazine': 'Images and text',
  'fashion-store-home-marquee': 'Images and text',
  'fashion-store-home-brands': 'Store information',
  'fashion-store-home-services': 'Store information',
}

export function SectionPicker({
  template,
  preset,
  registry,
  onAdd,
}: {
  template: PageTemplate
  preset: PageTemplate[]
  registry: ThemePackage['manifest']['componentRegistry']
  onAdd: (source: Section) => void
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const available = registry.sections.filter(
    ({ type, authoring }) =>
      authoring?.pageTypes.includes(template.pageType) &&
      template.sections.filter((section) => section.type === type).length < authoring.maxInstances
  )
  const choices = preset
    .flatMap((page) => page.sections)
    .filter((source) => available.some(({ type }) => type === source.type))
  const categories = new Set([...Object.values(previewGroups), 'Other sections'])
  const groups = [...categories]
    .map((category) => ({
      category,
      items: choices.filter(
        (source) => (previewGroups[source.id] ?? 'Other sections') === category
      ),
    }))
    .filter(({ items }) => items.length)
  if (!groups.length || template.sections.length >= MAX_STOREFRONT_SECTIONS) return null
  return (
    <>
      <Button block icon={<PlusOutlined aria-hidden />} onClick={() => setOpen(true)}>
        {t('Add section')}
      </Button>
      <Modal
        title={t('Add section')}
        open={open}
        width={760}
        footer={null}
        destroyOnHidden
        onCancel={() => setOpen(false)}
      >
        <Tabs
          items={groups.map(({ category, items }) => ({
            key: category,
            label: t(category),
            children: (
              <div className="theme-editor-section-options">
                {items.map((source) => (
                  <button
                    type="button"
                    className="theme-editor-section-option"
                    key={source.id}
                    onClick={() => {
                      setOpen(false)
                      onAdd(source)
                    }}
                  >
                    {previewGroups[source.id] ? (
                      <img
                        alt=""
                        width={480}
                        height={216}
                        src={'/storefront-section-previews/' + source.id + '.webp'}
                      />
                    ) : (
                      <LayoutOutlined aria-hidden />
                    )}
                    <span>{editorSectionTitle(source, t)}</span>
                  </button>
                ))}
              </div>
            ),
          }))}
        />
      </Modal>
    </>
  )
}
