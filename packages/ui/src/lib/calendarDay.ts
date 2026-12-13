const CALENDAR_DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/

/**
 * Narrow a field value to the local-midnight `Date` for that calendar day, or
 * `null` when it is absent or not a `YYYY-MM-DD` string.
 */
export function parseCalendarDay(value: unknown): Date | null {
  if (typeof value !== 'string') return null

  const match = CALENDAR_DAY_PATTERN.exec(value)
  if (!match) return null

  const [, year, month, day] = match
  const date = new Date(Number(year), Number(month) - 1, Number(day))

  if (
    date.getFullYear() !== Number(year) ||
    date.getMonth() !== Number(month) - 1 ||
    date.getDate() !== Number(day)
  ) {
    return null
  }

  return date
}

/** Format a `Date` as the `YYYY-MM-DD` string the field writes back. */
export function toCalendarDay(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
