import { describe, expect, it } from '@rstest/core'
import {
  ACTION_COLUMN_MAX_WIDTH,
  resolveActionColumnLayout,
  resolveActionRowLayout,
} from './resolve-action-column-width'

describe('resolveActionColumnLayout', () => {
  it('should keep or wrap at each density boundary', () => {
    expect(resolveActionColumnLayout([[248]], 'large')).toMatchObject({
      mode: 'single',
      columnWidth: ACTION_COLUMN_MAX_WIDTH,
      isSupported: true,
    })
    expect(resolveActionColumnLayout([[116, 116]], 'large')).toMatchObject({
      mode: 'wrapped',
      maxSingleLineContentWidth: 249,
      maxRowContentWidth: 116,
      columnWidth: 148,
      isSupported: true,
    })

    for (const tableSize of ['middle', 'small'] as const) {
      expect(resolveActionColumnLayout([[264]], tableSize).mode).toBe('single')
      expect(resolveActionColumnLayout([[124, 124]], tableSize)).toMatchObject({
        mode: 'wrapped',
        maxSingleLineContentWidth: 265,
        maxRowContentWidth: 124,
        columnWidth: 140,
        isSupported: true,
      })
    }
  })

  it('should choose the widest reachable combination', () => {
    expect(
      resolveActionColumnLayout(
        [
          [30, 30],
          [30, 58, 58, 30, 58],
          [86, 30, 58],
        ],
        'large'
      )
    ).toMatchObject({
      mode: 'wrapped',
      maxSingleLineContentWidth: 302,
      maxRowContentWidth: 180,
      columnWidth: 212,
      isSupported: true,
    })
  })

  it('should preserve order and choose the earlier cut when widths tie', () => {
    expect(resolveActionRowLayout([30, 58, 58, 30, 58])).toEqual({
      rows: [
        [30, 58],
        [58, 30, 58],
      ],
      splitIndex: 2,
      singleLineContentWidth: 302,
      maxRowContentWidth: 180,
    })
  })

  it('should handle empty and single actions without inventing rows', () => {
    expect(resolveActionColumnLayout([], 'large')).toMatchObject({
      mode: 'single',
      maxSingleLineContentWidth: 0,
      maxRowContentWidth: 0,
      columnWidth: 32,
      isSupported: true,
    })
    expect(resolveActionRowLayout([])).toEqual({
      rows: [[]],
      splitIndex: null,
      singleLineContentWidth: 0,
      maxRowContentWidth: 0,
    })
    expect(resolveActionRowLayout([86])).toEqual({
      rows: [[86]],
      splitIndex: null,
      singleLineContentWidth: 86,
      maxRowContentWidth: 86,
    })
  })

  it('should report an unsupported result without clipping it', () => {
    const result = resolveActionColumnLayout([[200, 200, 200]], 'large')

    expect(result).toMatchObject({
      mode: 'wrapped',
      maxSingleLineContentWidth: 634,
      maxRowContentWidth: 417,
      columnWidth: 449,
      isSupported: false,
    })
    expect(result.error).toContain('449px')
    expect(result.error).toContain('280px')
  })
})
