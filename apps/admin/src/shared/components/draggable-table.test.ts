import { describe, expect, it } from '@rstest/core'
import { normalizeDraggableRowKey } from './draggable-table'

describe('normalizeDraggableRowKey', () => {
  it('normalizes numeric row keys for dnd-kit sortable ids', () => {
    expect(normalizeDraggableRowKey(31)).toBe('31')
  })

  it('keeps string row keys stable', () => {
    expect(normalizeDraggableRowKey('plan-31')).toBe('plan-31')
  })
})
