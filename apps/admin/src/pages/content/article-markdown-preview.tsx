import {
  parseArticleMarkdown,
  type ArticleContentSection,
  type ArticleMarkdownBlock,
  type ArticleMarkdownInline,
} from '@shoppp/contracts'
import { Button } from 'antd'
import React, { useEffect, useState } from 'react'
import { fetchContentLinkTargets, fetchContentMedia } from '../../services/content/api'
import { useI18n } from '../../shared/contexts/i18n-context'
import type { ArticleMarkdownReference } from './article-markdown-document'

function inline(nodes: ArticleMarkdownInline[]): React.ReactNode {
  return nodes.map((node, i) => {
    if (node.kind === 'text') return node.text
    if (node.kind === 'link')
      return (
        <a key={i} href={node.href} target="_blank" rel="noopener noreferrer">
          {inline(node.children)}
        </a>
      )
    return node.kind === 'strong' ? (
      <strong key={i}>{inline(node.children)}</strong>
    ) : (
      <em key={i}>{inline(node.children)}</em>
    )
  })
}

function blocks(nodes: ArticleMarkdownBlock[]): React.ReactNode {
  return nodes.map((node, i) => {
    if (node.kind === 'list') {
      const items = node.items.map((item, j) => <li key={j}>{blocks(item)}</li>)
      return node.ordered ? (
        <ol key={i} start={node.start}>
          {items}
        </ol>
      ) : (
        <ul key={i}>{items}</ul>
      )
    }
    const Tag = node.kind === 'paragraph' ? 'p' : node.level === 2 ? 'h2' : 'h3'
    return <Tag key={i}>{inline(node.children)}</Tag>
  })
}

function ReferencePreview({ section }: { section: ArticleMarkdownReference }) {
  const { t } = useI18n()
  const [resolved, setResolved] = useState<{ url?: string; failed?: boolean }>({})
  const [attempt, setAttempt] = useState(0)
  const assetId = section.kind === 'image' ? section.assetId : undefined
  const target = section.kind === 'link' ? section.link.target : undefined
  const kind = target?.kind === 'internal' ? target.reference.kind : undefined
  const id = target?.kind === 'internal' ? target.reference.id : undefined
  useEffect(() => {
    if (!assetId && !(kind && id)) return
    let active = true
    const lookup = assetId
      ? fetchContentMedia('', 'content', 1, assetId).then(
          (items) => items.find((item) => item.id === assetId)?.src
        )
      : fetchContentLinkTargets('content', {
          kind: kind!,
          selected: id,
          page: 1,
          pageSize: 1,
          query: '',
        }).then((page) => page.selectedResource?.path)
    void lookup.then(
      (url) => {
        if (active) setResolved({ url, failed: !url })
      },
      () => {
        if (active) setResolved({ failed: true })
      }
    )
    return () => {
      active = false
    }
  }, [assetId, id, kind, attempt])
  const retry = resolved.failed && (
    <Button
      size="small"
      type="link"
      onClick={() => {
        setResolved({})
        setAttempt((x) => x + 1)
      }}
    >
      {t('Retry')}
    </Button>
  )
  if (section.kind === 'link') {
    const { label, target } = section.link
    return (
      <p>
        {target.kind === 'external' ? (
          <a href={target.url} target="_blank" rel="noopener noreferrer">
            {label}
          </a>
        ) : (
          <>
            <span className="text-[var(--ant-color-link)]">{label}</span>{' '}
            <small>
              {resolved.url || (resolved.failed ? t('Selected resource unavailable') : '')}
            </small>
            {retry}
          </>
        )}
      </p>
    )
  }
  return (
    <figure>
      {resolved.url ? (
        <img className="max-h-80 max-w-full object-contain" alt={section.alt} src={resolved.url} />
      ) : (
        <span>
          {section.alt}
          {resolved.failed && <> · {t('Selected image unavailable')}</>}
          {retry}
        </span>
      )}
      {section.caption && <figcaption>{section.caption}</figcaption>}
    </figure>
  )
}

export function ArticleMarkdownPreview({ sections }: { sections: ArticleContentSection[] }) {
  return (
    <article className="min-w-0 space-y-3 break-words [&_a]:text-[var(--ant-color-link)] [&_a]:underline [&_figcaption]:text-[var(--ant-color-text-secondary)] [&_h2]:text-2xl [&_h2]:font-semibold [&_h3]:text-xl [&_h3]:font-semibold [&_li>p]:my-0 [&_ol]:list-decimal [&_ol]:pl-7 [&_p]:whitespace-pre-wrap [&_ul]:list-disc [&_ul]:pl-7">
      {sections.map((section) => {
        if (section.kind === 'markdown') {
          const parsed = parseArticleMarkdown(section.text)
          return parsed.ok ? (
            <React.Fragment key={section.id}>{blocks(parsed.blocks)}</React.Fragment>
          ) : null
        }
        if (section.kind === 'heading')
          return section.level === 2 ? (
            <h2 key={section.id}>{section.text}</h2>
          ) : (
            <h3 key={section.id}>{section.text}</h3>
          )
        if (section.kind === 'paragraph') return <p key={section.id}>{section.text}</p>
        return <ReferencePreview key={section.id} section={section} />
      })}
    </article>
  )
}
