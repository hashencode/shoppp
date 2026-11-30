export type IsoDateTimeRange = { from: string; to: string }
type DateTimeRangeInput = readonly [Date | undefined, Date | undefined] | undefined

const minuteTimestamp = (value: Date | undefined): number | undefined => {
  if (!value) return undefined
  const timestamp = value.getTime()
  return Number.isFinite(timestamp) ? Math.floor(timestamp / 60_000) * 60_000 : undefined
}

export const normalizeDateTimeRange = (
  value: DateTimeRangeInput,
  maximumRangeMs: number
): IsoDateTimeRange | undefined => {
  const left = minuteTimestamp(value?.[0])
  const right = minuteTimestamp(value?.[1])
  if (
    left === undefined ||
    right === undefined ||
    left === right ||
    !Number.isFinite(maximumRangeMs) ||
    maximumRangeMs < 0
  )
    return undefined

  const from = Math.min(left, right)
  const to = Math.max(left, right)
  if (to - from > maximumRangeMs) return undefined
  return { from: new Date(from).toISOString(), to: new Date(to).toISOString() }
}

export const exceedsDateTimeRangeMaximum = (
  candidateMs: number,
  anchorMs: number | undefined,
  maximumRangeMs: number
): boolean =>
  anchorMs !== undefined &&
  Number.isFinite(candidateMs) &&
  Number.isFinite(anchorMs) &&
  Math.abs(candidateMs - anchorMs) > maximumRangeMs
