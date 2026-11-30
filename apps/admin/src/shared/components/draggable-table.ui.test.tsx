import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { Input } from 'antd'
import { describe, expect, it, rstest } from '@rstest/core'
import { DraggableTable } from './draggable-table'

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

type Row = {
  id: number
  name: string
}

const columns = [{ title: '名称', dataIndex: 'name', key: 'name' }]
const dataSource = [
  { id: 1, name: '课件一' },
  { id: 2, name: '课件二' },
]

const mockRowRect = (row: HTMLTableRowElement, top: number) => {
  row.getBoundingClientRect = () =>
    ({
      x: 0,
      y: top,
      width: 320,
      height: 40,
      top,
      right: 320,
      bottom: top + 40,
      left: 0,
      toJSON: () => ({}),
    }) as DOMRect
}

describe('DraggableTable', () => {
  it('uses a dedicated drag handle instead of the entire row as the activator', () => {
    render(
      <DraggableTable<Row>
        rowKey="id"
        columns={columns}
        dataSource={dataSource}
        pagination={false}
      />
    )

    expect(screen.getAllByRole('button', { name: '拖拽排序' })).toHaveLength(2)

    const dataRow = screen.getByText('课件一').closest('tr')
    expect(dataRow?.getAttribute('role')).toBeNull()
    expect(dataRow?.hasAttribute('tabindex')).toBe(false)
  })

  it('supports a custom drag column title and width', () => {
    const { container } = render(
      <DraggableTable<Row>
        rowKey="id"
        columns={columns}
        dataSource={dataSource}
        pagination={false}
        dragColumnTitle="排序"
        dragColumnWidth={72}
      />
    )

    expect(screen.getByRole('columnheader', { name: '排序' })).toBeTruthy()
    expect(container.querySelector('colgroup col')?.getAttribute('style')).toContain('width: 72px')
  })

  it('does not render a configured drag column when dragging is disabled', () => {
    render(
      <DraggableTable<Row>
        rowKey="id"
        columns={columns}
        dataSource={dataSource}
        pagination={false}
        draggable={false}
        dragColumnTitle="排序"
        dragColumnWidth={72}
      />
    )

    expect(screen.queryByRole('button', { name: '拖拽排序' })).toBeNull()
    expect(screen.queryByRole('columnheader', { name: '排序' })).toBeNull()
  })

  it('sorts rows only after dragging the dedicated handle', () => {
    const onSort = rstest.fn()
    render(
      <React.StrictMode>
        <DraggableTable<Row>
          rowKey="id"
          columns={columns}
          dataSource={dataSource}
          pagination={false}
          onSort={onSort}
        />
      </React.StrictMode>
    )

    const rows = screen.getAllByText(/\u8bfe\u4ef6[\u4e00\u4e8c]/).map((cell) => cell.closest('tr'))
    mockRowRect(rows[0] as HTMLTableRowElement, 0)
    mockRowRect(rows[1] as HTMLTableRowElement, 40)

    const firstHandle = screen.getAllByRole('button', { name: '拖拽排序' })[0]
    fireEvent.pointerDown(firstHandle, {
      pointerId: 1,
      isPrimary: true,
      button: 0,
      clientX: 16,
      clientY: 20,
    })
    fireEvent.pointerMove(document, {
      pointerId: 1,
      isPrimary: true,
      clientX: 16,
      clientY: 30,
    })
    fireEvent.pointerMove(document, {
      pointerId: 1,
      isPrimary: true,
      clientX: 16,
      clientY: 60,
    })
    fireEvent.pointerUp(document, {
      pointerId: 1,
      isPrimary: true,
      clientX: 16,
      clientY: 60,
    })

    expect(onSort).toHaveBeenCalledWith([
      { id: 2, name: '课件二' },
      { id: 1, name: '课件一' },
    ])
    expect(onSort).toHaveBeenCalledTimes(1)
  })

  it('replaces selected input text without starting a sort', () => {
    const onSort = rstest.fn()
    const inputColumns = [
      {
        title: '名称',
        dataIndex: 'name',
        key: 'name',
        render: (value: string, row: Row) => (
          <Input aria-label={`课件名称-${row.id}`} defaultValue={value} />
        ),
      },
    ]
    render(
      <DraggableTable<Row>
        rowKey="id"
        columns={inputColumns}
        dataSource={dataSource}
        pagination={false}
        onSort={onSort}
      />
    )

    const input = screen.getByRole('textbox', { name: '课件名称-1' }) as HTMLInputElement
    const rows = screen.getAllByRole('textbox').map((textbox) => textbox.closest('tr'))
    mockRowRect(rows[0] as HTMLTableRowElement, 0)
    mockRowRect(rows[1] as HTMLTableRowElement, 40)

    input.setSelectionRange(0, 2)
    fireEvent.pointerDown(input, {
      pointerId: 1,
      isPrimary: true,
      button: 0,
      clientX: 80,
      clientY: 20,
    })
    fireEvent.pointerMove(document, {
      pointerId: 1,
      isPrimary: true,
      clientX: 120,
      clientY: 60,
    })
    input.setRangeText('替代', 0, 2, 'end')
    fireEvent.input(input, { target: { value: input.value } })
    fireEvent.pointerUp(document, {
      pointerId: 1,
      isPrimary: true,
      clientX: 120,
      clientY: 60,
    })

    expect(input.value).toBe('替代一')
    expect(onSort).not.toHaveBeenCalled()
  })
})
