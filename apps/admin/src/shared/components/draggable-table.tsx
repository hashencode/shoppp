// Shoppp localizes the drag handle and resets row order before rendering replacement data.
import type { DragEndEvent } from '@dnd-kit/core'
import { DndContext, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { restrictToVerticalAxis } from '@dnd-kit/modifiers'
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { HolderOutlined } from '@ant-design/icons'
import { Button, Table } from 'antd'
import type { TableColumnsType, TableProps } from 'antd'
import React, { useContext, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useI18n } from '../contexts/i18n-context'

void React

const DRAGGING_ROW_Z_INDEX = 100

type DraggableRowProps = React.HTMLAttributes<HTMLTableRowElement> & {
  'data-row-key': React.Key
}

type DraggableRowContextValue = Pick<
  ReturnType<typeof useSortable>,
  'attributes' | 'listeners' | 'setActivatorNodeRef'
>

const DraggableRowContext = React.createContext<DraggableRowContextValue | null>(null)

export const normalizeDraggableRowKey = (value: React.Key) => String(value)

const DraggableRow = (props: DraggableRowProps) => {
  const sortableId = normalizeDraggableRowKey(props['data-row-key'])
  const {
    attributes,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: sortableId })
  const contextValue = useMemo(
    () => ({ attributes, listeners, setActivatorNodeRef }),
    [attributes, listeners, setActivatorNodeRef]
  )

  const style: React.CSSProperties = {
    ...props.style,
    transform: CSS.Translate.toString(transform),
    transition,
    ...(isDragging ? { position: 'relative', zIndex: DRAGGING_ROW_Z_INDEX } : {}),
  }

  return (
    <DraggableRowContext.Provider value={contextValue}>
      <tr {...props} ref={setNodeRef} style={style} />
    </DraggableRowContext.Provider>
  )
}

const DragHandle = () => {
  const context = useContext(DraggableRowContext)
  const { t } = useI18n()

  if (!context) {
    return null
  }

  const { setActivatorNodeRef, attributes, listeners } = context
  return (
    <Button
      ref={setActivatorNodeRef}
      type="text"
      size="small"
      className="!cursor-grab active:!cursor-grabbing"
      aria-label={t('Drag to reorder')}
      icon={<HolderOutlined aria-hidden />}
      {...attributes}
      {...listeners}
    />
  )
}

type DraggableTableProps<T extends object> = Omit<TableProps<T>, 'columns' | 'dataSource'> & {
  columns: TableColumnsType<T>
  dataSource: T[]
  draggable?: boolean
  dragColumnTitle?: React.ReactNode
  dragColumnWidth?: number
  onSort?: (list: T[]) => void
}

const resolveRowKey = <T extends object>(
  rowKey: TableProps<T>['rowKey'],
  record: T,
  index: number
) => {
  if (typeof rowKey === 'function') {
    return String(rowKey(record))
  }

  if (typeof rowKey === 'string') {
    const value = record[rowKey as keyof T]
    return String(value ?? index)
  }

  const value = (record as { key?: React.Key }).key
  return String(value ?? index)
}

export const DraggableTable = <T extends object>({
  columns,
  dataSource,
  draggable = true,
  dragColumnTitle,
  dragColumnWidth = 48,
  onSort,
  rowKey,
  scroll,
  ...tableProps
}: DraggableTableProps<T>) => {
  const [order, setOrder] = useState({ source: dataSource, rows: dataSource })
  if (order.source !== dataSource) {
    setOrder({ source: dataSource, rows: dataSource })
  }
  const sortedDataSource = order.rows
  const sortedDataSourceRef = useRef(dataSource)
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  )

  useLayoutEffect(() => {
    sortedDataSourceRef.current = dataSource
  }, [dataSource])

  const resolvedRowKey = rowKey ?? 'key'
  const itemKeys = useMemo(
    () => sortedDataSource.map((item, index) => resolveRowKey(resolvedRowKey, item, index)),
    [resolvedRowKey, sortedDataSource]
  )
  const resolvedColumns = useMemo<TableColumnsType<T>>(
    () =>
      draggable
        ? [
            {
              key: '__drag_handle__',
              title: dragColumnTitle,
              width: dragColumnWidth,
              align: 'center',
              render: () => <DragHandle />,
            },
            ...columns,
          ]
        : columns,
    [columns, dragColumnTitle, dragColumnWidth, draggable]
  )

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || normalizeDraggableRowKey(active.id) === normalizeDraggableRowKey(over.id)) {
      return
    }

    const current = sortedDataSourceRef.current
    const activeId = normalizeDraggableRowKey(active.id)
    const overId = normalizeDraggableRowKey(over.id)
    const activeIndex = current.findIndex(
      (item, index) => resolveRowKey(resolvedRowKey, item, index) === activeId
    )
    const overIndex = current.findIndex(
      (item, index) => resolveRowKey(resolvedRowKey, item, index) === overId
    )

    if (activeIndex < 0 || overIndex < 0) {
      return
    }

    const next = arrayMove(current, activeIndex, overIndex)
    sortedDataSourceRef.current = next
    setOrder({ source: dataSource, rows: next })
    onSort?.(next)
  }

  if (!draggable) {
    return (
      <Table<T>
        rowKey={resolvedRowKey}
        columns={resolvedColumns}
        dataSource={sortedDataSource}
        scroll={scroll ?? { x: 'max-content' }}
        {...tableProps}
      />
    )
  }

  return (
    <DndContext sensors={sensors} modifiers={[restrictToVerticalAxis]} onDragEnd={handleDragEnd}>
      <SortableContext items={itemKeys} strategy={verticalListSortingStrategy}>
        <Table<T>
          rowKey={resolvedRowKey}
          components={{ body: { row: DraggableRow } }}
          columns={resolvedColumns}
          dataSource={sortedDataSource}
          scroll={scroll ?? { x: 'max-content' }}
          {...tableProps}
        />
      </SortableContext>
    </DndContext>
  )
}
