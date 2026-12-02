import type { ArticleContentSection } from '@shoppp/contracts'
import { page } from '@rstest/browser'
import { afterEach, describe, expect, it } from '@rstest/core'
import { cleanup, screen, waitFor } from '@testing-library/react'
import { ConfigProvider } from 'antd'
import React, { useState } from 'react'
import { installBrowserApi, renderI18nBrowser } from '../../test/i18n-browser-fixture'
import { createArticleMarkdownDocument, readArticleMarkdown } from './article-markdown-document'
import { ArticleMarkdownEditor } from './article-markdown-editor'

void React

let api: ReturnType<typeof installBrowserApi> | undefined
afterEach(() => {
  cleanup()
  api?.restore()
})

const targets = [
  { id: 'page.care', kind: 'page', name: 'Care guide', path: '/pages/care' },
  { id: 'page.studio', kind: 'page', name: 'Our studio', path: '/pages/studio' },
]
const photo = {
  id: 'media.linen',
  alt: 'Linen weave',
  productName: 'Fabric',
  src: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==',
  height: 1,
  width: 1,
}

function mount(sections: ArticleContentSection[] = [], readonly = false) {
  let current = createArticleMarkdownDocument(sections)
  api = installBrowserApi((request) => {
    if (request.url === '/admin/content/media') return { data: { data: [photo] } }
    if (request.url === '/admin/content/resources')
      return {
        data: {
          data: targets,
          page: 1,
          pageSize: 20,
          total: targets.length,
          selectedResource:
            targets.find((target) => target.id === request.params?.selected) ?? null,
        },
      }
    throw Error('Unexpected request ' + request.url)
  })
  function Controlled() {
    const [value, setValue] = useState(current)
    return (
      <ArticleMarkdownEditor
        value={value}
        disabled={readonly}
        readonly={readonly}
        onChange={(next) => {
          current = next
          setValue(next)
        }}
      />
    )
  }
  renderI18nBrowser(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <Controlled />
    </ConfigProvider>,
    [],
    'en-US'
  )
  return {
    source: () => current.source,
    sections: () => {
      const parsed = readArticleMarkdown(current, current.source)
      if (parsed.ok === false)
        throw Error(`Expected valid Markdown on line ${parsed.line}: ${parsed.error}`)
      return parsed.sections
    },
  }
}

const editor = () => page.getByRole('textbox', { name: 'Article Markdown' })
const button = (name: string) => page.getByRole('button', { name, exact: true })
const mode = (name: 'Preview' | 'Write') => page.getByText(name, { exact: true }).click()

async function choose(label: string, option: string) {
  await page.getByRole('combobox', { name: new RegExp(`^(?:\\* )?${label}$`) }).click()
  await page.getByText(option, { exact: true }).click()
}

describe('Article Markdown in Chromium', () => {
  it('formats a selected phrase, previews it, and undoes it back in the editor', async () => {
    const draft = mount([{ id: 'section.lead', kind: 'paragraph', text: 'Winter linen' }])
    await editor().press('ControlOrMeta+a')
    await button('Bold').click()
    await waitFor(() => expect(draft.source()).toBe('**Winter linen**'))
    await mode('Preview')
    expect(screen.getByRole('article').querySelector('strong')?.textContent).toBe('Winter linen')
    await mode('Write')
    await editor().press('ControlOrMeta+z')
    await waitFor(() => expect(draft.source()).toBe('Winter linen'))
    expect(draft.sections()).toEqual([
      { id: 'section.lead', kind: 'paragraph', text: 'Winter linen' },
    ])
  })

  it('uses a named store link and can undo a change of destination', async () => {
    const draft = mount()
    await button('Article link').click()
    await page.getByLabel('Link label', { exact: true }).fill('Read more')
    await choose('Destination type', 'Internal resource')
    await choose('Link destination', 'Care guide · /pages/care')
    await choose('Open behavior', 'New window')
    await button('Insert').click()
    await waitFor(() =>
      expect(draft.sections()[0]).toMatchObject({
        kind: 'link',
        link: {
          label: 'Read more',
          target: { kind: 'internal', reference: { id: 'page.care' } },
          targetBehavior: 'new-window',
        },
      })
    )
    const original = draft.sections()
    expect(draft.source()).not.toContain('page.care')
    await mode('Preview')
    await expect.element(page.getByText('/pages/care', { exact: true })).toBeVisible()
    await mode('Write')
    await button('Article link').click()
    await choose('Link destination', 'Our studio · /pages/studio')
    await button('Apply').click()
    await waitFor(() =>
      expect(draft.sections()[0]).toMatchObject({
        id: original[0].id,
        kind: 'link',
        link: { target: { reference: { id: 'page.studio' } } },
      })
    )
    await editor().press('ControlOrMeta+z')
    await waitFor(() => expect(draft.sections()).toEqual(original))
    await editor().press('ControlOrMeta+Shift+z')
    await waitFor(() =>
      expect(draft.sections()[0]).toMatchObject({
        id: original[0].id,
        kind: 'link',
        link: { target: { reference: { id: 'page.studio' } } },
      })
    )
  })

  it('inserts a library image and edits its description and caption in place', async () => {
    const draft = mount()
    await button('Article image').click()
    await choose('Image', 'Fabric · Linen weave')
    await page.getByLabel('Image description', { exact: true }).fill('Close-up')
    await page.getByLabel('Caption', { exact: true }).fill('Weaving in the studio')
    await button('Insert').click()
    await waitFor(() =>
      expect(draft.sections()[0]).toMatchObject({
        kind: 'image',
        assetId: photo.id,
        alt: 'Close-up',
        caption: 'Weaving in the studio',
      })
    )
    const original = draft.sections()
    expect(draft.source()).not.toContain(photo.id)
    await button('Article image').click()
    await page.getByLabel('Image description', { exact: true }).fill('Linen details')
    await page.getByLabel('Caption', { exact: true }).fill('Our summer collection')
    await button('Apply').click()
    await mode('Preview')
    await expect
      .element(page.getByRole('img', { name: 'Linen details', exact: true }))
      .toBeVisible()
    expect(screen.getByRole('article').querySelector('figcaption')?.textContent).toBe(
      'Our summer collection'
    )
    expect(draft.sections()).toEqual([
      { ...original[0], alt: 'Linen details', caption: 'Our summer collection' },
    ])
    await mode('Write')
    await editor().press('ControlOrMeta+z')
    await waitFor(() => expect(draft.sections()).toEqual(original))
    await editor().press('ControlOrMeta+Shift+z')
    await waitFor(() =>
      expect(draft.sections()).toEqual([
        { ...original[0], alt: 'Linen details', caption: 'Our summer collection' },
      ])
    )
  })

  it('shows formatted read-only content without authoring controls', async () => {
    const record = [
      { kind: 'markdown' as const, id: 'section.text', text: '## Care guide\n\n- Wash\n- Dry' },
    ]
    mount(record, true)
    expect(screen.getByRole('heading', { name: 'Care guide', level: 2 })).toBeTruthy()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.queryByRole('group', { name: 'Text formatting' })).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByText('Write', { exact: true })).toBeNull()
  })

  it('retains unsupported markup as text when switching back from preview', async () => {
    const draft = mount()
    const source = 'Hello\n\n<iframe title="Embedded content"></iframe>'
    await editor().fill(source)
    await waitFor(() => expect(draft.source()).toBe(source))
    await mode('Preview')
    await expect
      .element(
        page.getByText('Line 3: this format is not supported. Use the formatting toolbar.', {
          exact: true,
        })
      )
      .toBeVisible()
    expect(document.querySelector('iframe[title="Embedded content"]')).toBeNull()
    await mode('Write')
    expect(draft.source()).toBe(source)
  })
})
