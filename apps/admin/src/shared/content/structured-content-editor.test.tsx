import React from 'react'
import type { StorefrontContentSection } from '@shoppp/contracts'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, rstest } from '@rstest/core'

import { StructuredContentEditor } from './structured-content-editor'

void React

if (!window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver
}

describe('StructuredContentEditor', () => {
  it('names image selection and preserves typed image/link edits through labelled fields', () => {
    const onChange = rstest.fn()
    const sections: StorefrontContentSection[] = [
      { id: 'section.image', kind: 'image', assetId: 'media.hero', alt: 'Studio' },
      {
        id: 'section.link',
        kind: 'link',
        link: {
          label: 'Visit',
          target: { kind: 'external', url: 'https://example.com' },
          targetBehavior: 'new-window',
        },
      },
    ]
    const { rerender } = render(<StructuredContentEditor value={sections} onChange={onChange} />)
    expect(screen.getByRole('combobox', { name: '图片素材' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('图片替代文本'), {
      target: { value: 'Studio entrance' },
    })
    expect(onChange.mock.calls[0]?.[0]).toEqual([
      { ...sections[0], alt: 'Studio entrance' },
      sections[1],
    ])
    fireEvent.change(screen.getByLabelText('HTTPS URL'), {
      target: { value: 'https://example.com/studio' },
    })
    expect(onChange.mock.calls[1]?.[0]?.[1]).toEqual({
      id: 'section.link',
      kind: 'link',
      link: {
        label: 'Visit',
        target: { kind: 'external', url: 'https://example.com/studio' },
        targetBehavior: 'new-window',
      },
    })
    rerender(<StructuredContentEditor value={sections} onChange={onChange} disabled />)
    expect(screen.queryByRole('button', { name: '添加内容块' })).toBeNull()
    expect(screen.queryByRole('button', { name: /上移|下移|移除/ })).toBeNull()
  })

  it('offers the policy block types and emits a new paragraph', async () => {
    const onChange = rstest.fn()
    render(<StructuredContentEditor value={[]} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: '添加内容块' }))
    for (const name of ['标题', '段落', '列表', '图片', '链接']) {
      expect(await screen.findByRole('menuitem', { name })).toBeTruthy()
    }
    fireEvent.click(screen.getByRole('menuitem', { name: '段落' }))
    expect(onChange.mock.calls[0]?.[0]).toMatchObject([{ kind: 'paragraph', text: '' }])
  })

  it('moves a complete block with its existing key and edits it at the new position', () => {
    const sections: StorefrontContentSection[] = [
      { id: 'section.first', kind: 'paragraph', text: 'First draft' },
      { id: 'section.second', kind: 'paragraph', text: 'Second draft' },
    ]
    const onChange = rstest.fn()
    const { rerender } = render(<StructuredContentEditor value={sections} onChange={onChange} />)
    const second = within(screen.getAllByRole('listitem')[1]!)
    expect((second.getByRole('button', { name: /下移/ }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(second.getByRole('button', { name: /上移/ }))
    const reordered = onChange.mock.calls[0]![0] as StorefrontContentSection[]
    expect(reordered).toEqual([sections[1], sections[0]])
    rerender(<StructuredContentEditor value={reordered} onChange={onChange} />)
    const first = within(screen.getAllByRole('listitem')[0]!)
    fireEvent.change(first.getByRole('textbox'), { target: { value: 'Second revised' } })
    expect(onChange.mock.calls[1]?.[0]).toEqual([
      { ...sections[1], text: 'Second revised' },
      sections[0],
    ])
    fireEvent.click(first.getByRole('button', { name: /移除/ }))
    expect(onChange.mock.calls[2]?.[0]).toEqual([sections[0]])
  })

  it('clamps pasted list content to the section contract', () => {
    const onChange = rstest.fn()
    render(
      <StructuredContentEditor
        value={[{ id: 'section.list', kind: 'list', items: [''] }]}
        onChange={onChange}
      />
    )

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: [`a`.repeat(700), ...Array.from({ length: 24 }, (_, index) => `item ${index}`)].join(
          '\n'
        ),
      },
    })

    const emitted = onChange.mock.calls[0]?.[0]?.[0]
    expect(emitted.items).toHaveLength(20)
    expect(emitted.items[0]).toHaveLength(500)
  })

  it('limits publishable Content to the audited sections and emits typed links', async () => {
    const onChange = rstest.fn()
    render(<StructuredContentEditor contentMode="publishable" value={[]} onChange={onChange} />)

    fireEvent.click(screen.getByRole('button', { name: '添加内容块' }))
    expect(await screen.findByRole('menuitem', { name: '链接' })).toBeTruthy()
    expect(screen.queryByRole('menuitem', { name: '列表' })).toBeNull()
    fireEvent.click(screen.getByRole('menuitem', { name: '链接' }))
    expect(onChange.mock.calls[0]?.[0]).toMatchObject([
      {
        kind: 'link',
        link: { target: { kind: 'external' }, targetBehavior: 'same-window' },
      },
    ])
  })
})
