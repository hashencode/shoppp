import React, { useState } from 'react'
import type { StorefrontLink } from '@shoppp/contracts'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from '@rstest/core'
import { useI18n } from '../../shared/contexts/i18n-context'
import { renderInLocale } from '../../test/render-in-locale'
import { StorefrontLinkEditor } from './storefront-link-editor'

void React
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}
const Harness = ({ missing = false }: { missing?: boolean }) => {
  const [value, setValue] = useState<StorefrontLink>({
    label: 'Merchant CTA 中文',
    target: {
      kind: 'internal',
      reference: { id: missing ? 'missing-id' : 'page-shop', kind: 'page' },
    },
    targetBehavior: 'same-window',
  })
  const { locale, setLocale } = useI18n()
  return (
    <>
      <button onClick={() => setLocale(locale === 'zh-CN' ? 'en-US' : 'zh-CN')}>
        Switch language
      </button>
      <StorefrontLinkEditor
        disabled={false}
        label="CTA"
        onChange={setValue}
        allowedTargets={['page', 'article', 'external']}
        resources={[
          { id: 'page-shop', kind: 'page', label: 'Shop 中文', path: '/shop/raw-path' },
          { id: 'article-1', kind: 'article', label: 'Story raw', path: '/journal/story' },
        ]}
        value={value}
      />
      <output>{JSON.stringify(value)}</output>
    </>
  )
}
const choose = async (name: string, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name }))
  fireEvent.click((await screen.findAllByText(option)).at(-1)!)
}

describe('StorefrontLinkEditor', () => {
  it('should localize destination controls without translating labels, URLs or target behavior values', async () => {
    renderInLocale(<Harness />, 'zh-CN')
    expect((screen.getByRole('textbox', { name: 'CTA 文字' }) as HTMLInputElement).value).toBe(
      'Merchant CTA 中文'
    )
    expect(screen.getByText('Shop 中文')).toBeTruthy()
    await choose('CTA 目标', 'Story raw')
    expect(screen.getByRole('status').textContent).toContain('"kind":"article"')
    await choose('CTA 目标', '外部网址')
    fireEvent.change(screen.getByRole('textbox', { name: 'CTA 外部 URL' }), {
      target: { value: 'https://example.test/raw/path?q=Merchant' },
    })
    expect(JSON.parse(screen.getByRole('status').textContent!)).toEqual({
      label: 'Merchant CTA 中文',
      target: { kind: 'external', url: 'https://example.test/raw/path?q=Merchant' },
      targetBehavior: 'new-window',
    })
    const before = screen.getByRole('status').textContent
    fireEvent.click(screen.getByRole('button', { name: 'Switch language' }))
    expect(
      (screen.getByRole('textbox', { name: 'CTA external URL' }) as HTMLInputElement).value
    ).toBe('https://example.test/raw/path?q=Merchant')
    expect(screen.getByRole('status').textContent).toBe(before)
    await choose('CTA destination', 'Shop 中文')
    expect(JSON.parse(screen.getByRole('status').textContent!)).toEqual({
      label: 'Merchant CTA 中文',
      target: { kind: 'internal', reference: { id: 'page-shop', kind: 'page' } },
      targetBehavior: 'same-window',
    })
  })
  it('should explain a missing destination and allow a replacement in Chinese', async () => {
    renderInLocale(<Harness missing />, 'zh-CN')
    expect(screen.getByText('所选目标已不可用，请重新选择。')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('missing-id')
    await choose('CTA 目标', 'Shop 中文')
    await waitFor(() => expect(screen.queryByText('所选目标已不可用，请重新选择。')).toBeNull())
    expect(screen.getByRole('status').textContent).toContain('"id":"page-shop"')
  })
})
