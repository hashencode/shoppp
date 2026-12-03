import { useCallback, useEffect, useRef, useState } from 'react'
import {
  sameStorefrontPublicationIdentity,
  type StorefrontPublicationContext,
} from '@shoppp/contracts'
import { fetchStorefrontPublicationContext } from '../../../services/storefront/api'

export function usePublicationStatus(draftId: string, scope: string, enabled: boolean) {
  const [result, setResult] = useState<{
    scope: string
    data?: StorefrontPublicationContext
    error?: unknown
  }>()
  const [tracked, setTracked] = useState<{ scope: string; id: string }>()
  const activeRead = useRef<AbortController | null>(null)
  const refresh = useCallback(async () => {
    activeRead.current?.abort()
    const controller = new AbortController()
    activeRead.current = controller
    try {
      const data = await fetchStorefrontPublicationContext(draftId, controller.signal)
      if (controller.signal.aborted) return
      setResult({ scope, data })
      return data
    } catch (error) {
      if (!controller.signal.aborted)
        setResult((previous) => ({
          scope,
          data: previous?.scope === scope ? previous.data : undefined,
          error,
        }))
    }
  }, [scope, draftId])
  useEffect(() => {
    if (enabled) void refresh()
    return () => {
      activeRead.current?.abort()
    }
  }, [enabled, refresh])
  const current = enabled && result?.scope === scope ? result : undefined
  const context = current?.data
  const active = context?.active
  const verified = active?.verification === 'verified' && !!active.publication?.receipt
  const online = Boolean(
    verified &&
    context?.approval &&
    active?.publication &&
    sameStorefrontPublicationIdentity(context.approval.identity, active.publication.identity)
  )
  const pending = context?.publications.find((item) =>
    ['queued', 'building', 'unresolved'].includes(item.status)
  )
  const submitted = tracked?.scope === scope ? tracked.id : undefined
  const record = submitted ? context?.publications.find((item) => item.id === submitted) : undefined
  const watching = Boolean((pending && pending.status !== 'unresolved') || (submitted && !record))
  useEffect(() => {
    if (!enabled || !watching) return
    const timer = window.setTimeout(() => void refresh(), current?.error ? 5000 : 2000)
    return () => window.clearTimeout(timer)
  }, [enabled, watching, current, refresh])
  return {
    context,
    verified,
    online: online && !current?.error,
    pending,
    error: current?.error,
    refresh,
    record,
    track: (id: string) => setTracked({ scope, id }),
  }
}
export type PublicationStatus = ReturnType<typeof usePublicationStatus>
