import { RightOutlined } from '@ant-design/icons'
import type { SetupGuideSummary } from '@shoppp/contracts'
import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchSetupGuide } from '../../services/platform/api'
import { useI18n } from '../../shared/contexts/i18n-context'

void React

export function SetupGuideSummaryLink({ canRead }: { canRead: boolean }) {
  const { t } = useI18n()
  const [summary, setSummary] = useState<SetupGuideSummary | null>()
  useEffect(() => {
    if (!canRead) return
    const controller = new AbortController()
    void fetchSetupGuide(controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setSummary(result)
      },
      () => {
        if (!controller.signal.aborted) setSummary(null)
      }
    )
    return () => controller.abort()
  }, [canRead])

  const labels: string[] = []
  if (canRead && summary) {
    const pending = summary.checks.filter((check) => check.status === 'needs_action').length
    const unknown = summary.checks.filter(
      (check) => check.status === 'unavailable' || check.status === 'restricted'
    ).length
    if (pending)
      labels.push(
        t(pending === 1 ? '1 check needs attention' : '{count} checks need attention', {
          count: pending,
        })
      )
    if (unknown)
      labels.push(
        t(
          unknown === 1 ? '1 check could not be verified' : '{count} checks could not be verified',
          { count: unknown }
        )
      )
    if (!pending && !unknown) labels.push(t('All automatic checks passed'))
  } else if (canRead) {
    labels.push(t(summary === null ? 'Check results unavailable' : 'Checking…'))
  }
  return (
    <Link
      to="/welcome"
      className="flex items-center gap-3 rounded-lg border border-solid border-[var(--ant-color-border-secondary)] bg-[var(--ant-color-bg-container)] px-4 py-3 hover:border-[var(--ant-color-link)]"
    >
      <span className="shrink-0 font-medium text-[var(--ant-color-text)]">
        {t('Store setup guide')}
      </span>
      <span className="flex-1 text-[var(--ant-color-text-secondary)]">{labels.join(' · ')}</span>
      <RightOutlined aria-hidden className="text-[var(--ant-color-link)]" />
    </Link>
  )
}
