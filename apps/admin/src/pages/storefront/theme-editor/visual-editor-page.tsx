import { localizeThemeError } from '../theme-feedback'
import React, { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import {
  App,
  Alert,
  Button,
  Drawer,
  Popover,
  Segmented,
  Select,
  Space,
  Spin,
  Tabs,
  Tag,
  Tooltip,
} from 'antd'
import {
  ArrowLeftOutlined,
  DesktopOutlined,
  DownOutlined,
  EllipsisOutlined,
  MobileOutlined,
  RedoOutlined,
  TabletOutlined,
  UndoOutlined,
} from '@ant-design/icons'
import { themePackageSchema, type ThemePackage } from '@shoppp/contracts'
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { hasPermission } from '../../../infrastructure/auth/permissions'
import { useAuth } from '../../../infrastructure/auth/use-auth'
import { storeIdentityRefreshChannel } from '../../../services/platform/api'
import { useListRefreshChannel } from '../../../shared/template-kit/hooks/use-list-refresh-channel'
import { useI18n } from '../../../shared/contexts/i18n-context'
import {
  fetchStorefrontEditorDefinition,
  fetchFashionStagingOperatorRun,
  type FashionStagingOperatorRun,
  fetchStorefrontExperienceDraft,
  updateStorefrontExperienceDraft,
  createStorefrontExperienceSuccessor,
  type StorefrontExperienceDraft,
} from '../../../services/storefront/api'
import { EditorSession } from './editor-session'
import { EditorPreviewPane, type EditorStore } from './preview-pane'
import { VersionHistory } from './version-history'
import { usePublicationStatus } from './use-publication-status'
import { EditorReviewPanel } from './review-panel'
import { ThemeStyleSettings, WorkspaceInspector } from './workspace-inspector'
import { SectionPicker } from './section-picker'
import { SectionTree } from './section-tree'
import { isContentGroup } from './settings-inspector'
import { DraftLibraryActions } from './draft-library-actions'
import { useEditorSources } from './use-editor-sources'
import './workspace.css'
import { editorInstanceName, editorPageLabels } from './editor-labels'

void React
const newId = () => `instance-${crypto.randomUUID()}`

export const VisualThemeEditorPage = () => {
  const { draftId = '' } = useParams(),
    navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const guideSearch = searchParams.get('from') === 'setup-guide' ? '?from=setup-guide' : ''
  const { t, locale } = useI18n(),
    { modal, message } = App.useApp(),
    { accountName, role, permissions, principalKind } = useAuth()
  const canManage = hasPermission(role, 'themes.write', permissions)
  const canPreview =
    hasPermission(role, 'themes.preview', permissions) &&
    hasPermission(role, 'catalog.read', permissions) &&
    hasPermission(role, 'settings.read', permissions)
  const canPrepare =
    canPreview &&
    ['catalog.publish', 'identity.read', 'policies.read', 'content.read', 'navigation.read'].every(
      (permission) => hasPermission(role, permission as 'catalog.publish', permissions)
    )
  const [loaded, setLoaded] = useState<{
    draft: StorefrontExperienceDraft
    package: ThemePackage
    session: EditorSession
    operatorRun: FashionStagingOperatorRun | null
    writable?: boolean
  } | null>(null)
  const canWrite = canManage && loaded?.writable !== false
  const [loading, setLoading] = useState(true),
    [error, setError] = useState<unknown>(null)
  const [saving, setSaving] = useState(false),
    [conflict, setConflict] = useState(false)
  const [templateId, setTemplateId] = useState(''),
    [selection, setSelection] = useState('')
  const [path, setPath] = useState('/'),
    [device, setDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop')
  const [mode, setMode] = useState<'inspect' | 'browse'>('inspect')
  const [pagePickerOpen, setPagePickerOpen] = useState(false)
  const [expandedSections, setExpandedSections] = useState<React.Key[]>()
  const [tab, setTab] = useState('sections')
  const [drawer, setDrawer] = useState<'manage' | 'publish' | 'history' | null>(null)
  const [, redraw] = useReducer((value) => value + 1, 0)
  const generation = useRef<symbol | null>(null),
    saveLock = useRef(false)
  const session = loaded?.session,
    current = useRef(loaded)
  useLayoutEffect(() => {
    current.current = loaded
  })
  const runBound = Boolean(
    loaded?.operatorRun && ['awaiting_operator', 'approved'].includes(loaded.operatorRun.status)
  )
  const storeScope = JSON.stringify([draftId, accountName, role, permissions])
  const [storeResult, setStoreResult] = useState<{ scope: string; data: EditorStore } | null>(null)
  const store = canPreview && storeResult?.scope === storeScope ? storeResult.data : undefined
  const resources = store?.resources ?? []
  const [storeRefresh, setStoreRefresh] = useState(0)
  const refreshStore = useCallback(() => {
    setStoreResult(null)
    setStoreRefresh((value) => value + 1)
  }, [setStoreResult, setStoreRefresh])
  useListRefreshChannel({
    ...storeIdentityRefreshChannel,
    onRefresh:
      canPreview && hasPermission(role, 'identity.read', permissions) ? refreshStore : undefined,
  })
  const [publishing, setPublishing] = useState(false)
  const publishScope = JSON.stringify([storeScope, loaded?.draft.version])
  const publication = usePublicationStatus(
    draftId,
    publishScope,
    principalKind === 'human' && loaded?.draft.id === draftId
  )
  const [requestedScope, setRequestedScope] = useState('')
  const [formalScope, setFormalScope] = useState('')
  const openDrawer = (next: 'publish' | 'manage') => {
    if (next === 'publish') {
      setFormalScope(storeScope)
      if (!session?.dirty) setRequestedScope(publishScope)
      if (principalKind === 'human') void publication.refresh()
    }
    setDrawer(next)
  }
  const { releases, releaseId, sourcesLoaded, preparing, sourceError, prepare, retry } =
    useEditorSources({
      draftId,
      savedReleaseId:
        loaded?.draft.id === draftId
          ? loaded.operatorRun &&
            ['awaiting_operator', 'approved'].includes(loaded.operatorRun.status)
            ? loaded.operatorRun.catalogReleaseId
            : loaded.draft.validations.find(
                (validation) => validation.status === 'valid' && validation.catalogReleaseId
              )?.catalogReleaseId
          : undefined,
      canPreview:
        canPreview &&
        (formalScope === storeScope ||
          Boolean(
            loaded?.draft.id === draftId &&
            loaded.draft.validations.some(
              (item) => item.draftVersion === loaded.draft.version && item.catalogReleaseId
            )
          )),
      canPrepare: canPrepare && !runBound,
    })
  const dirty = Boolean(session?.dirty)
  const blocker = useBlocker(dirty)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    const confirmation = modal.confirm({
      title: t('Discard unsaved design changes?'),
      okText: t('Discard'),
      cancelText: t('Keep editing'),
      onOk: () => blocker.proceed(),
      onCancel: () => blocker.reset(),
    })
    return () => confirmation.destroy()
  }, [blocker, modal, t])
  useEffect(() => {
    const prevent = (event: BeforeUnloadEvent) => {
      if (current.current?.session.dirty) event.preventDefault()
    }
    window.addEventListener('beforeunload', prevent)
    return () => window.removeEventListener('beforeunload', prevent)
  }, [])
  const load = useCallback(async () => {
    const request = Symbol()
    generation.current = request
    setLoading(true)
    setError(null)
    try {
      const [result, operatorRun] = await Promise.all([
        fetchStorefrontEditorDefinition(draftId),
        fetchFashionStagingOperatorRun(draftId),
      ])
      if (request !== generation.current) return
      const preset = result.package.presets.find(({ id }) => id === result.draft.presetId)
      if (!preset) throw new Error('The saved theme preset is unavailable.')
      const session = new EditorSession(result.draft, preset.templates)
      setLoaded({ ...result, session, operatorRun })
      setExpandedSections(undefined)
      setTemplateId(preset.templates[0]!.id)
      setSelection('')
      setTab('sections')
      setPagePickerOpen(false)
      setMode('inspect')
      setDrawer(null)
      setPath('/')
      setConflict(false)
    } catch (cause) {
      if (request === generation.current) setError(cause)
    } finally {
      if (request === generation.current) setLoading(false)
    }
  }, [draftId])
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => {
      clearTimeout(timer)
      generation.current = null
    }
  }, [load])
  const template = session?.document.templates.find(({ id }) => id === templateId)
  const selectedRelease = releases.find(({ id }) => id === releaseId)
  const invalid =
    loaded && session
      ? themePackageSchema.safeParse({
          ...loaded.package,
          presets: [
            {
              ...loaded.package.presets.find(({ id }) => id === session.presetId),
              templates: session.document.templates,
            },
          ],
        })
      : null
  const change = (action: (session: EditorSession) => void) => {
    if (!canWrite || !session) return
    try {
      action(session)
      redraw()
    } catch (cause) {
      void message.error(
        cause instanceof Error ? t(cause.message) : t('The design could not be changed.')
      )
    }
  }
  const save = async () => {
    if (
      !loaded ||
      !canWrite ||
      saveLock.current ||
      !session?.dirty ||
      conflict ||
      !invalid?.success
    )
      return
    saveLock.current = true
    setSaving(true)
    setError(null)
    const request = generation.current
    try {
      const captured = session.captureSave()
      const result = await updateStorefrontExperienceDraft(
        { ...loaded.draft, version: captured.payload.expectedVersion },
        captured.payload.overrides,
        '',
        captured.payload.bindings
      )
      if (request !== generation.current || current.current?.session !== session) return
      session.acknowledgeSave(captured, result.version)
      setLoaded({ ...loaded, draft: result })
      redraw()
      void message.success(t('Design saved'))
      return result
    } catch (cause) {
      if (request !== generation.current) return
      setError(cause)
      if (typeof cause === 'object' && cause && 'status' in cause && cause.status === 409)
        setConflict(true)
    } finally {
      saveLock.current = false
      setSaving(false)
    }
  }
  const previewPageType = (path: string) => {
    if (path === '/') return 'home'
    if (path.startsWith('/cart')) return 'cart'
    if (path.startsWith('/checkout')) return 'checkout'
    const kind = resources.find((resource) => resource.path === path)?.kind
    if (kind === 'product' || path === '/product' || path.startsWith('/products/')) return 'product'
    if (
      kind === 'collection' ||
      path === '/collections' ||
      path.startsWith('/shop') ||
      path.startsWith('/search')
    )
      return 'collection'
    return 'content'
  }
  const pageResources = (pageType: string) =>
    resources.filter(
      ({ kind }) =>
        kind === pageType || (pageType === 'content' && (kind === 'page' || kind === 'article'))
    )
  const chooseTemplate = (id: string) => {
    const next = session?.document.templates.find((item) => item.id === id)
    if (!next) return
    const objects = pageResources(next.pageType)
    setExpandedSections(undefined)
    setTemplateId(id)
    setSelection('')
    setPath(
      objects[0]?.path ??
        (next.pageType === 'home'
          ? '/'
          : next.pageType === 'collection'
            ? '/shop'
            : `/${next.pageType}`)
    )
    if (!canPreview || !objects.length) setPagePickerOpen(false)
  }
  const shortcut = (event: KeyboardEvent) => {
    if (
      !(event.ctrlKey || event.metaKey) ||
      event.altKey ||
      event.defaultPrevented ||
      event.isComposing ||
      !session ||
      loading ||
      loaded?.draft.id !== draftId ||
      drawer ||
      blocker.state === 'blocked'
    )
      return
    const target = event.target as HTMLElement | null
    if (target?.closest?.('[role="dialog"]')) return
    const key = event.key.toLowerCase()
    if (key === 's' && !event.shiftKey) {
      event.preventDefault()
      if (!event.repeat) void save()
    } else if (canWrite && (key === 'z' || (key === 'y' && !event.shiftKey))) {
      if (target?.closest?.('input, textarea, [contenteditable="true"]')) return
      event.preventDefault()
      if (key === 'y' || event.shiftKey) change((session) => session.redo())
      else change((session) => session.undo())
    }
  }
  const shortcutRef = useRef(shortcut)
  useLayoutEffect(() => {
    shortcutRef.current = shortcut
  })
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => shortcutRef.current(event)
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])
  const selectedSection = template?.sections.find(
    (section) => section.id === selection || section.blocks.some(({ id }) => id === selection)
  )
  const inspecting =
    !loading &&
    loaded?.draft.id === draftId &&
    Boolean(template && (selectedSection || selection === '__header'))
  const back = (
    <h1>
      <Tooltip
        title={inspecting ? undefined : t('Back to theme library')}
        trigger={['hover', 'focus']}
      >
        <Button
          className="theme-editor-back"
          type="text"
          icon={<ArrowLeftOutlined aria-hidden />}
          onClick={() => {
            if (inspecting) {
              setSelection('')
            } else {
              navigate(`/storefront/themes${guideSearch}`)
            }
          }}
        >
          {t(inspecting ? 'Back to section list' : 'Storefront design')}
        </Button>
      </Tooltip>
    </h1>
  )
  if (loading || !loaded || loaded.draft.id !== draftId || !session || !template)
    return (
      <div className="theme-editor-page">
        <header className="theme-editor-topbar">
          <div className="theme-editor-name">{back}</div>
        </header>
        <main className="theme-editor-load">
          {loading || !error ? (
            <Spin />
          ) : (
            <Alert
              type="error"
              title={t('The design could not be loaded.')}
              description={localizeThemeError(error, t)}
              action={<Button onClick={() => void load()}>{t('Retry')}</Button>}
            />
          )}
        </main>
      </div>
    )
  const issues = invalid && !invalid.success ? invalid.error.issues : []
  const previewOptions = pageResources(template.pageType).map(({ label, path }) => ({
    label,
    value: path,
  }))
  if (template.pageType === 'collection' && previewOptions.length)
    previewOptions.unshift({ label: t('Shop'), value: '/shop' })
  const objectName = previewOptions.find((option) => option.value === path)?.label
  const pageName = [t(editorPageLabels[template.pageType]), objectName].filter(Boolean).join(' · ')
  const expanded = expandedSections ?? template.sections.slice(0, 1).map((item) => item.id)
  const inspect = (
    id: string,
    origin: 'sections' | 'preview',
    page = session.document.templates.find((item) => item.id === templateId) ?? template
  ) => {
    setPagePickerOpen(false)
    setMode('inspect')
    setTab('sections')
    const group = page.sections.find((item) => item.id === id && isContentGroup(item.type))
    const keys =
      page.id === template.id ? expanded : page.sections.slice(0, 1).map((item) => item.id)
    if (group) {
      setSelection('')
      setExpandedSections(
        origin === 'sections' && keys.includes(id)
          ? keys.filter((key) => key !== id)
          : [...new Set([...keys, id])]
      )
    } else {
      const parent = page.sections.find((item) => item.blocks.some((block) => block.id === id))
      if (parent && !keys.includes(parent.id)) setExpandedSections([...keys, parent.id])
      setSelection(id)
    }
  }
  const findIssueTarget = (path: string) => {
    for (const page of session.document.templates) {
      const instance = page.sections
        .flatMap((section) => [section, ...section.blocks])
        .find(({ id }) => path === id || path.startsWith(id + '.'))
      if (instance) return { page, instance }
    }
  }
  return (
    <div className="theme-editor-page">
      <header className="theme-editor-topbar">
        <div className="theme-editor-name">
          {back}
          {!canWrite && <Tag>{t('Read only')}</Tag>}
          {(dirty ||
            publishing ||
            (publication.context &&
              !publication.error &&
              ['none', 'verified'].includes(publication.context.active.verification))) && (
            <Tag color={!dirty && !publishing && publication.online ? 'success' : undefined}>
              {t(
                dirty
                  ? 'Unsaved'
                  : publishing
                    ? 'Publishing'
                    : publication.online
                      ? 'Published'
                      : 'Saved, unpublished'
              )}
            </Tag>
          )}
        </div>
        <div className="theme-editor-view-controls">
          <Popover
            trigger="click"
            placement="bottom"
            open={pagePickerOpen}
            onOpenChange={setPagePickerOpen}
            content={
              <div className="theme-editor-page-picker">
                <label htmlFor="editor-page-template">{t('Page template')}</label>
                <Select
                  id="editor-page-template"
                  value={templateId}
                  options={session.document.templates.map((item) => ({
                    label: t(editorPageLabels[item.pageType]),
                    value: item.id,
                  }))}
                  onChange={chooseTemplate}
                />
                {canPreview && previewOptions.length > 0 && (
                  <>
                    <label htmlFor="editor-preview-object">{t('Preview object')}</label>
                    <Select
                      id="editor-preview-object"
                      value={objectName ? path : undefined}
                      placeholder={t('Choose a preview object')}
                      showSearch={{ optionFilterProp: 'label' }}
                      options={previewOptions}
                      onSelect={(next) => {
                        setPath(next)
                        setSelection('')
                        setPagePickerOpen(false)
                      }}
                    />
                  </>
                )}
              </div>
            }
          >
            <Button
              className="theme-editor-page-trigger"
              aria-expanded={pagePickerOpen}
              title={pageName}
            >
              <span>{pageName}</span>
              <DownOutlined aria-hidden />
            </Button>
          </Popover>
          {canPreview && (
            <Segmented<typeof mode>
              aria-label={t('Preview mode')}
              value={mode}
              options={[
                { value: 'inspect', label: t(canWrite ? 'Edit content' : 'Inspect') },
                { value: 'browse', label: t('Browse store') },
              ]}
              onChange={(next) => {
                setMode(next)
                setSelection('')
              }}
            />
          )}
          <Segmented
            aria-label={t('Preview device')}
            value={device}
            onChange={setDevice}
            options={[
              {
                value: 'desktop',
                label: (
                  <span title={t('Desktop')}>
                    <DesktopOutlined aria-hidden />
                    <span className="sr-only">{t('Desktop')}</span>
                  </span>
                ),
              },
              {
                value: 'tablet',
                label: (
                  <span title={t('Tablet')}>
                    <TabletOutlined aria-hidden />
                    <span className="sr-only">{t('Tablet')}</span>
                  </span>
                ),
              },
              {
                value: 'mobile',
                label: (
                  <span title={t('Mobile')}>
                    <MobileOutlined aria-hidden />
                    <span className="sr-only">{t('Mobile')}</span>
                  </span>
                ),
              },
            ]}
          />
        </div>
        <div className="theme-editor-actions">
          <Button
            icon={<UndoOutlined aria-hidden />}
            disabled={!canWrite || !session.canUndo}
            onClick={() => change((session) => session.undo())}
          >
            {t('Undo')}
          </Button>
          <Button
            icon={<RedoOutlined aria-hidden />}
            disabled={!canWrite || !session.canRedo}
            onClick={() => change((session) => session.redo())}
          >
            {t('Redo')}
          </Button>
          <Button
            aria-label={t('Save design')}
            loading={saving}
            disabled={!canWrite || !dirty || conflict || issues.length > 0}
            onClick={() => void save()}
          >
            {t('Save')}
          </Button>
          <Button type="primary" onClick={() => openDrawer('publish')}>
            {t(
              hasPermission(role, 'themes.publish', permissions) ? 'Publish' : 'Review and publish'
            )}
          </Button>
          <Tooltip title={t('Design options')}>
            <Button
              type="text"
              aria-label={t('Design options')}
              icon={<EllipsisOutlined aria-hidden />}
              onClick={() => openDrawer('manage')}
            />
          </Tooltip>
        </div>
      </header>
      <Drawer
        title={
          loaded.draft.name
            ? t('Design options · {name}', { name: loaded.draft.name })
            : t('Design options')
        }
        open={drawer === 'manage'}
        onClose={() => setDrawer(null)}
        size={720}
      >
        <div className="space-y-4">
          {principalKind === 'human' && (
            <Button
              onClick={() => {
                setDrawer('history')
                void publication.refresh()
              }}
            >
              {t('Version history')}
            </Button>
          )}
          {canManage ? (
            <DraftLibraryActions
              draft={loaded.draft}
              dirty={dirty}
              disabled={saving}
              saveFirst={save}
              onUpdated={async (kind) => {
                if (kind === 'remove') {
                  session.discardDirtyMarker()
                  navigate(`/storefront/themes${guideSearch}`)
                  return
                }
                if (kind === 'copy') return
                try {
                  const draft = await fetchStorefrontExperienceDraft(loaded.draft.id)
                  if (current.current?.session === session) {
                    session.acknowledgeMetadata(draft.version)
                    setLoaded({ ...loaded, draft })
                  }
                } catch (cause) {
                  setError(cause)
                }
              }}
            />
          ) : null}
          <Space wrap>
            <Link to="/catalog/products" target="_blank" rel="noopener">
              {t('Manage products')}
            </Link>
            <Link to="/content/pages" target="_blank" rel="noopener">
              {t('Manage content')}
            </Link>
            <Link to="/storefront/navigation" target="_blank" rel="noopener">
              {t('Manage navigation')}
            </Link>
          </Space>
        </div>
      </Drawer>
      <VersionHistory
        key={storeScope}
        open={drawer === 'history'}
        onClose={() => setDrawer(null)}
        status={publication}
        canRestore={
          principalKind === 'human' &&
          hasPermission(role, 'themes.publish', permissions) &&
          !dirty &&
          !saving
        }
        onSubmitted={(item) => {
          publication.track(item.id)
          void message.info(t('Version restoration submitted'))
        }}
      />
      <EditorReviewPanel
        key={JSON.stringify([storeScope, loaded.draft.version, releaseId])}
        open={drawer === 'publish'}
        requested={requestedScope === publishScope}
        onClose={() => {
          if (!dirty) setRequestedScope(publishScope)
          setDrawer(null)
        }}
        draft={loaded.draft}
        releaseId={releaseId}
        dirty={dirty || saving}
        canWrite={canWrite}
        canPreview={canPreview}
        canSave={canWrite && !saving && !conflict && !issues.length}
        saveError={error ? localizeThemeError(error, t) : undefined}
        save={save}
        publication={publication}
        onWorking={setPublishing}
        sourcesLoaded={sourcesLoaded}
        sourceError={sourceError}
        retrySource={retry}
        sourceReady={Boolean(selectedRelease) && !preparing && !sourceError}
        onPrepare={canPrepare && !runBound ? prepare : undefined}
        sampleWarning={
          canWrite &&
          session.document.bindings.some(({ kind }) => kind === 'fixture') && (
            <Alert
              type="warning"
              title={t('Remove sample content before publishing this draft.')}
              action={
                <Button
                  onClick={() => {
                    change((session) =>
                      session.change((doc) => {
                        doc.bindings = doc.bindings.filter(({ kind }) => kind !== 'fixture')
                      })
                    )
                    setDrawer(null)
                  }}
                >
                  {t('Remove sample content')}
                </Button>
              }
            />
          )
        }
        missingReferenceLabel={(path) => {
          const target = findIssueTarget(path)
          if (!target) return
          const { instance } = target
          const registry = loaded.package.manifest.componentRegistry
          const definition = [...registry.sections, ...registry.blocks].find(
            ({ type }) => type === instance.type
          )
          const field = definition?.settings.find(({ id }) => path === instance.id + '.' + id)
          if (!field?.label) return
          return t('Choose {field} for {section}', {
            field: t(field.label),
            section: instance.editorName ?? t(editorInstanceName(instance)),
          })
        }}
        onSelect={(path) => {
          const target = findIssueTarget(path)
          if (!target) return
          setDrawer(null)
          chooseTemplate(target.page.id)
          inspect(target.instance.id, 'sections', target.page)
        }}
      />
      {error ? (
        <Alert
          type="error"
          title={t('The design could not be saved.')}
          description={localizeThemeError(error, t)}
          action={
            conflict ? (
              <Space wrap>
                <Button
                  onClick={() =>
                    modal.confirm({ title: t('Discard unsaved design changes?'), onOk: load })
                  }
                >
                  {t('Reload')}
                </Button>
                <Button
                  disabled={saving || !canWrite}
                  onClick={() =>
                    void (async () => {
                      if (saveLock.current) return
                      saveLock.current = true
                      setSaving(true)
                      try {
                        const captured = session.captureSave()
                        const successor = await createStorefrontExperienceSuccessor(
                          await fetchStorefrontExperienceDraft(loaded.draft.id),
                          captured.payload.overrides,
                          '',
                          captured.payload.bindings
                        )
                        if (session.revision === captured.revision) {
                          session.discardDirtyMarker(captured.document)
                          navigate(`/storefront/editor/${successor.id}${guideSearch}`)
                        } else
                          void message.success(
                            <Link
                              to={`/storefront/editor/${successor.id}`}
                              target="_blank"
                              rel="noopener"
                            >
                              {t('Open recovery draft')}
                            </Link>
                          )
                      } catch (cause) {
                        setError(cause)
                      } finally {
                        saveLock.current = false
                        setSaving(false)
                      }
                    })()
                  }
                >
                  {t('Recover as a new draft')}
                </Button>
              </Space>
            ) : (
              <Button onClick={() => void save()}>{t('Retry')}</Button>
            )
          }
        />
      ) : null}
      {issues.length ? (
        <Alert
          type="warning"
          title={t('Complete the highlighted design settings.')}
          description={issues.map((issue) => issue.message).join(' ')}
        />
      ) : null}
      <div className="theme-editor-workspace">
        {inspecting ? (
          <WorkspaceInspector
            key={selection}
            session={session}
            themePackage={loaded.package}
            template={template}
            templateId={templateId}
            selectedSection={selectedSection}
            previewPath={path}
            onLibraryImageChange={refreshStore}
            selection={selection}
            canWrite={canWrite}
            storeLoaded={Boolean(store)}
            showStoreDetailsLink={
              store?.hasStoreIdentity === false &&
              hasPermission(role, 'identity.read', permissions) &&
              hasPermission(role, 'identity.write', permissions)
            }
            menus={store?.menus}
            resources={resources}
            issues={issues}
            change={change}
          />
        ) : (
          <aside className="theme-editor-structure">
            <Tabs
              activeKey={tab}
              onChange={setTab}
              items={[
                {
                  key: 'sections',
                  label: t('Sections'),
                  children: (
                    <>
                      <SectionTree
                        template={template}
                        themePackage={loaded.package}
                        session={session}
                        canWrite={canWrite}
                        expandedKeys={expanded}
                        onExpand={setExpandedSections}
                        onInspect={(id) => inspect(id, 'sections')}
                        change={change}
                      />
                      <Space orientation="vertical" className="mt-3 w-full">
                        <Button
                          block
                          onClick={() => {
                            inspect('__header', 'sections')
                          }}
                        >
                          {t('Header and footer')}
                        </Button>
                        {canWrite && session.schemaVersion >= 4 && (
                          <SectionPicker
                            template={template}
                            registry={loaded.package.manifest.componentRegistry}
                            preset={session.preset}
                            onAdd={(source) =>
                              change((session) => {
                                const id = newId()
                                session.change((doc) => {
                                  const section = structuredClone(source)
                                  section.id = id
                                  section.required = false
                                  section.visible = true
                                  section.blocks = section.blocks.map((block) => ({
                                    ...block,
                                    id: newId(),
                                  }))
                                  doc.templates
                                    .find((page) => page.id === templateId)!
                                    .sections.push(section)
                                })
                                inspect(id, 'sections')
                              })
                            }
                          />
                        )}
                      </Space>
                    </>
                  ),
                },
                {
                  key: 'styles',
                  label: t('Theme styles'),
                  children: (
                    <ThemeStyleSettings
                      session={session}
                      template={template}
                      canWrite={canWrite}
                      change={change}
                    />
                  ),
                },
              ]}
            />
          </aside>
        )}
        <main className="theme-editor-preview">
          {canPreview ? (
            <EditorPreviewPane
              key={`${storeScope}:${locale}:${canWrite}:${storeRefresh}`}
              draftId={draftId}
              editable={canWrite}
              onStore={(data) => setStoreResult(data ? { scope: storeScope, data } : null)}
              revision={session.revision}
              document={session.document}
              templateId={templateId}
              selectedId={selection === '__header' ? 'shared-header' : selection}
              path={path}
              mode={mode}
              width={device === 'mobile' ? 390 : device === 'tablet' ? 768 : '100%'}
              onShortcut={shortcut}
              onSelect={(id) => {
                inspect(
                  id === 'shared-header' || id === 'shared-footer' ? '__header' : id,
                  'preview'
                )
              }}
              onNavigate={(next) => {
                setPagePickerOpen(false)
                setPath(next)
                const pageType = previewPageType(next)
                const target = session.document.templates.find(
                  ({ pageType: type }) => type === pageType
                )
                if (target && templateId !== target.id) {
                  setExpandedSections(undefined)
                  setTemplateId(target.id)
                  setSelection('')
                }
              }}
            />
          ) : (
            <Alert type="info" title={t('Your role cannot open a store preview.')} />
          )}
        </main>
      </div>
    </div>
  )
}
