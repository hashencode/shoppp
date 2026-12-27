import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button, Empty, Spin } from 'antd'
import {
  editorChildMessageSchema,
  isEditorMessageSource,
  type EditorDocument,
  type EditorParentMessage,
} from '@shoppp/contracts'
import { attachCanvasHover } from './canvas-hover'
import { editorBlockTitle, editorSectionTitle } from './editor-labels'
import { apiClient } from '../../../infrastructure/http/api-client'
import { useI18n } from '../../../shared/contexts/i18n-context'
import { localizeThemeError } from '../theme-feedback'
import type { StorefrontEditorResource } from '../storefront-link-editor'
import type { StorefrontCatalogRelease } from '../../../services/storefront/api'

void React
type Identity = { id: string; nonce: string; expiresAt: string }
export type EditorStore = {
  resources: StorefrontEditorResource[]
  menus: NonNullable<StorefrontCatalogRelease['menus']>
  hasStoreIdentity: boolean
}
type Props = {
  draftId: string
  editable: boolean
  onStore: (store: EditorStore | null) => void
  revision: number
  document: EditorDocument
  templateId: string
  selectedId: string
  path: string
  mode: 'inspect' | 'browse'
  width: number | '100%'
  onShortcut: (event: KeyboardEvent) => void
  onSelect: (id: string) => void
  onNavigate: (path: string) => void
}

export const EditorPreviewPane = (props: Props) => {
  const { t, locale } = useI18n()
  const frame = useRef<HTMLIFrameElement>(null)
  const latest = useRef(props)
  useLayoutEffect(() => {
    latest.current = props
  })
  const connection = useRef<{ identity: Identity; initialized: boolean } | null>(null)
  const generation = useRef(0)
  const [attempt, setAttempt] = useState(0)
  const [applied, setApplied] = useState<number | null>(null)
  const [failure, setFailure] = useState('')
  const hasPreview = applied !== null && !failure
  const handleFrameKey = useCallback((event: KeyboardEvent) => latest.current.onShortcut(event), [])
  const hover = useRef<ReturnType<typeof attachCanvasHover> | null>(null)
  useEffect(() => {
    const node = frame.current
    let frameDocument: Document | null = null
    function detach() {
      frameDocument?.removeEventListener('keydown', handleFrameKey)
      hover.current?.dispose()
      hover.current = null
    }
    const attach = () => {
      detach()
      frameDocument = node?.contentDocument ?? null
      if (!frameDocument?.body) return
      frameDocument.addEventListener('keydown', handleFrameKey)
      hover.current = attachCanvasHover(frameDocument, (id) => {
        const { document, templateId, mode } = latest.current
        if (mode !== 'inspect') return
        if (id === 'shared-header' || id === 'shared-footer') return t('Header and footer')
        for (const section of document.templates.find((page) => page.id === templateId)?.sections ??
          []) {
          if (section.id === id) return editorSectionTitle(section, t)
          const index = section.blocks.findIndex((block) => block.id === id)
          if (index >= 0) return editorBlockTitle(section.blocks[index]!, index, t)
        }
      })
    }
    attach()
    node?.addEventListener('load', attach)
    return () => {
      node?.removeEventListener('load', attach)
      detach()
    }
  }, [handleFrameKey, attempt, t])
  const post = useCallback(
    (message: EditorParentMessage) =>
      frame.current?.contentWindow?.postMessage(message, window.location.origin),
    []
  )
  const send = useCallback(() => {
    const current = connection.current,
      value = latest.current
    if (!current?.initialized) return
    post({
      kind: 'update',
      protocol: 1,
      sessionId: current.identity.id,
      nonce: current.identity.nonce,
      revision: value.revision,
      document: value.document,
      templateId: value.templateId,
      selectedId: value.selectedId,
      path: value.path,
      mode: value.mode,
    })
  }, [post])
  useEffect(() => {
    let active = true
    let timeout: number
    const waitForFrame = () => {
      window.clearTimeout(timeout)
      timeout = window.setTimeout(() => {
        setFailure('The preview did not respond.')
      }, 20_000)
    }
    waitForFrame()
    const connect = async () => {
      const request = ++generation.current
      connection.current = null
      waitForFrame()
      try {
        const { data } = await apiClient.post<{ data: Identity & { store: EditorStore } }>(
          `/admin/storefront-experiences/drafts/${latest.current.draftId}/editor-sessions`,
          {}
        )
        if (!active || request !== generation.current) return
        const { id, nonce } = data.data
        latest.current.onStore(data.data.store)
        connection.current = { identity: data.data, initialized: false }
        post({ kind: 'initialize', protocol: 1, sessionId: id, nonce })
      } catch (cause) {
        if (!active || request !== generation.current) return
        window.clearTimeout(timeout)
        latest.current.onStore(null)
        setFailure(localizeThemeError(cause, t))
      }
    }
    const receive = (event: MessageEvent) => {
      if (
        !isEditorMessageSource(event, window.location.origin, frame.current?.contentWindow ?? null)
      )
        return
      const parsed = editorChildMessageSchema.safeParse(event.data)
      if (!parsed.success) return
      const message = parsed.data
      if (message.kind === 'ready') {
        void connect()
        return
      }
      const current = connection.current
      if (
        !current ||
        message.sessionId !== current.identity.id ||
        message.nonce !== current.identity.nonce
      )
        return
      if (message.kind === 'applied' && message.revision === 0) {
        current.initialized = true
        send()
        return
      }
      const initializing = message.revision === 0 && !current.initialized
      const sessionFailure =
        message.kind === 'error' &&
        ['Store data could not be read.', 'The preview session is no longer available.'].includes(
          message.message
        )
      if (!initializing && !sessionFailure && message.revision !== latest.current.revision) return
      if (message.kind === 'applied') {
        window.clearTimeout(timeout)
        hover.current?.refresh()
        setApplied(message.revision)
        setFailure('')
      } else if (message.kind === 'error') {
        window.clearTimeout(timeout)
        if (initializing || sessionFailure) {
          connection.current = null
          latest.current.onStore(null)
        }
        setFailure(
          [
            'Store data could not be read.',
            'The preview session is no longer available.',
            'This page could not be rendered.',
          ].includes(message.message)
            ? message.message
            : 'Store preview could not be loaded.'
        )
      } else if (message.kind === 'select') latest.current.onSelect(message.instanceId)
      else if (message.kind === 'navigate') latest.current.onNavigate(message.path)
    }
    window.addEventListener('message', receive)
    return () => {
      active = false
      window.clearTimeout(timeout)
      connection.current = null
      window.removeEventListener('message', receive)
    }
  }, [send, post, attempt, t])
  useEffect(() => {
    send()
  }, [
    props.document,
    props.revision,
    props.templateId,
    props.path,
    props.mode,
    props.selectedId,
    send,
  ])
  const deviceRef = useRef<HTMLDivElement>(null)
  const [renderedWidth, setRenderedWidth] = useState<number | null>(null)
  useEffect(() => {
    const node = deviceRef.current
    if (!node || typeof props.width !== 'number') {
      setRenderedWidth(null)
      return
    }
    const update = () => setRenderedWidth(Math.round(node.getBoundingClientRect().width))
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [props.width])
  const widthConstrained =
    typeof props.width === 'number' &&
    renderedWidth !== null &&
    renderedWidth > 0 &&
    renderedWidth < props.width - 1
  return (
    <section className="theme-editor-preview-panel" aria-label={t('Design preview')}>
      <div className="theme-editor-canvas">
        <div ref={deviceRef} className="theme-editor-device" style={{ width: props.width }}>
          {widthConstrained && (
            <span className="theme-editor-preview-width" role="status">
              {t('Viewport width {actual}px / {target}px', {
                actual: renderedWidth,
                target: props.width,
              })}
            </span>
          )}
          {hasPreview && applied !== props.revision && (
            <span className="theme-editor-preview-pending">{t('Preview not updated')}</span>
          )}
          {!hasPreview && (
            <div className="theme-editor-empty">
              {failure ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t(failure)}>
                  <Button
                    onClick={() => {
                      setFailure('')
                      setApplied(null)
                      setAttempt((value) => value + 1)
                    }}
                  >
                    {t('Retry')}
                  </Button>
                </Empty>
              ) : (
                <Spin aria-label={t('Loading preview…')} />
              )}
            </div>
          )}
          <iframe
            ref={frame}
            key={attempt}
            title={t('Design preview')}
            src={`/theme-editor/?locale=${locale}&editable=${props.editable ? 1 : 0}`}
            sandbox="allow-scripts allow-same-origin"
            hidden={!hasPreview}
          />
        </div>
      </div>
    </section>
  )
}
