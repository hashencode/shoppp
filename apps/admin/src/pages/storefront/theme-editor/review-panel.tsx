import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Alert, App, Button, Form, Input, Modal, Space, Spin, Steps } from 'antd'
import { sameStorefrontPublicationIdentity } from '@shoppp/contracts'
import { hasPermission } from '../../../infrastructure/auth/permissions'
import { useAuth } from '../../../infrastructure/auth/use-auth'
import { useI18n } from '../../../shared/contexts/i18n-context'
import {
  approveStorefrontExperienceDraft,
  createStorefrontPreviewGrant,
  fetchStorefrontPreviewBuild,
  fetchStorefrontPreviewContext,
  previewStorefrontExperienceDraft,
  publishStorefront,
  storefrontPreviewOrigin,
  validateStorefrontExperienceDraft,
  type StorefrontExperienceDraft,
  type StorefrontExperienceValidation,
  type StorefrontPreviewResolution,
} from '../../../services/storefront/api'
import {
  localizeThemeError,
  publicationStatusMessages,
  previewFailureMessages,
  publicationFailureMessages,
  themeErrorCode,
  validationIssueMessages,
} from '../theme-feedback'
import type { PublicationStatus } from './use-publication-status'

void React
type Props = {
  draft: StorefrontExperienceDraft
  releaseId: string
  open: boolean
  requested?: boolean
  onClose: () => void
  dirty: boolean
  canWrite: boolean
  canPreview: boolean
  saveError?: string
  canSave: boolean
  save: () => Promise<unknown>
  sourceReady: boolean
  sourcesLoaded: boolean
  sourceError: string | null
  retrySource: () => void
  onPrepare?: () => Promise<{ id: string } | undefined>
  onSelect: (id: string) => void
  missingReferenceLabel: (path: string) => string | undefined
  sampleWarning?: React.ReactNode
  publication: PublicationStatus
  onWorking: (working: boolean) => void
}
type Step = 'check' | 'preview' | 'confirm' | 'delivery'
type Failure = {
  step: Step
  text: string
  retry: 'start' | 'restore' | 'poll' | 'confirm' | 'grant' | 'prepare'
}
const missingPreviewData = [
  'theme_image_missing',
  'content_reference_missing',
  'catalog_reference_missing',
]
const stepOrder: Step[] = ['check', 'preview', 'confirm', 'delivery']

export function EditorReviewPanel(props: Props) {
  const { draft, releaseId, open, dirty, canWrite, canPreview, publication, onWorking } = props
  const { onPrepare, sourcesLoaded, sourceReady, sourceError, sampleWarning, requested } = props
  const { t } = useI18n()
  const { message } = App.useApp()
  const { role, permissions, principalKind } = useAuth()
  const canPublish = principalKind === 'human' && hasPermission(role, 'themes.publish', permissions)
  const canApprove = principalKind === 'human' && hasPermission(role, 'themes.approve', permissions)
  const context = publication.context
  const approval =
    context?.approval?.sourceDraftId === draft.id &&
    context.approval.sourceDraftVersion === draft.version &&
    (!canPreview || context.approval.identity.catalogReleaseId === releaseId)
      ? context.approval
      : null
  const current = useRef(props)
  const mounted = useRef(false)
  useLayoutEffect(() => {
    current.current = props
  })
  useLayoutEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const valid = () => mounted.current && !current.current.dirty
  const lock = useRef(false)
  const attempted = useRef(false)
  const [busy, setBusy] = useState<Step | null>(null)
  const [failure, setFailure] = useState<Failure | null>(null)
  const [issues, setIssues] = useState<StorefrontExperienceValidation['issues']>([])
  const [preview, setPreview] = useState<StorefrontPreviewResolution | null>(null)
  const [restored, setRestored] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [reason, setReason] = useState('')
  const [approvedOnly, setApprovedOnly] = useState(false)
  const build = preview?.build
  const building = build?.status === 'pending' || build?.status === 'building'
  const deployed = build?.status === 'deployed'
  useEffect(() => {
    if (!deployed || !build.expiresAt) return
    const delay = Date.parse(build.expiresAt) - Date.now()
    if (delay > 2147483647) return
    const timer = window.setTimeout(
      () =>
        setPreview((value) => value && { ...value, build: { ...value.build, status: 'expired' } }),
      Math.max(0, delay)
    )
    return () => window.clearTimeout(timer)
  }, [deployed, build, open])
  const buildFailed = build && !building && !deployed
  const online = publication.online && (!releaseId || !!approval)
  const matchingRecord =
    approval &&
    context?.publications.find(
      (item) =>
        item.operation === 'publish' &&
        sameStorefrontPublicationIdentity(item.identity, approval.identity)
    )
  const pending = publication.pending
  const activeReady = publication.verified || context?.active.verification === 'none'
  const queued = pending && pending.id === matchingRecord?.id
  const deliveryFailed = matchingRecord?.status === 'failed' && !online
  const receiptMissing = !online && matchingRecord?.status === 'succeeded' && !publication.verified
  const checking = busy === 'check' || busy === 'preview'
  useEffect(() => {
    onWorking(
      Boolean(
        !dirty &&
        (checking ||
          building ||
          busy === 'delivery' ||
          ((queued || pending?.operation === 'rollback') && pending?.status !== 'unresolved'))
      )
    )
    return () => onWorking(false)
  }, [dirty, checking, building, busy, queued, pending?.operation, pending?.status, onWorking])

  useEffect(() => {
    if (!props.sourceReady || !canPreview || !releaseId) return
    let active = true
    void fetchStorefrontPreviewContext(draft.id, draft.version, releaseId, true)
      .then((value) => {
        if (active) {
          setPreview(value)
          setFailure(null)
          setRestored(true)
        }
      })
      .catch((cause) => {
        if (active)
          setFailure({ step: 'preview', text: localizeThemeError(cause, t), retry: 'restore' })
      })
    return () => {
      active = false
    }
  }, [props.sourceReady, canPreview, releaseId, draft.id, draft.version, t, attempt])

  const start = useCallback(async () => {
    if (!valid() || lock.current || !releaseId || !canWrite || !canPreview) return
    attempted.current = true
    lock.current = true
    let step: Step = 'check'
    setFailure(null)
    setIssues([])
    setBusy(step)
    setPreview(null)
    try {
      const result = await validateStorefrontExperienceDraft(draft.id, draft.version, '', releaseId)
      if (!valid()) return
      if (result.status !== 'valid') {
        setIssues(result.issues)
        setFailure({
          step,
          text: t('Resolve the following items before publishing.'),
          retry: 'start',
        })
        return
      }
      step = 'preview'
      setBusy(step)
      const next = await previewStorefrontExperienceDraft(draft.id, draft.version, '', releaseId)
      if (valid()) setPreview(next)
    } catch (cause) {
      if (valid())
        setFailure({
          step,
          text: previewFailureMessages[themeErrorCode(cause) ?? '']
            ? t(previewFailureMessages[themeErrorCode(cause) ?? ''])
            : localizeThemeError(cause, t),
          retry: 'start',
        })
    } finally {
      lock.current = false
      if (!valid()) attempted.current = false
      if (mounted.current) setBusy(null)
    }
  }, [draft.id, draft.version, releaseId, canWrite, canPreview, t])

  useEffect(() => {
    if (
      (!open && !requested) ||
      dirty ||
      sampleWarning ||
      !canWrite ||
      !canPreview ||
      !context ||
      publication.error ||
      online ||
      pending ||
      approval ||
      failure ||
      sourceError ||
      attempted.current
    )
      return
    const timer = window.setTimeout(() => {
      if (!releaseId && sourcesLoaded && onPrepare) {
        attempted.current = true
        void onPrepare()
      } else if (sourceReady && restored && !preview) void start()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [
    open,
    requested,
    dirty,
    canWrite,
    canPreview,
    context,
    publication.error,
    online,
    pending,
    approval,
    failure,
    sourceError,
    sampleWarning,
    releaseId,
    sourcesLoaded,
    onPrepare,
    sourceReady,
    restored,
    preview,
    start,
  ])

  useEffect(() => {
    if (!building || !build || failure?.retry === 'poll') return
    let active = true
    const timer = window.setTimeout(() => {
      void fetchStorefrontPreviewBuild(build.id)
        .then((next) => {
          if (active) setPreview((value) => value && { ...value, build: next })
        })
        .catch((cause) => {
          if (active)
            setFailure({ step: 'preview', text: localizeThemeError(cause, t), retry: 'poll' })
        })
    }, 2000)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [build, building, failure, t])

  async function openPreview() {
    const origin = storefrontPreviewOrigin()
    if (!origin || !preview || !deployed || !valid() || lock.current || !canPreview) return
    lock.current = true
    setBusy('confirm')
    setFailure(null)
    try {
      const grant = await createStorefrontPreviewGrant(preview.snapshot.id, origin, '', releaseId)
      if (!valid()) return
      const form = document.createElement('form')
      form.method = 'POST'
      form.action = grant.redeemUrl
      form.target = '_blank'
      form.rel = 'noopener'
      const input = document.createElement('input')
      input.type = 'hidden'
      input.name = 'grant'
      input.value = grant.grant
      form.append(input)
      document.body.append(form)
      form.submit()
      form.remove()
    } catch (cause) {
      if (valid())
        setFailure({ step: 'confirm', text: localizeThemeError(cause, t), retry: 'grant' })
    } finally {
      lock.current = false
      if (mounted.current) setBusy(null)
    }
  }
  async function confirm() {
    const note = reason.trim()
    if (
      !valid() ||
      lock.current ||
      !context ||
      (canPublish && !activeReady) ||
      pending ||
      online ||
      props.sampleWarning ||
      publication.error ||
      note.length < 3 ||
      (!approval && (!canApprove || !deployed)) ||
      (!canPublish && approval)
    )
      return
    const expectedActivePublicationId = context.active.publication?.id ?? null
    lock.current = true
    setBusy('delivery')
    setFailure(null)
    try {
      const snapshot =
        approval ??
        (await approveStorefrontExperienceDraft(draft.id, draft.version, note, releaseId))
      if (!valid()) return
      if (!canPublish) {
        setApprovedOnly(true)
        await publication.refresh()
        return
      }
      const fresh = await publication.refresh()
      if (!valid() || !fresh) return
      if (
        fresh.approval?.id !== snapshot.id ||
        fresh.approval.sourceDraftVersion !== draft.version ||
        fresh.approval.identity.catalogReleaseId !==
          (approval?.identity.catalogReleaseId ?? releaseId) ||
        fresh.approval.sourceDraftId !== draft.id
      )
        throw new Error(
          'The approved design changed. Reload the draft and approve the current version.'
        )
      if (
        (fresh.active.publication?.id ?? null) !== expectedActivePublicationId ||
        !['verified', 'none'].includes(fresh.active.verification) ||
        (fresh.active.verification === 'verified' && !fresh.active.publication?.receipt)
      )
        throw new Error('The online version changed. Refresh and review it before continuing.')
      if (
        fresh.publications.some((item) =>
          ['queued', 'building', 'unresolved'].includes(item.status)
        )
      )
        return
      const result = await publishStorefront({
        draftId: draft.id,
        expectedVersion: draft.version,
        identity: fresh.approval.identity,
        expectedActivePublicationId,
        reason: note,
      })
      if (!mounted.current) return
      publication.track(result.id)
      await publication.refresh()
    } catch (cause) {
      if (valid()) {
        const code = themeErrorCode(cause) ?? ''
        const key =
          publicationFailureMessages[code] ??
          ([
            'storefront_preview_build_not_deployed',
            'storefront_preview_contact_changed',
            'storefront_preview_build_required',
          ].includes(code)
            ? 'Generate a new preview before confirming this design.'
            : undefined)
        const text = key
          ? t(key)
          : cause instanceof Error &&
              Object.values(publicationFailureMessages).includes(cause.message)
            ? t(cause.message)
            : localizeThemeError(cause, t)
        const retry =
          code === 'storefront_publication_candidate_unavailable' && onPrepare
            ? 'prepare'
            : [
                  'storefront_publication_contact_stale',
                  'storefront_preview_build_not_deployed',
                  'storefront_preview_contact_changed',
                  'storefront_preview_build_required',
                ].includes(code) && canWrite
              ? 'start'
              : 'confirm'
        setFailure({ step: 'delivery', text, retry })
        await publication.refresh()
      }
    } finally {
      lock.current = false
      if (mounted.current) setBusy(null)
    }
  }
  const buildingNotice = useRef('')
  useEffect(() => {
    if (building && build) buildingNotice.current = build.id
    if (deployed && buildingNotice.current === build?.id) {
      buildingNotice.current = ''
      if (!open && !dirty) void message.info(t('Preview ready. Open Publish to confirm.'))
    }
  }, [building, build, deployed, open, dirty, message, t])
  const lastNotified = useRef('')
  const pendingNotice = useRef('')
  useEffect(() => {
    if (queued && pending) pendingNotice.current = pending.id
  }, [queued, pending])
  useEffect(() => {
    const item =
      publication.record ?? context?.publications.find((item) => item.id === pendingNotice.current)
    if (
      !item ||
      lastNotified.current === item.id ||
      !['succeeded', 'failed', 'unresolved'].includes(item.status)
    )
      return
    if (
      item.status === 'succeeded' &&
      (!publication.verified || context?.active.publication?.id !== item.id)
    )
      return
    lastNotified.current = item.id
    if (open && item.operation === 'publish') return
    if (item.status === 'succeeded')
      void message.success(
        t(item.operation === 'rollback' ? 'Storefront version restored' : 'Storefront published')
      )
    else void message.error(t(publicationStatusMessages[item.status]))
  }, [publication.record, publication.verified, context, open, message, t])

  const step: Step =
    dirty || props.sampleWarning
      ? 'check'
      : online || pending || deliveryFailed || receiptMissing || busy === 'delivery'
        ? 'delivery'
        : (failure?.step ??
          (approval || deployed ? 'confirm' : build || busy === 'preview' ? 'preview' : 'check'))
  async function updateSources() {
    if (!onPrepare) return
    const release = await onPrepare()
    if (release && valid()) {
      setFailure(null)
      if (release.id === releaseId) await start()
    }
  }
  const retry = () => {
    if (failure?.retry === 'restore') {
      setFailure(null)
      setAttempt((v) => v + 1)
    } else if (failure?.retry === 'poll') setFailure(null)
    else if (failure?.retry === 'grant') void openPreview()
    else if (failure?.retry === 'prepare') void updateSources()
    else if (failure?.retry === 'confirm') setFailure(null)
    else void start()
  }
  const alert = (
    text: string,
    action?: React.ReactNode,
    type: 'info' | 'error' | 'warning' = 'error'
  ) => <Alert type={type} showIcon title={text} action={action} />
  let content: React.ReactNode
  if (dirty)
    content = alert(
      props.saveError || t('Save your changes before publishing.'),
      props.canSave ? (
        <Button onClick={() => void props.save()}>{t('Save and continue')}</Button>
      ) : (
        <Button onClick={props.onClose}>{t('Back to editor')}</Button>
      ),
      props.saveError ? 'error' : 'info'
    )
  else if (props.sampleWarning) content = props.sampleWarning
  else if (publication.error)
    content = alert(
      localizeThemeError(publication.error, t),
      <Button onClick={() => void publication.refresh()}>{t('Retry')}</Button>
    )
  else if (pending)
    content = alert(
      t(
        pending.status === 'unresolved'
          ? 'Ask an administrator to verify or restore the storefront, then refresh. New publications are paused.'
          : pending.operation === 'rollback'
            ? 'The storefront version is being restored. You can close this window.'
            : queued
              ? 'The storefront is being published. You can close this window.'
              : 'Another publication is in progress. Refresh its status before continuing.'
      ),
      pending.status === 'unresolved' ? (
        <Button onClick={() => void publication.refresh()}>{t('Refresh status')}</Button>
      ) : undefined,
      pending.status === 'unresolved' ? 'warning' : 'info'
    )
  else if (online) content = <Alert type="success" showIcon title={t('This design is online')} />
  else if (canPublish && context && (!activeReady || receiptMissing))
    content = alert(
      t('Online version could not be verified.'),
      <Button onClick={() => void publication.refresh()}>{t('Refresh status')}</Button>
    )
  else if (props.sourceError)
    content = alert(
      props.sourceError,
      <Space>
        <Button
          onClick={() => {
            attempted.current = false
            props.retrySource()
          }}
        >
          {t('Retry')}
        </Button>
        {releaseId && onPrepare && (
          <Button onClick={() => void updateSources()}>{t('Refresh preview sources')}</Button>
        )}
      </Space>
    )
  else if (
    failure &&
    onPrepare &&
    issues.length === 1 &&
    missingPreviewData.includes(issues[0].code)
  )
    content = alert(
      t(validationIssueMessages[issues[0].code]),
      <Button onClick={() => void updateSources()}>{t('Refresh preview sources')}</Button>
    )
  else if (failure)
    content = (
      <Space orientation="vertical" className="w-full">
        {alert(
          failure.text,
          <Button disabled={!!busy} onClick={retry}>
            {t('Retry')}
          </Button>
        )}
        {issues.map((issue, i) => {
          const path = issue.instanceId ?? issue.path
          const text =
            (issue.code === 'catalog_binding_missing' &&
              issue.path &&
              props.missingReferenceLabel(issue.path)) ||
            t(validationIssueMessages[issue.code] ?? issue.message)
          return path ? (
            <Button key={i} type="link" onClick={() => props.onSelect(path)}>
              {text}
            </Button>
          ) : (
            <span key={i}>{text}</span>
          )
        })}
        {props.onPrepare && issues.some((issue) => missingPreviewData.includes(issue.code)) && (
          <Button onClick={() => void updateSources()}>{t('Refresh preview sources')}</Button>
        )}
      </Space>
    )
  else if (buildFailed && !approval)
    content = alert(
      t(
        previewFailureMessages[build.failureCode ?? ''] ??
          (build.status === 'expired' || build.status === 'deployed'
            ? 'The preview expired. Generate it again.'
            : 'Preview generation failed. Try again.')
      ),
      <Button onClick={() => void start()} disabled={!canWrite}>
        {t('Retry')}
      </Button>
    )
  else if (approvedOnly || (approval && !canPublish))
    content = <Alert type="success" showIcon title={t('Approved, awaiting formal release')} />
  else if ((deployed || approval) && context && !busy)
    content = (
      <Space orientation="vertical" size="middle" className="w-full">
        {deliveryFailed &&
          alert(
            t(
              publicationFailureMessages[matchingRecord.failureCode ?? ''] ??
                'Publication did not complete. Refresh its status before retrying.'
            )
          )}
        {deployed && storefrontPreviewOrigin() && (
          <Button onClick={() => void openPreview()}>{t('View preview')}</Button>
        )}
        {(canPublish && approval) || canApprove ? (
          <>
            <p>
              {t(
                canPublish
                  ? 'After confirmation, this design will replace the storefront in {environment}.'
                  : 'Confirm this design for publication in {environment}.',
                {
                  environment: t(
                    context.environment === 'production'
                      ? 'Production'
                      : context.environment === 'staging'
                        ? 'Staging'
                        : 'Development'
                  ),
                }
              )}
            </p>
            <Form layout="vertical">
              <Form.Item
                label={t('Publication reason (3–500 characters)')}
                htmlFor="theme-publish-reason"
                required
                className="!mb-0"
              >
                <Input.TextArea
                  id="theme-publish-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={500}
                  rows={2}
                />
              </Form.Item>
            </Form>
            <Button
              type="primary"
              disabled={reason.trim().length < 3}
              onClick={() => void confirm()}
            >
              {t(
                canPublish
                  ? deliveryFailed
                    ? 'Retry publication'
                    : 'Confirm publication'
                  : 'Confirm design'
              )}
            </Button>
          </>
        ) : (
          t('Ask a store administrator to publish this design.')
        )}
      </Space>
    )
  else if (principalKind !== 'human' || !canPreview || (!canWrite && restored && !build))
    content = alert(
      t('Ask someone with design editing access to prepare a preview.'),
      undefined,
      'info'
    )
  else if (props.sourcesLoaded && !releaseId && !props.onPrepare)
    content = alert(
      t('Ask a store administrator to prepare the formal preview.'),
      undefined,
      'info'
    )
  else
    content = (
      <Space>
        <Spin size="small" />
        {t(
          busy === 'delivery'
            ? 'Submitting publication…'
            : building || busy === 'preview'
              ? 'Generating the preview. You can close this window.'
              : 'Checking configuration…'
        )}
      </Space>
    )
  return (
    <Modal
      title={t('Publish storefront')}
      width={680}
      open={open}
      onCancel={props.onClose}
      footer={null}
    >
      <Steps
        size="small"
        className="!my-6"
        current={stepOrder.indexOf(step)}
        status={
          online && !dirty && !pending
            ? 'finish'
            : failure || (buildFailed && !approval) || deliveryFailed
              ? 'error'
              : 'process'
        }
        items={['Check configuration', 'Generate preview', 'Confirm', 'Publish online'].map(
          (name) => ({ title: t(name) })
        )}
      />
      {content}
    </Modal>
  )
}
