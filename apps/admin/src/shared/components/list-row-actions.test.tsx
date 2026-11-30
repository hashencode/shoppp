import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from '@rstest/core'
import { ListRowActions, type ListRowActionSpec } from './list-row-actions'

void React

if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  })
}

if (!window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  window.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver
}

describe('ListRowActions', () => {
  it('renders direct actions with vertical dividers', () => {
    const actions: ListRowActionSpec[] = [
      { key: 'view', label: '查看', onClick: () => undefined },
      { key: 'edit', label: '修改', onClick: () => undefined },
    ]

    const { container } = render(<ListRowActions actions={actions} />)

    expect(screen.getByRole('button', { name: '查看' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '修改' })).toBeTruthy()
    expect(container.querySelectorAll('.ant-divider-vertical').length).toBe(1)
  })

  it('renders all visible actions directly when action count exceeds four', () => {
    const actions: ListRowActionSpec[] = [
      { key: 'view', label: '查看', onClick: () => undefined },
      { key: 'edit', label: '修改', onClick: () => undefined },
      { key: 'copy', label: '复制', onClick: () => undefined },
      { key: 'disable', label: '禁用', onClick: () => undefined },
      { key: 'delete', label: '删除', onClick: () => undefined },
    ]

    const { container } = render(<ListRowActions actions={actions} />)

    expect(screen.getByRole('button', { name: '查看' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '修改' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '复制' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '禁用' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '删除' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '更多操作' })).toBeNull()
    expect(container.querySelectorAll('.ant-divider-vertical').length).toBe(4)
  })

  it('renders link actions with href metadata', () => {
    const actions: ListRowActionSpec[] = [
      {
        key: 'booking',
        label: '订舱',
        href: 'https://example.com/booking',
        target: '_blank',
        rel: 'noreferrer',
      },
    ]

    render(<ListRowActions actions={actions} />)

    const linkAction = screen.getByRole('link', { name: '订舱' })
    expect(linkAction.getAttribute('href')).toBe('https://example.com/booking')
    expect(linkAction.getAttribute('target')).toBe('_blank')
  })

  it('prefixes internal link actions with the configured app base', () => {
    render(
      <ListRowActions
        appBasePath="/admin"
        actions={[{ key: 'view', label: '查看', href: '/users/1' }]}
      />
    )
    expect(screen.getByRole('link', { name: '查看' }).getAttribute('href')).toBe('/admin/users/1')
  })

  it('wraps dangerous actions with popconfirm', async () => {
    let deleteCount = 0
    const actions: ListRowActionSpec[] = [
      {
        key: 'delete',
        label: '删除',
        danger: true,
        confirm: {
          title: '确认删除这条规则吗？',
          description: '删除后将从当前列表中移除。',
          okText: '确认删除',
          cancelText: '取消',
        },
        onClick: () => {
          deleteCount += 1
        },
      },
    ]

    render(<ListRowActions actions={actions} />)

    fireEvent.click(screen.getByRole('button', { name: '删除' }))
    expect(await screen.findByText('确认删除这条规则吗？')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '确认删除' }))

    await waitFor(() => {
      expect(deleteCount).toBe(1)
    })
  })

  it('supports custom rendered actions inline with later actions', () => {
    const actions: ListRowActionSpec[] = [
      {
        key: 'custom-direct',
        label: '自定义直出',
        render: <button type="button">自定义直出</button>,
      },
      {
        key: 'view',
        label: '查看',
        onClick: () => undefined,
      },
      {
        key: 'edit',
        label: '编辑',
        onClick: () => undefined,
      },
      {
        key: 'disable',
        label: '禁用',
        onClick: () => undefined,
      },
      {
        key: 'custom-overflow',
        label: '自定义后续操作',
        render: <button type="button">自定义后续操作</button>,
      },
    ]

    render(<ListRowActions actions={actions} />)

    expect(screen.getByRole('button', { name: '自定义直出' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '禁用' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '自定义后续操作' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '更多操作' })).toBeNull()
  })

  it('wraps visible actions into independently divided rows', () => {
    const actions: ListRowActionSpec[] = [
      { key: 'view', label: '查看', contentWidth: 30 },
      { key: 'edit', label: '修改', contentWidth: 30 },
      { key: 'copy', label: '复制', contentWidth: 30 },
      { key: 'disable', label: '禁用', contentWidth: 30 },
    ]

    const { container } = render(
      <ListRowActions actions={actions} layoutMode="wrapped" maxRowContentWidth={100} />
    )

    const rows = container.querySelectorAll('[data-list-row-actions-row]')
    expect(rows).toHaveLength(2)
    expect(rows[0]?.textContent).toBe('查看修改')
    expect(rows[1]?.textContent).toBe('复制禁用')
    expect(rows[0]?.querySelectorAll('.ant-divider-vertical')).toHaveLength(1)
    expect(rows[1]?.querySelectorAll('.ant-divider-vertical')).toHaveLength(1)
  })

  it('filters hidden actions before grouping so a short row returns to one line', () => {
    const actions: ListRowActionSpec[] = [
      { key: 'view', label: '查看', contentWidth: 30 },
      { key: 'edit', label: '修改', contentWidth: 86, visible: false },
      { key: 'copy', label: '复制', contentWidth: 86, visible: false },
      { key: 'delete', label: '删除', contentWidth: 30 },
    ]

    const { container } = render(
      <ListRowActions actions={actions} layoutMode="wrapped" maxRowContentWidth={77} />
    )

    const rows = container.querySelectorAll('[data-list-row-actions-row]')
    expect(rows).toHaveLength(1)
    expect(rows[0]?.textContent).toBe('查看删除')
    expect(container.querySelectorAll('.ant-divider-vertical')).toHaveLength(1)
  })

  it('preserves app base, confirm, disabled, link and custom behavior in the second row', async () => {
    let confirmCount = 0
    const actions: ListRowActionSpec[] = [
      { key: 'first-1', label: '首项一', contentWidth: 30 },
      { key: 'first-2', label: '首项二', contentWidth: 30 },
      {
        key: 'confirm',
        label: '确认项',
        contentWidth: 30,
        confirm: { title: '确认执行吗？', okText: '确认执行' },
        onClick: () => {
          confirmCount += 1
        },
      },
      { key: 'disabled', label: '禁用项', contentWidth: 30, disabled: true },
      {
        key: 'link',
        label: '链接项',
        contentWidth: 30,
        href: '/detail/1',
        target: '_blank',
        rel: 'noopener noreferrer',
      },
      {
        key: 'custom',
        label: '自定义项',
        contentWidth: 30,
        render: <button type="button">自定义项</button>,
      },
    ]

    const { container } = render(
      <ListRowActions
        appBasePath="/admin"
        actions={actions}
        layoutMode="wrapped"
        maxRowContentWidth={100}
      />
    )

    expect(container.querySelectorAll('[data-list-row-actions-row]')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: '确认项' }))
    fireEvent.click(await screen.findByRole('button', { name: '确认执行' }))
    await waitFor(() => expect(confirmCount).toBe(1))
    expect((screen.getByRole('button', { name: '禁用项' }) as HTMLButtonElement).disabled).toBe(
      true
    )
    expect(screen.getByRole('link', { name: '链接项' }).getAttribute('href')).toBe(
      '/admin/detail/1'
    )
    expect(screen.getByRole('button', { name: '自定义项' })).toBeTruthy()
  })
})
