import { describe, expect, it } from '@rstest/core'
import { exceedsDateTimeRangeMaximum, normalizeDateTimeRange } from './date-time-range'

const TEST_MAXIMUM_RANGE_MS = 90 * 24 * 60 * 60_000

describe('date-time-range', () => {
  it('rejects incomplete, invalid, equal, and overlong ranges', () => {
    expect(normalizeDateTimeRange(undefined, TEST_MAXIMUM_RANGE_MS)).toBeUndefined()
    expect(
      normalizeDateTimeRange([new Date('invalid'), new Date()], TEST_MAXIMUM_RANGE_MS)
    ).toBeUndefined()
    const sameMinute = new Date('2026-09-02T10:10:30+08:00')
    expect(
      normalizeDateTimeRange(
        [sameMinute, new Date('2026-09-02T10:10:59+08:00')],
        TEST_MAXIMUM_RANGE_MS
      )
    ).toBeUndefined()
    expect(
      normalizeDateTimeRange(
        [new Date('2026-01-01T00:00:00Z'), new Date('2026-04-02T00:01:00Z')],
        TEST_MAXIMUM_RANGE_MS
      )
    ).toBeUndefined()
  })

  it('normalizes reversed ranges to minute precision', () => {
    expect(
      normalizeDateTimeRange(
        [
          new Date('2026-09-02T10:11:59.999+08:00'),
          new Date('2026-09-02T10:10:30.000+08:00'),
        ],
        TEST_MAXIMUM_RANGE_MS
      )
    ).toEqual({
      from: '2026-09-02T02:10:00.000Z',
      to: '2026-09-02T02:11:00.000Z',
    })
  })

  it.each([
    ['UTC', '2026-03-08T01:30:00Z', '2026-03-08T03:30:00Z', 2 * 60 * 60_000],
    ['Asia/Shanghai', '2026-03-08T01:30:00+08:00', '2026-03-08T03:30:00+08:00', 2 * 60 * 60_000],
    [
      'America/Los_Angeles DST gap',
      '2026-03-08T01:30:00-08:00',
      '2026-03-08T03:30:00-07:00',
      60 * 60_000,
    ],
    [
      'America/Los_Angeles DST fold',
      '2026-11-01T01:30:00-07:00',
      '2026-11-01T01:30:00-08:00',
      60 * 60_000,
    ],
  ])('uses elapsed instants consistently for %s', (_zone, start, end, expectedMs) => {
    const normalized = normalizeDateTimeRange(
      [new Date(start), new Date(end)],
      TEST_MAXIMUM_RANGE_MS
    )
    expect(Date.parse(normalized!.to) - Date.parse(normalized!.from)).toBe(expectedMs)
  })

  it('supports a configurable maximum span', () => {
    expect(exceedsDateTimeRangeMaximum(61_000, 0, 60_000)).toBe(true)
    expect(exceedsDateTimeRangeMaximum(TEST_MAXIMUM_RANGE_MS, 0, TEST_MAXIMUM_RANGE_MS)).toBe(false)
    expect(
      normalizeDateTimeRange(
        [new Date('2026-09-02T00:00:00Z'), new Date('2026-09-02T00:02:00Z')],
        60_000
      )
    ).toBeUndefined()
  })
})
