import { EditOutlined, ExportOutlined, PlusOutlined } from '@ant-design/icons'
import type { AdminStorefrontTheme } from '@shoppp/contracts'
import {
  Alert,
  Button,
  Card,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
  App,
} from 'antd'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { hasPermission } from '../../infrastructure/auth/permissions'
import {
  createStorefrontExperienceDraft,
  fetchStorefrontExperienceDrafts,
  fetchStorefrontThemes,
  fetchStorefrontLibraryHistory,
  type LibraryDraft,
  type StorefrontLibraryHistory,
} from '../../services/storefront/api'
import { QueryStateBlock } from '../../shared/components/query-state-block'
import { useI18n } from '../../shared/contexts/i18n-context'
import { CustomPageRecipe } from '../../shared/template-kit/recipes/custom-page-recipe'

import { localizeThemeError } from './theme-feedback'
import { useFormDialog } from '../../shared/hooks/use-form-dialog'
import { DraftLibraryActions } from './theme-editor/draft-library-actions'
import { ThemeUpgrade } from './theme-editor/upgrade-panel'

void React

type CreateValues = {
  name: string
  presetId: string
  themeKey: string
}

const themeName = (id: string) =>
  id === 'decor'
    ? 'Decor Store'
    : id
        .split('-')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ')

const themeKey = (theme: AdminStorefrontTheme) => `${theme.id}@${theme.themeVersion}`

export const ThemesPage = () => {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const guideSearch = searchParams.get('from') === 'setup-guide' ? '?from=setup-guide' : ''
  const { t, locale } = useI18n()
  const { permissions, role, principalKind } = useAuth()
  const canWrite = hasPermission(role, 'themes.write', permissions)
  const [themes, setThemes] = useState<AdminStorefrontTheme[]>([])
  const [drafts, setDrafts] = useState<LibraryDraft[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [online, setOnline] = useState<StorefrontLibraryHistory | null>(null)
  const [onlineError, setOnlineError] = useState(false)
  const loadId = useRef<symbol | null>(null)
  const pendingCreateRef = useRef<{ fingerprint: string; key: string } | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [form] = Form.useForm<CreateValues>()
  const createDialog = useFormDialog({
    open: createOpen,
    form,
    onClose: () => {
      pendingCreateRef.current = null
      setCreateOpen(false)
    },
  })
  const selectedThemeKey = Form.useWatch('themeKey', form)
  const selectedTheme = useMemo(
    () => themes.find((theme) => themeKey(theme) === selectedThemeKey),
    [selectedThemeKey, themes]
  )

  const layouts = useMemo(() => {
    const seen = new Set<string>()
    return (selectedTheme?.presetDefinitions ?? []).filter((preset) => {
      const layout = JSON.stringify(preset.templates)
      if (seen.has(layout)) return false
      seen.add(layout)
      return true
    })
  }, [selectedTheme])

  const load = useCallback(async () => {
    const id = Symbol()
    loadId.current = id
    setLoading(true)
    setError(null)
    setOnline(null)
    setOnlineError(false)
    if (principalKind === 'human') {
      void fetchStorefrontLibraryHistory()
        .then((result) => {
          if (loadId.current === id) setOnline(result)
        })
        .catch(() => {
          if (loadId.current === id) setOnlineError(true)
        })
    }
    try {
      const [availableThemes, availableDrafts] = await Promise.all([
        fetchStorefrontThemes(),
        fetchStorefrontExperienceDrafts(),
      ])
      if (loadId.current !== id) return
      setThemes(availableThemes)
      setDrafts(availableDrafts)
    } catch (cause) {
      if (loadId.current === id) setError(cause)
    } finally {
      if (loadId.current === id) setLoading(false)
    }
  }, [principalKind])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => {
      window.clearTimeout(timer)
      loadId.current = null
    }
  }, [load])

  const openCreate = (theme?: AdminStorefrontTheme) => {
    const initialTheme = theme ?? themes[0]
    form.setFieldsValue({
      name: t('My store design'),
      presetId: initialTheme?.presetDefinitions[0]?.id,
      themeKey: initialTheme ? themeKey(initialTheme) : undefined,
    })
    setCreateOpen(true)
  }

  const openDesign = (id: string) => navigate(`/storefront/editor/${id}${guideSearch}`)
  const live =
    online?.active.verification === 'verified' && online.active.publication?.receipt
      ? online.active.publication
      : null
  const unpublished = online?.active.verification === 'none'
  const unavailable = onlineError || (!!online && !unpublished && !live)
  const mainDraft = live
    ? drafts.find((d) => d.id === online?.activeDraftId)
    : unpublished
      ? drafts.find((d) => d.themeId === themes[0]?.id)
      : undefined
  const editId = live ? online?.activeDraftId : mainDraft?.id
  const mainThemeId = live?.identity.themeId ?? (unpublished ? themes[0]?.id : undefined)
  const date = (iso: string) =>
    new Date(iso).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })
  const canCreate = canWrite && themes.length > 0
  const mainTheme = themes.find((theme) => theme.id === mainThemeId)
  const createInMainCard = canCreate && !!mainTheme && !editId
  const designName = (draft: LibraryDraft) =>
    draft.name && draft.name !== draft.experienceId
      ? draft.name
      : t('{theme} design', { theme: themeName(draft.themeId) })
  const upgrade = (draft: LibraryDraft) => (
    <ThemeUpgrade
      key={draft.id + ':' + draft.version}
      draft={draft}
      catalogReleaseId={
        live && draft.id === online?.activeDraftId ? live.identity.catalogReleaseId : undefined
      }
      canWrite={canWrite}
      canApprove={hasPermission(role, 'themes.approve', permissions)}
      openDesign={openDesign}
    />
  )
  return (
    <CustomPageRecipe title={t('Store design')}>
      {loading ? (
        <QueryStateBlock state="loading" title={t('Loading storefront themes…')} />
      ) : error ? (
        <QueryStateBlock
          state="error"
          title={t('Storefront themes could not be loaded')}
          description={localizeThemeError(error, t)}
          primaryActionLabel={t('Reload')}
          onPrimaryAction={() => void load()}
        />
      ) : (
        <>
          {principalKind === 'human' && (
            <section aria-labelledby="current-theme-heading">
              <Typography.Title level={5} id="current-theme-heading">
                {t('Current theme')}
              </Typography.Title>
              <Card loading={!online && !onlineError}>
                {unavailable ? (
                  <Alert
                    type="warning"
                    showIcon
                    title={t('Online version could not be verified.')}
                    action={<Button onClick={() => void load()}>{t('Refresh status')}</Button>}
                  />
                ) : mainThemeId ? (
                  <div className="flex items-center gap-7">
                    {(online?.coverImage || mainThemeId === 'fashion-store') && (
                      <img
                        className="w-1/3 max-w-[420px] rounded-lg object-cover aspect-[20/9]"
                        src={
                          online?.coverImage ||
                          '/storefront-section-previews/fashion-store-home.webp'
                        }
                        alt={
                          online?.coverImage ? t('Published homepage image') : t('Theme preview')
                        }
                      />
                    )}
                    <div className="flex min-w-0 flex-col items-start gap-3">
                      <Space wrap>
                        <strong className="text-xl">{themeName(mainThemeId)}</strong>
                        <Tag color={live ? 'success' : undefined}>
                          {t(live ? 'Published' : 'Not published yet')}
                        </Tag>
                      </Space>
                      {mainDraft && <Typography.Text>{designName(mainDraft)}</Typography.Text>}
                      {live?.receipt && (
                        <Typography.Text type="secondary" className="block">
                          {t('Last published {date}', { date: date(live.receipt.observedAt) })}
                        </Typography.Text>
                      )}
                      <Space wrap>
                        {editId ? (
                          <Button
                            type="primary"
                            icon={<EditOutlined aria-hidden />}
                            onClick={() => openDesign(editId)}
                          >
                            {t(
                              canWrite && mainDraft?.writable !== false
                                ? 'Customize'
                                : 'View design'
                            )}
                          </Button>
                        ) : (
                          createInMainCard && (
                            <Button type="primary" onClick={() => openCreate(mainTheme)}>
                              {t('New design')}
                            </Button>
                          )
                        )}
                        {online?.storefrontOrigin && (
                          <Button
                            type="link"
                            href={online.storefrontOrigin}
                            target="_blank"
                            rel="noopener noreferrer"
                            icon={<ExportOutlined aria-hidden />}
                          >
                            {t('View store')}
                          </Button>
                        )}
                        {mainDraft && upgrade(mainDraft)}
                      </Space>
                    </div>
                  </div>
                ) : (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={t('No themes available')}
                  />
                )}
              </Card>
            </section>
          )}
          <section aria-labelledby="theme-drafts-heading">
            <div className="mb-3 flex items-center justify-between gap-4">
              <Typography.Title id="theme-drafts-heading" level={5} className="!mb-0">
                {t('Storefront designs')}
              </Typography.Title>
              {canCreate && !createInMainCard && (
                <Button icon={<PlusOutlined aria-hidden />} onClick={() => openCreate()}>
                  {t('New design')}
                </Button>
              )}
            </div>
            {drafts.length ? (
              <ul className="m-0 list-none space-y-3 p-0">
                {drafts.map((draft) => {
                  const source = live && draft.id === online?.activeDraftId
                  const published = source && draft.version === live.identity.experienceVersion
                  const name = designName(draft)
                  return (
                    <li key={draft.id}>
                      <Card size="small" styles={{ body: { padding: '16px 20px' } }}>
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div className="min-w-0">
                            <Space wrap>
                              <strong className="break-all">{name}</strong>
                              <Tag color={published ? 'success' : undefined}>
                                {t(
                                  published
                                    ? 'Published'
                                    : source
                                      ? 'Unpublished changes'
                                      : !live && !unpublished
                                        ? 'Saved'
                                        : 'Draft'
                                )}
                              </Tag>
                            </Space>
                            <Typography.Text type="secondary" className="mt-1 block">
                              {t('Updated {date}', { date: date(draft.updatedAt) })}
                            </Typography.Text>
                          </div>
                          <Space wrap>
                            <Button onClick={() => openDesign(draft.id)}>
                              {t(
                                canWrite && draft.writable !== false ? 'Customize' : 'View design'
                              )}
                            </Button>
                            {canWrite && draft.canManage !== false && (
                              <DraftLibraryActions
                                draft={draft}
                                libraryName={name}
                                canCopy={draft.writable !== false}
                                onUpdated={(kind) => (kind === 'copy' ? undefined : load())}
                                onCopy={(next) => openDesign(next.id)}
                              />
                            )}
                            {draft.id !== mainDraft?.id && upgrade(draft)}
                          </Space>
                        </div>
                      </Card>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <Card>
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('No designs yet')} />
              </Card>
            )}
          </section>
        </>
      )}

      {!loading && !error ? (
        <Modal
          title={t('New design')}
          open={createOpen}
          okText={t('Create design')}
          confirmLoading={createDialog.busy}
          onCancel={createDialog.requestClose}
          footer={(_, { OkBtn }) => <OkBtn />}
          mask={{ closable: !createDialog.busy }}
          keyboard={!createDialog.busy}
          onOk={() => form.submit()}
          destroyOnHidden
        >
          <Form<CreateValues>
            form={form}
            layout="vertical"
            onFinish={() =>
              void createDialog.submit(async (values) => {
                const theme = themes.find((candidate) => themeKey(candidate) === values.themeKey)
                if (!theme) return

                try {
                  const payload = {
                    themeId: theme.id,
                    themeVersion: theme.themeVersion,
                    presetId: values.presetId,
                    name: values.name,
                  }
                  const fingerprint = JSON.stringify(payload)
                  if (pendingCreateRef.current?.fingerprint !== fingerprint) {
                    pendingCreateRef.current = {
                      fingerprint,
                      key: `theme-draft-create-${crypto.randomUUID()}`,
                    }
                  }
                  const draft = await createStorefrontExperienceDraft(
                    theme,
                    values.presetId,
                    '',
                    values.name,
                    pendingCreateRef.current.key
                  )
                  pendingCreateRef.current = null
                  if (!createDialog.isCurrent()) return
                  void message.success(t('Design created'))
                  createDialog.complete()
                  openDesign(draft.id)
                } catch (cause) {
                  void message.error(localizeThemeError(cause, t))
                }
              })
            }
            disabled={createDialog.busy}
          >
            <Form.Item
              name="name"
              label={t('Design name')}
              rules={[{ required: true, whitespace: true, max: 120 }]}
            >
              <Input maxLength={120} />
            </Form.Item>
            <Form.Item
              hidden={themes.length < 2}
              name="themeKey"
              label={t('Theme')}
              rules={[{ required: true }]}
            >
              <Select
                options={themes.map((theme) => ({
                  label: `${themeName(theme.id)} ${theme.themeVersion}`,
                  value: themeKey(theme),
                }))}
                onChange={(value) => {
                  const theme = themes.find((candidate) => themeKey(candidate) === value)
                  form.setFieldValue('presetId', theme?.presetDefinitions[0]?.id)
                }}
              />
            </Form.Item>
            <Form.Item
              hidden={layouts.length < 2}
              name="presetId"
              label={t('Starting layout')}
              rules={[{ required: true }]}
            >
              <Select
                options={layouts.map((preset) => ({
                  label: preset.label,
                  value: preset.id,
                }))}
              />
            </Form.Item>
          </Form>
        </Modal>
      ) : null}
    </CustomPageRecipe>
  )
}
