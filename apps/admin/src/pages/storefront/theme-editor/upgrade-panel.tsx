import React, { useRef, useState } from 'react'
import { Alert, Button, Form, Input, Modal, Space, Spin, Tag } from 'antd'
import { useI18n } from '../../../shared/contexts/i18n-context'
import {
  createStorefrontExperienceMigrationSuccessor,
  dryRunStorefrontExperienceMigration,
  fetchFashionStagingOperatorRun,
  fetchStorefrontCatalogReleases,
  validateStorefrontExperienceDraft,
  type LibraryDraft,
  type StorefrontExperienceMigration,
} from '../../../services/storefront/api'
import { localizeThemeError } from '../theme-feedback'

void React

export function ThemeUpgrade({
  draft,
  catalogReleaseId,
  canWrite,
  canApprove,
  openDesign,
}: {
  draft: LibraryDraft
  catalogReleaseId?: string
  canWrite: boolean
  canApprove: boolean
  openDesign: (id: string) => void
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<{ message?: string; cause?: unknown } | null>(null)
  const [migration, setMigration] = useState<StorefrontExperienceMigration | null>(null)
  const [reason, setReason] = useState('')
  const locked = useRef(false)
  const target = draft.upgradeTarget
  if (!target) return null
  if (!canWrite) return <Tag>{t('Upgrade available')}</Tag>

  async function check() {
    if (!target || locked.current) return
    locked.current = true
    setOpen(true)
    setBusy(true)
    setFailure(null)
    setMigration(null)
    setReason('')
    try {
      const run = await fetchFashionStagingOperatorRun(draft.id)
      const checked = draft.validations.find(
        (v) => v.status === 'valid' && v.draftVersion === draft.version && v.catalogReleaseId
      )
      let release =
        run && ['approved', 'awaiting_operator'].includes(run.status)
          ? run.catalogReleaseId
          : (checked?.catalogReleaseId ?? catalogReleaseId)
      if (
        !release &&
        (target.configurationSchemaVersion === 3 ||
          draft.bindings.some((binding) => binding.kind === 'catalog'))
      ) {
        release = (await fetchStorefrontCatalogReleases())[0]?.id
        if (!release) {
          setFailure({ message: 'Prepare a preview for this design before upgrading.' })
          return
        }
      }
      const result = await dryRunStorefrontExperienceMigration(draft, target, '', release)
      if (
        !result.conflicts.length &&
        !draft.validations.some(
          (v) =>
            v.draftVersion === draft.version &&
            v.status === 'valid' &&
            v.catalogReleaseId === (release ?? null)
        )
      ) {
        const validation = await validateStorefrontExperienceDraft(
          draft.id,
          draft.version,
          '',
          release
        )
        if (validation.status !== 'valid') {
          setFailure({
            message: 'Open this design and resolve its preview issues before upgrading.',
          })
          return
        }
      }
      setMigration(result)
    } catch (cause) {
      setFailure({ cause })
    } finally {
      locked.current = false
      setBusy(false)
    }
  }
  async function create() {
    if (
      !canApprove ||
      locked.current ||
      !migration ||
      migration.conflicts.length ||
      reason.trim().length < 3
    )
      return
    locked.current = true
    setBusy(true)
    setFailure(null)
    try {
      const next = await createStorefrontExperienceMigrationSuccessor(
        draft,
        migration,
        reason.trim()
      )
      setOpen(false)
      openDesign(next.id)
    } catch (cause) {
      setFailure({ cause })
    } finally {
      locked.current = false
      setBusy(false)
    }
  }
  const conflictMessages = [
    ...new Set(
      migration?.conflicts.map(({ code }) =>
        t(
          code === 'instance-removed' || code === 'setting-removed'
            ? 'A section or setting used by this design is unavailable in the new theme.'
            : 'Check this design against the published store details before upgrading.'
        )
      )
    ),
  ]
  return (
    <>
      <Button onClick={() => void check()}>{t('Upgrade available')}</Button>
      <Modal
        open={open}
        title={t('Review theme upgrade')}
        onCancel={() => setOpen(false)}
        closable={!busy}
        mask={{ closable: !busy }}
        keyboard={!busy}
        footer={
          migration && !migration.conflicts.length && canApprove ? (
            <Button
              type="primary"
              loading={busy}
              disabled={reason.trim().length < 3}
              onClick={() => void create()}
            >
              {t('Create upgraded design')}
            </Button>
          ) : null
        }
      >
        <Space orientation="vertical" className="w-full" size="middle">
          <span>
            {t('Upgrade from {from} to {to} in a new design. Your live store stays as it is.', {
              from: draft.themeVersion,
              to: target.themeVersion,
            })}
          </span>
          {busy && !migration && <Spin size="small" />}
          {failure && (
            <Alert
              type="error"
              showIcon
              title={failure.message ? t(failure.message) : localizeThemeError(failure.cause, t)}
              action={!migration && <Button onClick={() => void check()}>{t('Retry')}</Button>}
            />
          )}
          {conflictMessages.map((text) => (
            <Alert key={text} type="warning" showIcon title={text} />
          ))}
          {(conflictMessages.length > 0 || failure?.message) && (
            <Button onClick={() => openDesign(draft.id)}>{t('View design')}</Button>
          )}
          {migration &&
            !migration.conflicts.length &&
            (canApprove ? (
              <Form layout="vertical">
                <Form.Item
                  label={t('Upgrade reason (3–500 characters)')}
                  htmlFor={'upgrade-reason-' + draft.id}
                  required
                  className="!mb-0"
                >
                  <Input.TextArea
                    id={'upgrade-reason-' + draft.id}
                    rows={2}
                    maxLength={500}
                    disabled={busy}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </Form.Item>
              </Form>
            ) : (
              t('Ask a store administrator to confirm this upgrade.')
            ))}
        </Space>
      </Modal>
    </>
  )
}
