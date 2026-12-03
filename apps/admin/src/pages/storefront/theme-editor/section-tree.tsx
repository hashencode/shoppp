import React, { useState } from 'react'
import { App, Button, Dropdown, Input, Modal, Tree } from 'antd'
import type { MenuProps } from 'antd'
import { EllipsisOutlined, HolderOutlined } from '@ant-design/icons'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  closestCenter,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { KeyboardCoordinateGetter } from '@dnd-kit/core'
import { useCombinedRefs } from '@dnd-kit/utilities'
import { arrayMove } from '@dnd-kit/sortable'
import { MAX_EDITOR_NAME_LENGTH, type PageTemplate, type ThemePackage } from '@shoppp/contracts'
import { useI18n } from '../../../shared/contexts/i18n-context'
import type { EditorSession } from './editor-session'
import { editorBlockTitle, editorSectionTitle, editorRegionName } from './editor-labels'

void React
type Section = PageTemplate['sections'][number]
type Block = Section['blocks'][number]
type Row = {
  key: string
  title: string
  section: Section
  block?: Block
  index: number
  children?: Row[]
}
type Change = (action: (session: EditorSession) => void) => void

// Skip expanded children when moving a top-level section with the keyboard.
const siblingCoordinates: KeyboardCoordinateGetter = (event, { context }) => {
  if (event.code !== 'ArrowUp' && event.code !== 'ArrowDown') return
  event.preventDefault()
  const current = (context.over ?? context.active)?.data.current
  if (!current) return
  const nextIndex = current.index + (event.code === 'ArrowUp' ? -1 : 1)
  const target = context.droppableContainers
    .getEnabled()
    .find(
      ({ data }) => data.current?.parent === current.parent && data.current?.index === nextIndex
    )
  const rect = target && context.droppableRects.get(target.id)
  if (rect) return { x: rect.left, y: rect.top }
}

function RegionRow({
  row,
  canMove,
  items,
}: {
  row: Row
  canMove: boolean
  items: MenuProps['items']
}) {
  const { t } = useI18n()
  const data = { parent: row.block ? row.section.id : null, index: row.index, label: row.title }
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: row.key,
    data,
    disabled: !canMove,
  })
  const {
    setNodeRef: setDropRef,
    active,
    isOver,
  } = useDroppable({ id: row.key, data, disabled: !canMove })
  const rowRef = useCombinedRefs(setNodeRef, setDropRef)
  const insert =
    isOver && !isDragging && active?.data.current?.parent === data.parent
      ? Number(active?.data.current?.index) < row.index
        ? 'after'
        : 'before'
      : undefined
  return (
    <span
      ref={rowRef}
      className="theme-editor-tree-row"
      data-region-id={row.key}
      data-insert={insert}
    >
      {canMove && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          className="theme-editor-drag-handle"
          title={t('Drag to reorder')}
          aria-label={t('Reorder {name}', { name: row.title })}
          onKeyDown={(event) => {
            if (!isDragging && (event.key === ' ' || event.key === 'Enter')) {
              event.stopPropagation()
              listeners?.onKeyDown?.(event)
            }
          }}
          onClick={(event) => event.stopPropagation()}
        >
          <HolderOutlined aria-hidden />
        </button>
      )}
      <span className="theme-editor-row-name">{row.title}</span>
      {items?.some(
        (item) =>
          item && 'key' in item && item.type !== 'divider' && !('disabled' in item && item.disabled)
      ) && (
        <Dropdown
          autoFocus
          trigger={['click']}
          menu={{ items, onClick: ({ domEvent }) => domEvent.stopPropagation() }}
        >
          <Button
            type="text"
            size="small"
            icon={<EllipsisOutlined aria-hidden />}
            className="theme-editor-row-menu"
            title={t('Block actions')}
            aria-label={t('Actions for {name}', { name: row.title })}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') event.stopPropagation()
            }}
          />
        </Dropdown>
      )}
    </span>
  )
}

export function SectionTree({
  template,
  themePackage,
  session,
  canWrite,
  expandedKeys,
  onExpand,
  onInspect,
  change,
}: {
  template: PageTemplate
  themePackage: ThemePackage
  session: EditorSession
  canWrite: boolean
  expandedKeys: React.Key[]
  onExpand: (keys: React.Key[]) => void
  onInspect: (id: string) => void
  change: Change
}) {
  const { t } = useI18n()
  const { modal } = App.useApp()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: siblingCoordinates })
  )
  const [dragLabel, setDragLabel] = useState('')
  const [rename, setRename] = useState<{ row: Row; value: string; original: string } | null>(null)
  function finishRename() {
    if (!rename || !canWrite) return
    const { row, original } = rename
    const value = rename.value.trim()
    if (value !== original)
      change((session) =>
        session.change((doc) => {
          const section = doc.templates
            .find((page) => page.id === template.id)
            ?.sections.find((item) => item.id === row.section.id)
          const target = row.block ? section?.blocks.find((item) => item.id === row.key) : section
          if (!target) return
          if (value) target.editorName = value
          else delete target.editorName
        })
      )
    setRename(null)
  }
  const registry = themePackage.manifest.componentRegistry
  const visibleTitle = (name: string, visible: boolean) =>
    visible ? name : t('Hidden') + ' · ' + name
  const rows: Row[] = template.sections.map((section, index) => ({
    key: section.id,
    title: visibleTitle(editorSectionTitle(section, t), section.visible),
    section,
    index,
    children: section.blocks.map((block, index) => ({
      key: block.id,
      title: visibleTitle(editorBlockTitle(block, index, t), block.visible),
      section,
      block,
      index,
    })),
  }))

  function move(source: string, target: string, parent: string | null) {
    change((session) =>
      session.change((doc) => {
        const page = doc.templates.find((item) => item.id === template.id)!
        const section = parent ? page.sections.find((item) => item.id === parent) : undefined
        const items = parent ? section?.blocks : page.sections
        if (!items) return
        const from = items.findIndex((item) => item.id === source)
        const to = items.findIndex((item) => item.id === target)
        if (from < 0 || to < 0 || from === to) return
        if (section) section.blocks = arrayMove(section.blocks, from, to)
        else page.sections = arrayMove(page.sections, from, to)
      })
    )
  }

  const renderRow = (row: Row) => {
    const { section, block } = row
    const instance = block ?? section
    const siblings = block ? section.blocks : template.sections
    const canMove = canWrite && siblings.length > 1
    const items: NonNullable<MenuProps['items']> = []
    if (canWrite) {
      const definition = registry.sections.find((item) => item.type === section.type)
      const rule = definition?.blockRules?.find((item) => item.blockType === block?.type)
      const count = siblings.filter((item) => item.type === instance.type).length
      const updateSection = (update: (section: Section, doc: EditorSession['document']) => void) =>
        change((session) =>
          session.change((doc) => {
            const current = doc.templates
              .find((item) => item.id === template.id)
              ?.sections.find((item) => item.id === section.id)
            if (current) update(current, doc)
          })
        )
      items.push({
        key: 'rename',
        label: t('Rename'),
        onClick: () => {
          const original = block
            ? editorBlockTitle(block, row.index, t)
            : editorSectionTitle(section, t)
          setRename({ row, value: original, original })
        },
      })
      if (!('required' in instance && instance.required))
        items.push({
          key: 'visible',
          label: t(instance.visible ? 'Hide on storefront' : 'Show on storefront'),
          onClick: () =>
            updateSection((current) => {
              const target = block ? current.blocks.find((item) => item.id === block.id) : current
              if (target) target.visible = !target.visible
            }),
        })
      if (!block) {
        const available = registry.blocks.filter(
          (b) =>
            definition?.allowedBlockTypes?.includes(b.type) &&
            section.blocks.filter((item) => item.type === b.type).length <
              (definition.blockRules?.find((rule) => rule.blockType === b.type)?.max ?? Infinity)
        )
        if (available.length)
          items.push({
            key: 'add',
            label: t('Add block'),
            children: available.map((b) => ({
              key: 'add-' + b.type,
              label: t(editorRegionName(b.type)),
              onClick: () => {
                const id = 'instance-' + crypto.randomUUID()
                updateSection((current) => {
                  current.blocks.push({
                    id,
                    type: b.type,
                    visible: true,
                    actions: [],
                    capabilities: b.capabilities,
                    settings: Object.fromEntries(
                      b.settings.flatMap((setting) =>
                        'default' in setting && setting.default !== undefined
                          ? [[setting.id, setting.default]]
                          : []
                      )
                    ),
                  })
                })
                onExpand([...new Set([...expandedKeys, section.id])])
                onInspect(id)
              },
            })),
          })
      }
      items.push(
        {
          key: 'duplicate',
          label: t('Duplicate'),
          disabled: block
            ? Boolean(rule && count >= rule.max)
            : !definition?.authoring || count >= definition.authoring.maxInstances,
          onClick: () => {
            if (!block) {
              change((session) => {
                session.duplicateSection(template.id, section.id)
              })
              return
            }
            updateSection((current, doc) => {
              const source = current.blocks.findIndex((item) => item.id === block.id)
              if (source < 0) return
              const copy = structuredClone(current.blocks[source]!)
              copy.id = 'instance-' + crypto.randomUUID()
              current.blocks.splice(source + 1, 0, copy)
              doc.bindings.push(
                ...doc.bindings
                  .filter((item) => item.instanceId === block.id)
                  .map((item) => ({
                    ...structuredClone(item),
                    instanceId: copy.id,
                    id: 'binding-' + crypto.randomUUID(),
                  }))
              )
            })
          },
        },
        {
          key: 'remove',
          label: t('Remove'),
          danger: true,
          disabled: block
            ? Boolean(rule && count <= rule.min)
            : section.required || session.schemaVersion < 4,
          onClick: () =>
            modal.confirm({
              title: t('Remove {name}?', { name: row.title }),
              okText: t('Remove'),
              okButtonProps: { danger: true },
              onOk: () => {
                if (!block) {
                  change((session) => session.removeSection(template.id, section.id))
                  return
                }
                updateSection((current, doc) => {
                  current.blocks = current.blocks.filter((item) => item.id !== block.id)
                  doc.bindings = doc.bindings.filter((item) => item.instanceId !== block.id)
                })
              },
            }),
        }
      )
    }
    return <RegionRow row={row} canMove={canMove} items={items} />
  }
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={(args) =>
        args.pointerCoordinates
          ? pointerWithin(args)
          : closestCenter({
              ...args,
              droppableContainers: args.droppableContainers.filter(
                ({ data }) => data.current?.parent === args.active.data.current?.parent
              ),
            })
      }
      accessibility={{
        screenReaderInstructions: {
          draggable: t(
            'Press Space to pick up, use the up and down arrows to move, then press Space to drop or Escape to cancel.'
          ),
        },
        announcements: {
          onDragStart: ({ active }) => t('Moving {name}', { name: active.data.current?.label }),
          onDragOver: ({ active, over }) =>
            over &&
            active.id !== over.id &&
            active.data.current?.parent === over.data.current?.parent
              ? t('Position {position}', { position: over.data.current?.index + 1 })
              : undefined,
          onDragEnd: ({ active, over }) =>
            over &&
            active.id !== over.id &&
            active.data.current?.parent === over.data.current?.parent
              ? t('Moved {name}', { name: active.data.current?.label })
              : undefined,
          onDragCancel: () => undefined,
        },
      }}
      onDragStart={({ active }) => setDragLabel(active.data.current?.label ?? '')}
      onDragCancel={() => setDragLabel('')}
      onDragEnd={({ active, over }) => {
        setDragLabel('')
        if (
          over &&
          active.id !== over.id &&
          active.data.current?.parent === over.data.current?.parent
        )
          move(String(active.id), String(over.id), active.data.current?.parent ?? null)
      }}
    >
      <Tree<Row>
        blockNode
        selectedKeys={[]}
        treeData={rows}
        titleRender={renderRow}
        expandedKeys={expandedKeys}
        onExpand={(keys) => {
          if (!dragLabel) onExpand(keys)
        }}
        onSelect={(_, { node }) => {
          if (!dragLabel) onInspect(node.key)
        }}
      />
      <Modal
        title={t('Rename')}
        open={Boolean(rename)}
        onCancel={() => setRename(null)}
        onOk={finishRename}
        destroyOnHidden
      >
        <label htmlFor="theme-editor-name">{t('Name in editor')}</label>
        <Input
          autoFocus
          id="theme-editor-name"
          value={rename?.value ?? ''}
          maxLength={MAX_EDITOR_NAME_LENGTH}
          onFocus={(event) => event.target.select()}
          onPressEnter={finishRename}
          onChange={(event) => setRename(rename && { ...rename, value: event.target.value })}
        />
      </Modal>
      <DragOverlay dropAnimation={null}>
        {dragLabel && <span className="theme-editor-drag-label">{dragLabel}</span>}
      </DragOverlay>
    </DndContext>
  )
}
