import { isRecord } from './access-report.js'

const SAME_CALENDAR_84_YEARS_APART = [
  Date.parse('2001-06-15T12:34:56.789Z'),
  Date.parse('2085-06-15T12:34:56.789Z'),
] as const

async function underClock<T>(now: number, work: () => Promise<T>): Promise<T> {
  const real = globalThis.Date
  globalThis.Date = new Proxy(real, {
    construct: (target, args, newTarget) =>
      Reflect.construct(target, args.length === 0 ? [now] : args, newTarget),
    apply: () => new real(now).toString(),
    get: (target, key) => (key === 'now' ? () => now : Reflect.get(target, key)),
  })
  try {
    return await work()
  } finally {
    globalThis.Date = real
  }
}

/**
 * Do `work` once under each of two fixed clocks, never the real one. What differs between
 * the results moves with the date, so nothing in them depends on the day of the run.
 */
export async function underBothClocks<T>(work: () => Promise<T>): Promise<[T, T]> {
  const [early, late] = SAME_CALENDAR_84_YEARS_APART
  return [await underClock(early, work), await underClock(late, work)]
}

const UNITS = [
  ['d', 86_400_000],
  ['h', 3_600_000],
  ['m', 60_000],
  ['s', 1000],
  ['ms', 1],
] as const

function relativeTo(anchor: 'now' | 'today', offset: number): string {
  let left = Math.abs(offset)
  const parts = UNITS.map(([unit, size]) => {
    const count = Math.floor(left / size)
    left -= count * size
    return count === 0 ? '' : `${count}${unit}`
  })
  return offset === 0 ? anchor : `${anchor}${offset < 0 ? '-' : '+'}${parts.join('')}`
}

/** Thrown for an answer that cannot be written down. Its message is the reason. */
export class UnwritableAnswerError extends Error {}

const DATE_DECIDES = 'gives an answer that changes with the date or between calls'

function moving(anchor: 'now' | 'today', early: number, late: number): string {
  const [earlyNow, lateNow] = SAME_CALENDAR_84_YEARS_APART.map((now) =>
    anchor === 'today' ? Date.parse(new Date(now).toISOString().slice(0, 10)) : now,
  )
  if (early - earlyNow !== late - lateNow) throw new UnwritableAnswerError(DATE_DECIDES)
  return relativeTo(anchor, early - earlyNow)
}

const MINUTE = 60_000

function movingTime(early: number, late: number): string {
  const isTimeOfDay = early % MINUTE === 0 && late % MINUTE === 0
  return moving(isTimeOfDay ? 'today' : 'now', early, late)
}

const CALENDAR_DAY = /^\d{4}-\d{2}-\d{2}$/
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

function plain(value: unknown): unknown {
  if (value instanceof Date || !isRecord(value)) return value
  return typeof value.toJSON === 'function' ? value.toJSON() : value
}

/**
 * One JSON value for what a rule returned under each clock: keys sorted, a fixed date as
 * an ISO string, and a moving one as `now-14d`, or `today-14d` when it falls on a day or a
 * whole minute, where `today` starts at midnight UTC.
 *
 * @throws UnwritableAnswerError
 */
export function writeOverClocks(earlyValue: unknown, lateValue: unknown): unknown {
  const early = plain(earlyValue)
  const late = plain(lateValue)
  if (early instanceof Date && late instanceof Date) {
    return early.getTime() === late.getTime()
      ? early.toISOString()
      : movingTime(early.getTime(), late.getTime())
  }
  if (Array.isArray(early) && Array.isArray(late)) {
    if (early.length !== late.length) throw new UnwritableAnswerError(DATE_DECIDES)
    return early.map((entry, index) => writeOverClocks(entry, late[index]))
  }
  if (isRecord(early) && isRecord(late)) {
    const keys = Object.keys(early).sort()
    if (keys.join('\0') !== Object.keys(late).sort().join('\0'))
      throw new UnwritableAnswerError(DATE_DECIDES)
    return Object.fromEntries(keys.map((key) => [key, writeOverClocks(early[key], late[key])]))
  }
  if (typeof early === 'function' || typeof early === 'symbol') {
    throw new UnwritableAnswerError(`returns a filter holding a ${typeof early}`)
  }
  if (Object.is(early, late)) return typeof early === 'bigint' ? String(early) : early
  if (typeof early === 'number' && typeof late === 'number') return movingTime(early, late)
  if (typeof early !== 'string' || typeof late !== 'string')
    throw new UnwritableAnswerError(DATE_DECIDES)
  if (CALENDAR_DAY.test(early) && CALENDAR_DAY.test(late)) {
    return moving('today', Date.parse(early), Date.parse(late))
  }
  if (DATE_TIME.test(early) && DATE_TIME.test(late)) {
    return movingTime(Date.parse(early), Date.parse(late))
  }
  throw new UnwritableAnswerError(DATE_DECIDES)
}
