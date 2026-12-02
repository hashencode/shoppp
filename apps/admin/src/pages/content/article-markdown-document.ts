import {
  articleContentDocumentSchema,
  parseArticleMarkdown,
  type ArticleContentSection,
} from '@shoppp/contracts'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { toMarkdown } from 'mdast-util-to-markdown'

export type ArticleMarkdownReference = Extract<ArticleContentSection, { kind: 'link' | 'image' }>
type Entry = { section: ArticleContentSection; source: string; alias?: string }

export type ArticleMarkdownDocument = {
  source: string
  references: Readonly<Record<string, ArticleMarkdownReference>>
  original: readonly Entry[]
}

type ReadError =
  | 'unsupported'
  | 'unsafe-link'
  | 'unknown-reference'
  | 'duplicate-reference'
  | 'limit'
  | 'empty'
  | 'invalid'

export type ArticleMarkdownReadResult =
  { ok: true; sections: ArticleContentSection[] } | { ok: false; line: number; error: ReadError }

const normalizeNewlines = (source: string) => source.replace(/\r\n?/g, '\n')
const referenceLine = /^[ \t]*(!?)\[((?:\\.|[^[\]\\\r\n])*)\]\[((?:image|link)-[1-9]\d*)\][ \t]*$/u

export function articleMarkdownReferenceLine(line: string) {
  const match = referenceLine.exec(line)
  if (!match) return undefined
  return {
    alias: match[3],
    kind: match[1] ? ('image' as const) : ('link' as const),
    label: match[2]
      .replace(/\\([\\[\]])/g, '$1')
      .replace(/&#10;/g, '\n')
      .replace(/&#13;/g, '\r')
      .replace(/&amp;/g, '&'),
  }
}

function formatReference(section: ArticleMarkdownReference, alias: string) {
  const label = section.kind === 'image' ? section.alt : section.link.label
  const escaped = label
    .replace(/&/g, '&amp;')
    .replace(/\r/g, '&#13;')
    .replace(/\n/g, '&#10;')
    .replace(/[\\[\]]/g, '\\$&')
  return `${section.kind === 'image' ? '!' : ''}[${escaped}][${alias}]`
}

function nextAlias(references: ArticleMarkdownDocument['references'], kind: 'image' | 'link') {
  let ordinal = 1
  while (Object.hasOwn(references, `${kind}-${ordinal}`)) ordinal++
  return `${kind}-${ordinal}`
}

export function setArticleMarkdownReference(
  document: ArticleMarkdownDocument,
  section: ArticleMarkdownReference,
  alias = nextAlias(document.references, section.kind)
) {
  return {
    alias,
    document: { ...document, references: { ...document.references, [alias]: section } },
    markdown: formatReference(section, alias),
  }
}

function serialize(section: ArticleContentSection): string {
  if (section.kind === 'markdown') return section.text
  if (section.kind === 'paragraph' || section.kind === 'heading') {
    const text = { type: 'text' as const, value: section.text }
    const node =
      section.kind === 'paragraph'
        ? { type: 'paragraph' as const, children: [text] }
        : {
            type: 'heading' as const,
            depth: section.level === 2 ? (2 as const) : (3 as const),
            children: [text],
          }
    return toMarkdown(node).trimEnd()
  }
  if (section.kind === 'link' && section.link.target.kind === 'external') {
    return toMarkdown({
      type: 'paragraph',
      children: [
        {
          type: 'link',
          url: section.link.target.url,
          children: [{ type: 'text', value: section.link.label }],
        },
      ],
    }).trimEnd()
  }
  throw new Error('An article attachment needs a reference.')
}

export function createArticleMarkdownDocument(
  sections: readonly ArticleContentSection[]
): ArticleMarkdownDocument {
  const references: Record<string, ArticleMarkdownReference> = {}
  const original = sections.map((section): Entry => {
    if (
      section.kind === 'image' ||
      (section.kind === 'link' &&
        (section.link.target.kind === 'internal' || section.link.targetBehavior === 'new-window'))
    ) {
      const alias = nextAlias(references, section.kind)
      references[alias] = section
      return { section, alias, source: formatReference(section, alias) }
    }
    return { section, source: normalizeNewlines(serialize(section)) }
  })
  return { original, references, source: original.map((entry) => entry.source).join('\n\n') }
}

type Piece = { section: ArticleContentSection; line: number }

// Reserve all exact matches before reusing an edited section's ID. An insertion before a
// surviving paragraph must not take its ID, including when two paragraphs have equal text.
function assignIds(pieces: Piece[], document: ArticleMarkdownDocument) {
  const used = new Set(pieces.map(({ section }) => section.id).filter(Boolean))
  const available = document.original
    .filter(({ alias, section }) => !alias && !used.has(section.id))
    .map(({ section }) => section)
  const reserved = new Set([
    ...used,
    ...document.original.map(({ section }) => section.id),
    ...Object.values(document.references).map((ref) => ref.id),
  ])
  let ordinal = 0
  return pieces.map(({ section }) => {
    if (section.id) return section
    const sameKind = available.findIndex((old) => old.kind === section.kind)
    const previous = available.splice(sameKind < 0 ? 0 : sameKind, 1)[0]
    if (previous) return { ...section, id: previous.id }
    let id: string
    do {
      id = `section.markdown-${++ordinal}`
    } while (reserved.has(id))
    return { ...section, id }
  })
}

// CommonMark joins neighboring lists with the same marker across blank lines. The
// API also accepts independently saved Markdown sections. Keep their original
// boundaries when editing a different section of an existing article.
type SourceRange = {
  type: string
  position: NonNullable<ReturnType<typeof fromMarkdown>['position']>
}

function sourceRanges(text: string, originals: readonly Entry[]): SourceRange[] {
  const nodes = fromMarkdown(text).children
  if (
    !originals.some(({ section }) => section.kind === 'markdown') ||
    !nodes.some((node) => node.type === 'list')
  ) {
    return nodes.map((node) => ({ type: node.type, position: node.position! }))
  }
  const ranges = nodes.flatMap((node) =>
    node.type === 'list' ? node.children.map((item) => item.position!) : [node.position!]
  )
  const ends = new Set(ranges.map(({ end }) => end.offset!))
  const knownStarts = new Set<number>()
  const knownEnds = new Set<number>()
  for (const { start } of ranges) {
    for (const entry of originals) {
      const end = start.offset! + entry.source.length
      if (ends.has(end) && text.startsWith(entry.source, start.offset)) {
        knownStarts.add(start.offset!)
        knownEnds.add(end)
      }
    }
  }
  return nodes.flatMap<SourceRange>((node) => {
    const position = node.position!
    if (node.type !== 'list') return [{ type: node.type, position }]
    const spans: SourceRange[] = []
    let start = position.start
    for (let i = 1; i < node.children.length; i++) {
      const end = node.children[i - 1].position!.end
      const next = node.children[i].position!.start
      if (
        (knownEnds.has(end.offset!) || knownStarts.has(next.offset!)) &&
        next.line > end.line + 1
      ) {
        spans.push({ type: node.type, position: { start, end } })
        start = next
      }
    }
    return [...spans, { type: node.type, position: { start, end: position.end } }]
  })
}

export function readArticleMarkdown(
  document: ArticleMarkdownDocument,
  source: string
): ArticleMarkdownReadResult {
  if (source.length > 256_000) return { ok: false, line: 1, error: 'limit' }
  const text = normalizeNewlines(source)
  const originals = document.original
    .filter((entry) => !entry.alias)
    .sort((a, b) => b.source.length - a.source.length)
  let nodes: ReturnType<typeof sourceRanges>
  try {
    nodes = sourceRanges(text, originals)
  } catch (error) {
    if (error instanceof RangeError) return { ok: false, line: 1, error: 'limit' }
    throw error
  }
  if (!nodes.length) return { ok: false, line: 1, error: 'empty' }
  const ends = new Map(nodes.map((node, index) => [node.position.end.offset!, index]))
  const claimed = new Set<string>()
  const pieces: Piece[] = []

  for (let index = 0; index < nodes.length; index++) {
    const node = nodes[index]
    const { start, end } = node.position!
    const offset = start.offset!
    const line = start.line
    const raw = text.slice(offset, end.offset!)

    // Older paragraphs may have literal Markdown, or several blank-line-separated pieces.
    // Preserve their exact representation and identity when only surrounding text changed.
    const original = originals.find(
      (entry) =>
        !claimed.has(entry.section.id) &&
        text.startsWith(entry.source, offset) &&
        ends.has(offset + entry.source.length)
    )
    if (original) {
      pieces.push({ section: original.section, line })
      claimed.add(original.section.id)
      index = ends.get(offset + original.source.length)!
      continue
    }

    const ref = node.type === 'paragraph' ? articleMarkdownReferenceLine(raw) : undefined
    if (ref) {
      const section = document.references[ref.alias]
      if (!section || section.kind !== ref.kind)
        return { ok: false, line, error: 'unknown-reference' }
      if (claimed.has(section.id)) return { ok: false, line, error: 'duplicate-reference' }
      claimed.add(section.id)
      pieces.push({
        line,
        section:
          section.kind === 'image'
            ? { ...section, alt: ref.label }
            : { ...section, link: { ...section.link, label: ref.label } },
      })
      continue
    }

    // CommonMark treats unresolved reference links as plain text. Staff need to correct
    // a broken attachment in its source line before it can become visible to shoppers.
    const suspectLine = raw
      .split('\n')
      .findIndex((value) =>
        /(?<!\\)\]\[|(?<!\\)\[(?:image|link)-\d|(?<!\\)!\[(?![^\]]*\]\()/.test(value)
      )
    if (suspectLine >= 0) return { ok: false, line: line + suspectLine, error: 'unknown-reference' }

    const parsed = parseArticleMarkdown(raw)
    if (parsed.ok === false) return { ok: false, line: line + parsed.line - 1, error: parsed.error }
    const block = parsed.blocks[0]
    let section: ArticleContentSection = { kind: 'markdown', text: raw, id: '' }
    if (block && (block.kind === 'paragraph' || block.kind === 'heading')) {
      const inline = block.children.length === 1 ? block.children[0] : undefined
      if (inline?.kind === 'text') {
        section =
          block.kind === 'heading'
            ? { kind: 'heading', id: '', level: block.level, text: inline.text }
            : { kind: 'paragraph', id: '', text: inline.text }
      } else if (
        block.kind === 'paragraph' &&
        inline?.kind === 'link' &&
        inline.children.length === 1 &&
        inline.children[0].kind === 'text' &&
        inline.children[0].text.length <= 120
      ) {
        section = {
          kind: 'link',
          id: '',
          link: {
            label: inline.children[0].text,
            target: { kind: 'external', url: inline.href },
            targetBehavior: 'same-window',
          },
        }
      }
    }
    pieces.push({ section, line })
  }
  const sections = assignIds(pieces, document)
  const checked = articleContentDocumentSchema.safeParse(sections)
  if (!checked.success) {
    const issue = checked.error.issues[0]
    const index =
      typeof issue.path[0] === 'number'
        ? issue.path[0]
        : sections.findIndex(
            (_, index) =>
              !articleContentDocumentSchema.safeParse(sections.slice(0, index + 1)).success
          )
    const limit = issue.code === 'too_big' || /exceed|limit/i.test(issue.message)
    return { ok: false, line: pieces[index]?.line ?? 1, error: limit ? 'limit' : 'invalid' }
  }
  return { ok: true, sections: checked.data }
}
