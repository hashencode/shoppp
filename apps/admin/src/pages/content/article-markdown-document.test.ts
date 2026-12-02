import { describe, expect, it } from '@rstest/core'
import type { ArticleContentSection } from '@shoppp/contracts'
import {
  articleMarkdownReferenceLine,
  createArticleMarkdownDocument,
  readArticleMarkdown,
  setArticleMarkdownReference,
  type ArticleMarkdownReference,
} from './article-markdown-document'

const image: ArticleMarkdownReference = {
  id: 'section.photo',
  kind: 'image',
  assetId: 'media.archived',
  alt: 'Linen [blue] & undyed',
  caption: 'The original caption.',
}
const internalLink: ArticleMarkdownReference = {
  id: 'section.link',
  kind: 'link',
  link: {
    label: 'Care guide',
    target: { kind: 'internal', reference: { kind: 'page', id: 'page.care' } },
    targetBehavior: 'new-window',
  },
}
const externalLink: ArticleMarkdownReference = {
  id: 'section.shop',
  kind: 'link',
  link: {
    label: 'Our stockists',
    target: { kind: 'external', url: 'https://example.test/stores' },
    targetBehavior: 'same-window',
  },
}
const paragraph = (id: string, text: string): ArticleContentSection => ({
  id,
  kind: 'paragraph',
  text,
})

describe('article Markdown document', () => {
  it('retains old literal text, multiline sections, image captions, links and identifiers through editing around them', () => {
    const old = [
      { id: 'section.title', kind: 'heading', level: 3, text: '**Hello** #1' },
      paragraph(
        'section.legacy',
        'A literal [link](https://example.test), a > sign, \\ and &#10;.\r\n\nSecond line.'
      ),
      paragraph('section.brackets', '[Asset][image-1]'),
      image,
      internalLink,
      externalLink,
    ] satisfies ArticleContentSection[]
    const document = createArticleMarkdownDocument(old)
    expect(document.source).toContain('### ')
    expect(document.source).toContain('[Care guide][link-1]')
    expect(document.source).toContain('[Our stockists](https://example.test/stores)')
    for (const hidden of ['media.archived', 'page.care', 'section.photo'])
      expect(document.source).not.toContain(hidden)
    expect(readArticleMarkdown(document, document.source)).toEqual({ ok: true, sections: old })
    const result = readArticleMarkdown(document, 'A new introduction.\n\n' + document.source)
    expect(result.ok && result.sections.slice(1)).toEqual(old)
    expect(result.ok && result.sections[0]).toMatchObject({
      kind: 'paragraph',
      text: 'A new introduction.',
    })
  })

  it('preserves identifiers on exact reorders and gives inserted sections repeatable unused identifiers', () => {
    const original = [
      paragraph('section.a', 'First'),
      paragraph('section.b', 'Same'),
      paragraph('section.markdown-1', 'Same'),
      paragraph('section.c', 'Third'),
    ]
    const document = createArticleMarkdownDocument(original)
    const source = 'Third\n\nFresh opening\n\nSame\n\nSame\n\n**Revised first**\n\nNew conclusion.'
    const before = readArticleMarkdown(document, source)
    expect(before).toEqual(readArticleMarkdown({ ...document, source }, source))
    expect(before.ok && before.sections.map((x) => x.id)).toEqual([
      'section.c',
      'section.a',
      'section.b',
      'section.markdown-1',
      'section.markdown-2',
      'section.markdown-3',
    ])
  })

  it('treats headings and paragraphs as their original types, and retains formatted Markdown and list order', () => {
    const document = createArticleMarkdownDocument([])
    const result = readArticleMarkdown(
      document,
      '## Fabric care\n\nCold water first.\n\n**Gentle** and *slow*, with [instructions](https://example.test/help).\n\n3. Wash\n4. Dry\n\n[Studio](https://example.test)'
    )
    expect(result.ok && result.sections).toMatchObject([
      { kind: 'heading', level: 2, text: 'Fabric care' },
      { kind: 'paragraph', text: 'Cold water first.' },
      {
        kind: 'markdown',
        text: '**Gentle** and *slow*, with [instructions](https://example.test/help).',
      },
      { kind: 'markdown', text: '3. Wash\n4. Dry' },
      {
        kind: 'link',
        link: {
          label: 'Studio',
          target: { kind: 'external', url: 'https://example.test' },
          targetBehavior: 'same-window',
        },
      },
    ])
    if (!result.ok) throw Error('Expected a valid article')
    const reopened = createArticleMarkdownDocument(result.sections)
    expect(readArticleMarkdown(reopened, reopened.source)).toEqual(result)
  })

  it('keeps all paragraphs in a published Markdown section together when neighboring text changes', () => {
    const rich: ArticleContentSection = {
      kind: 'markdown',
      id: 'section.story',
      text: '## Old heading\n\n**Published** together.\n\n- One\n- Two',
    }
    const document = createArticleMarkdownDocument([paragraph('section.first', 'Intro'), rich])
    expect(readArticleMarkdown(document, document.source.replace('Intro', 'New intro'))).toEqual({
      ok: true,
      sections: [paragraph('section.first', 'New intro'), rich],
    })
  })

  it('reopens adjacent list sections with their original boundaries when another paragraph is edited', () => {
    const lists: ArticleContentSection[] = [
      { kind: 'markdown', id: 'section.first-list', text: '## Morning\n\n- Wash\n- Dry' },
      { kind: 'markdown', id: 'section.second-list', text: '- Press\n- Store' },
    ]
    const document = createArticleMarkdownDocument([paragraph('section.lead', 'Lead'), ...lists])
    expect(readArticleMarkdown(document, document.source.replace('Lead', 'Updated lead'))).toEqual({
      ok: true,
      sections: [paragraph('section.lead', 'Updated lead'), ...lists],
    })
  })

  it('inserts and edits managed attachments by a short alias; changing its label retains other metadata', () => {
    const added = setArticleMarkdownReference(createArticleMarkdownDocument([]), image)
    expect(added.alias).toBe('image-1')
    expect(articleMarkdownReferenceLine(added.markdown)).toEqual({
      alias: 'image-1',
      kind: 'image',
      label: image.alt,
    })
    const replaced = setArticleMarkdownReference(
      added.document,
      { ...image, assetId: 'media.next', caption: 'Updated caption.' },
      added.alias
    )
    const updated = readArticleMarkdown(replaced.document, '![A new caption label][image-1]')
    expect(updated).toEqual({
      ok: true,
      sections: [
        {
          ...image,
          assetId: 'media.next',
          caption: 'Updated caption.',
          alt: 'A new caption label',
        },
      ],
    })
    const withLink = setArticleMarkdownReference(replaced.document, internalLink)
    expect(
      readArticleMarkdown(withLink.document, '[Visit us][link-1]\n\n' + replaced.markdown)
    ).toMatchObject({
      ok: true,
      sections: [
        { ...internalLink, link: { ...internalLink.link, label: 'Visit us' } },
        { ...image, assetId: 'media.next', caption: 'Updated caption.' },
      ],
    })
    expect(readArticleMarkdown(withLink.document, 'Only text now.')).toMatchObject({
      ok: true,
      sections: [{ kind: 'paragraph' }],
    })
  })

  it('keeps existing HTTPS links that open in another window and preserves special label characters', () => {
    const label = '[Catalog] \\ line\n& entries &#10;'
    const link = {
      ...externalLink,
      link: { ...externalLink.link, label, targetBehavior: 'new-window' as const },
    }
    const document = createArticleMarkdownDocument([link])
    expect(articleMarkdownReferenceLine(document.source)?.label).toBe(label)
    expect(readArticleMarkdown(document, document.source)).toEqual({ ok: true, sections: [link] })
  })

  it.each([
    ['![Missing][image-9]', 'unknown-reference'],
    ['![Broken][image-1', 'unknown-reference'],
    ['[Broken][lost-target]', 'unknown-reference'],
    ['[Wrong kind][image-1]', 'unknown-reference'],
    ['![Changed][image-1] inside text', 'unknown-reference'],
    ['![Image](https://example.test/picture.jpg)', 'unsupported'],
    ['<iframe src="https://example.test"></iframe>', 'unsupported'],
    ['# Another page title', 'unsupported'],
    ['```js\n123\n```', 'unsupported'],
    ['[Unsafe](http://example.test)', 'unsafe-link'],
    ['~~Deleted~~', 'unsupported'],
    ['| first | second |\n|---|---|\n| third | fourth |', 'unsupported'],
  ])('identifies invalid Markdown on its actual line: %s', (line, error) => {
    const document = createArticleMarkdownDocument([image])
    expect(readArticleMarkdown(document, 'Intro\n\n' + line)).toEqual({ ok: false, line: 3, error })
  })

  it('prevents duplicates and enforces settled article limits', () => {
    const document = createArticleMarkdownDocument([image])
    expect(readArticleMarkdown(document, document.source + '\n\n' + document.source)).toEqual({
      ok: false,
      line: 3,
      error: 'duplicate-reference',
    })
    expect(readArticleMarkdown(document, '   ')).toEqual({ ok: false, line: 1, error: 'empty' })
    expect(readArticleMarkdown(document, Array(41).fill('Hello').join('\n\n'))).toEqual({
      ok: false,
      line: 81,
      error: 'limit',
    })
    expect(readArticleMarkdown(document, 'ok\n\n' + 'a'.repeat(5001))).toEqual({
      ok: false,
      line: 3,
      error: 'limit',
    })
  })
})
