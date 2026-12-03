import React from 'react'
import { Link } from 'react-router-dom'
import { Button, ColorPicker, Form, Select, Space, Typography } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import type { PageTemplate, ThemePackage } from '@shoppp/contracts'
import { useI18n } from '../../../shared/contexts/i18n-context'
import type { StorefrontCatalogRelease } from '../../../services/storefront/api'
import type { StorefrontEditorResource } from '../storefront-link-editor'
import { EditorSession } from './editor-session'
import { SettingsInspector } from './settings-inspector'
import { editorBlockTitle, editorInstanceName } from './editor-labels'

void React
const shellSetting = (id: string) => /^(header-|footer-|identity-logo-|announcement)/.test(id)
type Props = {
  session: EditorSession
  themePackage: ThemePackage
  template: PageTemplate
  templateId: string
  selectedSection?: PageTemplate['sections'][number]
  selection: string
  previewPath: string
  onLibraryImageChange: () => void
  canWrite: boolean
  storeLoaded: boolean
  showStoreDetailsLink: boolean
  menus: StorefrontCatalogRelease['menus']
  resources: StorefrontEditorResource[]
  issues: Array<{ path: PropertyKey[]; message: string }>
  change: (action: (session: EditorSession) => void) => void
}
export function ThemeStyleSettings({
  session,
  template,
  canWrite,
  change,
}: Pick<Props, 'session' | 'template' | 'canWrite' | 'change'>) {
  const { t } = useI18n()
  const disabled = !canWrite || session.schemaVersion < 4
  const accent = template.styles?.accent
  const hasCustomAccent = session.document.templates.some(
    (item) =>
      item.styles?.accent !== session.preset.find(({ id }) => id === item.id)?.styles?.accent
  )
  type Styles = NonNullable<PageTemplate['styles']>
  function updateStyle<K extends 'accent' | 'font'>(key: K, value?: Styles[K]) {
    change((session) =>
      session.change((doc) => {
        for (const page of doc.templates) {
          const defaults = session.preset.find(({ id }) => id === page.id)?.styles
          const next = value ?? defaults?.[key]
          if (next !== undefined) {
            page.styles ??= {}
            page.styles[key] = next
          } else if (page.styles) {
            delete page.styles[key]
            if (!defaults && !Object.keys(page.styles).length) delete page.styles
          }
        }
      })
    )
  }
  return (
    <Form layout="vertical" component="div">
      <Form.Item label={t('Brand color')} htmlFor="editor-style-accent">
        <Space>
          <ColorPicker
            value={accent ?? null}
            disabled={disabled}
            disabledAlpha
            disabledFormat
            format="hex"
            presets={[
              {
                label: t('Brand color'),
                colors: ['#1B3250', '#232323', '#FFFFFF', '#526A50', '#AE6651', '#D39975'],
              },
            ]}
            onChangeComplete={(color) => updateStyle('accent', color.toHexString())}
          >
            <Button id="editor-style-accent" disabled={disabled} aria-label={t('Brand color')}>
              {accent && (
                <span
                  className="theme-editor-color-swatch"
                  style={{ '--theme-editor-accent': accent } as React.CSSProperties}
                />
              )}
              {accent ?? t('Theme default')}
            </Button>
          </ColorPicker>
          {hasCustomAccent && (
            <Button
              type="text"
              icon={<ReloadOutlined aria-hidden />}
              disabled={disabled}
              aria-label={t('Reset {label}', { label: t('Brand color') })}
              onClick={() => updateStyle('accent')}
            >
              {t('Reset')}
            </Button>
          )}
        </Space>
      </Form.Item>
      <Form.Item label={t('Font')} htmlFor="editor-style-font">
        <Select<'default' | 'figtree' | 'outfit'>
          id="editor-style-font"
          disabled={disabled}
          value={template.styles?.font ?? 'default'}
          options={[
            { label: t('Theme default'), value: 'default' },
            { label: 'Figtree', value: 'figtree' },
            { label: 'Outfit', value: 'outfit' },
          ]}
          onChange={(value) => updateStyle('font', value === 'default' ? undefined : value)}
        />
      </Form.Item>
    </Form>
  )
}

export const WorkspaceInspector = ({
  session,
  themePackage,
  template,
  templateId,
  selectedSection,
  previewPath,
  onLibraryImageChange,
  selection,
  canWrite,
  storeLoaded,
  showStoreDetailsLink,
  menus,
  resources,
  issues,
  change,
}: Props) => {
  const { t } = useI18n()
  const selectedBlock = selectedSection?.blocks.find(({ id }) => id === selection)
  const instance = selectedBlock ?? selectedSection
  const sectionDefinition = themePackage.manifest.componentRegistry.sections.find(
    ({ type }) => type === selectedSection?.type
  )
  const defaultSettings =
    selectedBlock &&
    session.preset
      .find(({ id }) => id === templateId)
      ?.sections.flatMap(({ blocks }) => blocks)
      .find(({ id }) => id === selectedBlock.id)?.settings
  const definition = selectedBlock
    ? themePackage.manifest.componentRegistry.blocks.find(({ type }) => type === selectedBlock.type)
    : sectionDefinition
  const definitions = definition?.settings.filter((setting) => !shellSetting(setting.id)) ?? []
  const fieldErrors = Object.fromEntries(
    issues.flatMap((issue) => {
      const templateIndex = Number(issue.path[3])
      const currentTemplate = session.document.templates[templateIndex]
      const sectionIndex = issue.path.indexOf('sections')
      const blockIndex = issue.path.indexOf('blocks')
      const errorSection =
        sectionIndex >= 0
          ? currentTemplate?.sections[Number(issue.path[sectionIndex + 1])]
          : undefined
      const errorInstance =
        blockIndex >= 0 ? errorSection?.blocks[Number(issue.path[blockIndex + 1])] : errorSection
      return ((selection === '__header' && issue.path.includes('shell')) ||
        errorInstance?.id === selection) &&
        issue.path.includes('settings')
        ? [[String(issue.path.at(-1)), issue.message]]
        : []
    })
  )

  return (
    <aside className="theme-editor-inspector">
      <div className="theme-editor-inspector-heading">
        <h2 className="theme-editor-panel-title">
          {selectedBlock?.type === 'fashion-store.hero-slide' && selectedSection
            ? editorBlockTitle(selectedBlock, selectedSection.blocks.indexOf(selectedBlock), t)
            : instance
              ? (instance.editorName ?? t(editorInstanceName(instance)))
              : t('Header and footer')}
        </h2>
      </div>
      {selection === '__header' && showStoreDetailsLink && (
        <Typography.Paragraph>
          {t('Store details are missing.')}{' '}
          <Link to="/settings/identity" target="_blank" rel="noopener">
            {t('Open store details')}
          </Link>
        </Typography.Paragraph>
      )}
      {selection === '__header' ? (
        template.shell ? (
          <SettingsInspector
            regionType={`${themePackage.manifest.id}.shell`}
            onLibraryImageChange={onLibraryImageChange}
            instanceId="shared-shell"
            menus={menus}
            onClear={(settingId) =>
              change((session) =>
                session.change((doc) => {
                  for (const template of doc.templates)
                    if (template.shell) delete template.shell.settings[settingId]
                })
              )
            }
            errors={fieldErrors}
            definitions={themePackage.manifest.shellSettings ?? []}
            settings={template.shell.settings}
            bindings={session.document.bindings}
            resources={resources}
            storeLoaded={storeLoaded}
            disabled={!canWrite}
            block={false}
            onChange={(settingId, value) =>
              change((session) =>
                session.change((doc) => {
                  for (const template of doc.templates)
                    if (template.shell) template.shell.settings[settingId] = value
                })
              )
            }
            onReference={() => undefined}
          />
        ) : (
          <Typography.Paragraph>
            {t('Upgrade this theme to edit shared header and footer presentation.')}
          </Typography.Paragraph>
        )
      ) : instance && definition ? (
        <>
          <SettingsInspector
            errors={fieldErrors}
            onClear={(settingId) =>
              change((session) =>
                session.change((doc) => {
                  const section = doc.templates
                    .find(({ id }) => id === templateId)!
                    .sections.find(
                      (section) =>
                        section.id === instance.id ||
                        section.blocks.some(({ id }) => id === instance.id)
                    )!
                  const target =
                    section.id === instance.id
                      ? section
                      : section.blocks.find(({ id }) => id === instance.id)!
                  delete target.settings[settingId]
                  doc.bindings = doc.bindings.filter(
                    (binding) =>
                      !(
                        binding.kind === 'catalog' &&
                        binding.instanceId === instance.id &&
                        binding.settingId === settingId
                      )
                  )
                })
              )
            }
            key={instance.id}
            regionType={instance.type}
            previewPath={previewPath}
            onLibraryImageChange={onLibraryImageChange}
            defaultSettings={defaultSettings}
            instanceId={instance.id}
            definitions={definitions}
            settings={instance.settings}
            bindings={session.document.bindings}
            resources={resources}
            storeLoaded={storeLoaded}
            disabled={!canWrite}
            block={Boolean(selectedBlock)}
            onChange={(settingId, value, group) =>
              change((session) =>
                session.setSetting(templateId, instance.id, settingId, value, group)
              )
            }
            onReference={(settingId, kind, id) =>
              change((session) =>
                session.change((doc) => {
                  doc.bindings = doc.bindings.filter(
                    (binding) =>
                      !(
                        binding.instanceId === instance.id &&
                        ((binding.kind === 'fixture' && id) ||
                          (binding.kind === 'catalog' && binding.settingId === settingId))
                      )
                  )
                  if (id)
                    doc.bindings.push({
                      id: `binding-${crypto.randomUUID()}`,
                      kind: 'catalog',
                      instanceId: instance.id,
                      settingId,
                      reference: { kind, id },
                    })
                })
              )
            }
          />
        </>
      ) : null}
    </aside>
  )
}
