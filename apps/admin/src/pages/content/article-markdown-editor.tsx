import { publishableContentSectionSchema } from '@shoppp/contracts'
import { history, historyKeymap, isolateHistory, standardKeymap } from '@codemirror/commands'
import { markdown } from '@codemirror/lang-markdown'
import { defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorView, keymap } from '@codemirror/view'
import CodeMirror, { Annotation, type ReactCodeMirrorRef } from '@uiw/react-codemirror'
import { Alert, Button, Segmented, Tooltip } from 'antd'
import {
  Bold,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
} from 'lucide-react'
import React, { useId, useMemo, useRef, useState } from 'react'
import { useI18n } from '../../shared/contexts/i18n-context'
import { useTheme } from '../../shared/contexts/theme-context'
import {
  articleMarkdownReferenceLine,
  createArticleMarkdownDocument,
  readArticleMarkdown,
  setArticleMarkdownReference,
  type ArticleMarkdownDocument,
  type ArticleMarkdownReference,
} from './article-markdown-document'
import { ArticleMarkdownPreview } from './article-markdown-preview'
import { ArticleReferenceDialog } from './article-reference-dialog'

type Translate = ReturnType<typeof useI18n>['t']
type Failure = Omit<Extract<ReturnType<typeof readArticleMarkdown>, { ok: false }>, 'ok'>

export function articleMarkdownErrorMessage(issue: Failure, t: Translate) {
  const at = { line: issue.line }
  switch (issue.error) {
    case 'empty':
      return t('Write the article body before saving.')
    case 'unsafe-link':
      return t('Line {line}: use an HTTPS link or choose a store link.', at)
    case 'duplicate-reference':
      return t('Line {line}: insert this image or link again to use another copy.', at)
    case 'unknown-reference':
      return t('Line {line}: choose the image or link again from the toolbar.', at)
    case 'limit':
      return t('Line {line}: shorten the text or use fewer links and images.', at)
    case 'unsupported':
      return t('Line {line}: this format is not supported. Use the formatting toolbar.', at)
    default:
      return t('Line {line}: check the content before saving.', at)
  }
}

function emphasis(view: EditorView, mark: string) {
  if (view.state.readOnly) return false
  const { from, to } = view.state.selection.main
  const doc = view.state.doc
  const remove =
    from >= mark.length &&
    doc.sliceString(from - mark.length, from) === mark &&
    doc.sliceString(to, to + mark.length) === mark
  const change = remove ? -mark.length : mark.length
  view.dispatch({
    changes: {
      from: remove ? from - mark.length : from,
      to: remove ? to + mark.length : to,
      insert: remove ? doc.sliceString(from, to) : mark + doc.sliceString(from, to) + mark,
    },
    selection: { anchor: from + change, head: to + change },
    annotations: isolateHistory.of('full'),
  })
  view.focus()
  return true
}

function formatLines(view: EditorView, format: 'h2' | 'h3' | 'ul' | 'ol') {
  const { doc, selection } = view.state
  const { from, to } = selection.main
  const first = doc.lineAt(from)
  const last = doc.lineAt(to > from && doc.sliceString(to - 1, to) === '\n' ? to - 1 : to)
  const rows = doc.sliceString(first.from, last.to).split('\n')
  const prefix = (index: number) =>
    ({ h2: '## ', h3: '### ', ul: '- ', ol: String(index + 1) + '. ' })[format]
  const allSet = rows.every((row, i) => row.startsWith(prefix(i)))
  const text = rows
    .map((row, i) => (allSet ? '' : prefix(i)) + row.replace(/^(?:#{1,6}|[-*+]|\d+[.)])\s+/, ''))
    .join('\n')
  view.dispatch({
    changes: { from: first.from, to: last.to, insert: text },
    annotations: isolateHistory.of('full'),
    selection:
      from === to
        ? {
            anchor:
              first.from +
              Math.max(0, Math.min(text.length, from - first.from + text.length - first.length)),
          }
        : { anchor: first.from, head: first.from + text.length },
  })
  view.focus()
}

const externalInsertion = Annotation.define<boolean>()

const writingExtensions = [
  markdown(),
  history(),
  syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
  EditorView.lineWrapping,
  keymap.of([
    { key: 'Mod-b', run: (view) => emphasis(view, '**') },
    { key: 'Mod-i', run: (view) => emphasis(view, '*') },
    ...historyKeymap,
    ...standardKeymap,
  ]),
  EditorView.theme({
    '&': {
      fontSize: '15px',
      color: 'var(--ant-color-text)',
      backgroundColor: 'var(--ant-color-bg-container)',
    },
    '&.cm-focused': { outline: 'none' },
    '.cm-content': { fontFamily: 'inherit', padding: '14px 16px', lineHeight: '1.75' },
    '.cm-line': { padding: '0' },
    '.cm-scroller': { fontFamily: 'inherit' },
  }),
]
type Attachment = {
  kind: ArticleMarkdownReference['kind']
  from: number
  to: number
  alias?: string
  label: string
}

type EditorProps = Pick<
  React.AriaAttributes,
  'aria-describedby' | 'aria-invalid' | 'aria-required'
> & {
  value?: ArticleMarkdownDocument
  onChange?: (next: ArticleMarkdownDocument) => void
  id?: string
  disabled: boolean
  readonly: boolean
}

export function ArticleMarkdownEditor({
  value,
  onChange,
  id,
  disabled,
  readonly,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  'aria-required': required,
}: EditorProps) {
  const { t } = useI18n()
  const { resolvedTheme } = useTheme()
  const generatedId = useId()
  const empty = useMemo(() => createArticleMarkdownDocument([]), [])
  const document = value ?? empty
  const cm = useRef<ReactCodeMirrorRef>(null)
  const [mode, setMode] = useState<'write' | 'preview'>('write')
  const [attachment, setAttachment] = useState<Attachment | null>(null)
  const showPreview = readonly || mode === 'preview'
  const parsed = useMemo(
    () => (showPreview ? readArticleMarkdown(document, document.source) : null),
    [document, showPreview]
  )
  const extensions = useMemo(
    () => [
      ...writingExtensions,
      EditorView.contentAttributes.of({
        id: id ?? generatedId,
        'aria-label': t('Article Markdown'),
        'aria-multiline': 'true',
        ...(describedBy ? { 'aria-describedby': String(describedBy) } : {}),
        ...(invalid ? { 'aria-invalid': String(invalid) } : {}),
        ...(required ? { 'aria-required': 'true' } : {}),
      }),
    ],
    [generatedId, id, t, describedBy, invalid, required]
  )

  function openAttachment(kind: Attachment['kind'], view: EditorView) {
    if (disabled) return
    const { doc, selection } = view.state,
      { from, to } = selection.main
    const line = doc.lineAt(from)
    const ref = line.to >= to ? articleMarkdownReferenceLine(line.text) : undefined
    if (ref && document.references[ref.alias]?.kind === kind) {
      setAttachment({ kind, from: line.from, to: line.to, alias: ref.alias, label: ref.label })
    } else
      setAttachment({
        kind,
        from,
        to,
        label: doc.sliceString(from, to).replace(/\s+/g, ' ').trim(),
      })
  }

  function applyAttachment(section: ArticleMarkdownReference) {
    if (!attachment || disabled) return
    const { from, to, alias } = attachment
    const before = document.source.slice(0, from),
      after = document.source.slice(to)
    let next = document,
      insert: string
    if (
      section.kind === 'link' &&
      section.link.target.kind === 'external' &&
      section.link.targetBehavior === 'same-window' &&
      !alias
    ) {
      const label = section.link.label.replace(/([\\[\]*_`])/g, '\\$1')
      insert = '[' + label + '](<' + new URL(section.link.target.url).href + '>)'
    } else {
      const saved = alias && document.references[alias]
      if (
        saved &&
        JSON.stringify(publishableContentSectionSchema.parse(saved)) === JSON.stringify(section) &&
        setArticleMarkdownReference(document, section, alias).markdown ===
          document.source.slice(from, to)
      ) {
        setAttachment(null)
        return
      }
      // A new alias preserves the old target and caption for Markdown undo and redo.
      const reference = setArticleMarkdownReference(document, section)
      next = reference.document
      insert = reference.markdown
      if (!alias) {
        const left =
          before && !before.endsWith('\n\n') ? (before.endsWith('\n') ? '\n' : '\n\n') : ''
        const right =
          after && !after.startsWith('\n\n') ? (after.startsWith('\n') ? '\n' : '\n\n') : ''
        insert = left + insert + right
      }
    }
    const source = before + insert + after
    onChange?.({ ...next, source })
    setAttachment(null)
    // Keep the insertion in the editor's native undo history and restore the caret at the inserted text.
    const view = cm.current?.view
    view?.dispatch({
      changes: { from, to, insert },
      selection: { anchor: from + insert.length },
      annotations: [externalInsertion.of(true), isolateHistory.of('full')],
    })
  }

  function tool(label: string, icon: React.ReactNode, action: (view: EditorView) => void) {
    return (
      <Tooltip title={label}>
        <Button
          type="text"
          className="max-sm:!size-7"
          aria-label={label}
          icon={icon}
          disabled={disabled}
          onClick={() => {
            if (cm.current?.view) action(cm.current.view)
          }}
        />
      </Tooltip>
    )
  }

  return (
    <div className="min-w-0 rounded-[var(--ant-border-radius)] border border-[var(--ant-color-border)] focus-within:border-[var(--ant-color-primary)]">
      {!readonly && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ant-color-border-secondary)] px-2 py-1.5">
          {mode === 'write' && (
            <div
              className="flex flex-wrap items-center"
              role="group"
              aria-label={t('Text formatting')}
            >
              {tool(t('Heading 2'), <Heading2 size={17} />, (view) => formatLines(view, 'h2'))}
              {tool(t('Heading 3'), <Heading3 size={17} />, (view) => formatLines(view, 'h3'))}
              {tool(t('Bold'), <Bold size={16} />, (view) => emphasis(view, '**'))}
              {tool(t('Italic'), <Italic size={16} />, (view) => emphasis(view, '*'))}
              {tool(t('Bulleted list'), <List size={17} />, (view) => formatLines(view, 'ul'))}
              {tool(t('Numbered list'), <ListOrdered size={17} />, (view) =>
                formatLines(view, 'ol')
              )}
              {tool(t('Article link'), <LinkIcon size={16} />, (view) =>
                openAttachment('link', view)
              )}
              {tool(t('Article image'), <ImageIcon size={16} />, (view) =>
                openAttachment('image', view)
              )}
            </div>
          )}
          <Segmented
            className="ms-auto"
            aria-label={t('Article editor mode')}
            value={mode}
            onChange={(next) => setMode(next as 'write' | 'preview')}
            options={[
              { label: t('Write'), value: 'write' },
              { label: t('Preview'), value: 'preview' },
            ]}
          />
        </div>
      )}
      {!readonly && (
        <div hidden={showPreview}>
          <CodeMirror
            ref={cm}
            value={document.source}
            extensions={extensions}
            theme={resolvedTheme}
            placeholder={t('Write or paste your article here…')}
            minHeight="260px"
            maxHeight="580px"
            basicSetup={false}
            indentWithTab={false}
            editable={!disabled}
            readOnly={disabled}
            onChange={(source, update) => {
              if (!update.transactions.some((tr) => tr.annotation(externalInsertion)))
                onChange?.({ ...document, source })
            }}
          />
        </div>
      )}
      {showPreview && parsed && (
        <div className="min-h-40 p-4">
          {parsed.ok ? (
            <ArticleMarkdownPreview sections={parsed.sections} />
          ) : parsed.error === 'empty' ? (
            <span className="text-[var(--ant-color-text-secondary)]">
              {t('Write something to preview your article.')}
            </span>
          ) : (
            <Alert type="warning" showIcon title={articleMarkdownErrorMessage(parsed, t)} />
          )}
        </div>
      )}
      {attachment && (
        <ArticleReferenceDialog
          kind={attachment.kind}
          label={attachment.label}
          reference={attachment.alias ? document.references[attachment.alias] : undefined}
          onCancel={() => setAttachment(null)}
          onApply={applyAttachment}
        />
      )}
    </div>
  )
}
