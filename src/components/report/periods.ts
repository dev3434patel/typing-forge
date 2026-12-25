/**
 * Reports by day, week, month and year, worked out from what is already saved on this device or account.
 * No page, no storage and no clock in here: everything comes in as an argument, so every sum can be tested.
 * Days are "YYYY-MM-DD" keys and never pass through the time zone of the computer.
 */

export type Period = 'day' | 'week' | 'month' | 'year'
export const PERIODS: readonly Period[] = ['day', 'week', 'month', 'year']

/** One thing that happened: a typing test, a bill, a day at work. */
export interface Row { day: string; /** 0 to 23. Without it, a single day has no chart. */ hour?: number; v: Readonly<Record<string, number | null | undefined>> }

export interface Metric {
  id: string
  label: string
  /** sum: add up. mean: average, weighed by `weight`. max: the best. days: how many different days had a row. */
  how: 'sum' | 'mean' | 'max' | 'days'
  /** Field of the row. The id, if left out. */
  of?: string
  weight?: string
  show: (n: number) => string
  /** How far two values are apart, where that reads differently: percentages differ by points. */
  gap?: (n: number) => string
  /** The value as a plain number for the CSV file, if it is not the same as in the row. */
  plain?: (n: number) => number
  /** Known for whole months only, such as salaries. It is left out of reports of a day or a week. */
  monthly?: boolean
}

export interface Span { from: string; to: string }
export interface Bar extends Span { key: string; hour?: number }

const DAY = 86_400_000
const at = (key: string) => Date.parse(`${key}T00:00:00Z`)
const keyOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)
export const isDay = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(at(x)) && keyOf(at(x)) === x
export const addDays = (key: string, n: number) => keyOf(at(key) + n * DAY)
/** Days from the first to the last, both counted. */
export const length = (s: Span) => Math.round((at(s.to) - at(s.from)) / DAY) + 1
const firstOf = (year: number, month: number) => keyOf(Date.UTC(year, month, 1))

/** The day, week (from Monday), month or year around a day. `yearStart` 4 is the Indian financial year, April to March. */
export function spanOf(period: Period, day: string, yearStart = 1): Span {
  const d = new Date(at(day))
  const [y, m] = [d.getUTCFullYear(), d.getUTCMonth()]
  if (period === 'day') return { from: day, to: day }
  if (period === 'week') { const from = addDays(day, -((d.getUTCDay() + 6) % 7)); return { from, to: addDays(from, 6) } }
  if (period === 'month') return { from: firstOf(y, m), to: addDays(firstOf(y, m + 1), -1) }
  const start = m + 1 < yearStart ? y - 1 : y
  return { from: firstOf(start, yearStart - 1), to: addDays(firstOf(start + 1, yearStart - 1), -1) }
}

export const before = (period: Period, span: Span, yearStart = 1) => spanOf(period, addDays(span.from, -1), yearStart)
export const after = (period: Period, span: Span, yearStart = 1) => spanOf(period, addDays(span.to, 1), yearStart)

/** The bars of a chart: hours of a day, days of a week or month, months of a year. */
export function barsOf(period: Period, span: Span): Bar[] {
  if (period === 'day') return Array.from({ length: 24 }, (_, hour) => ({ ...span, key: `${span.from}T${String(hour).padStart(2, '0')}`, hour }))
  if (period !== 'year') return Array.from({ length: length(span) }, (_, i) => { const day = addDays(span.from, i); return { key: day, from: day, to: day } })
  const list: Bar[] = []
  for (let m = spanOf('month', span.from); m.from <= span.to; m = after('month', m)) list.push({ ...m, key: m.from.slice(0, 7) })
  return list
}

export const within = (rows: readonly Row[], s: Span) => rows.filter((r) => r.day >= s.from && r.day <= s.to)

/** null means that there is nothing to say, which is not the same as zero. */
export function measure(rows: readonly Row[], m: Metric): number | null {
  if (m.how === 'days') return new Set(rows.map((r) => r.day)).size
  let sum = 0
  let weight = 0
  let best: number | null = null
  for (const r of rows) {
    const n = r.v[m.of ?? m.id]
    if (typeof n !== 'number' || !Number.isFinite(n)) continue
    const w = m.weight ? r.v[m.weight] : 1
    if (m.how === 'mean' && !(typeof w === 'number' && w > 0)) continue
    sum += m.how === 'mean' ? n * (w as number) : n
    weight += w ?? 0
    best = best === null ? n : Math.max(best, n)
  }
  if (m.how === 'sum') return sum
  return m.how === 'max' ? best : weight > 0 ? sum / weight : null
}

function sort(rows: readonly Row[], bars: readonly Bar[]): Row[][] {
  const hours = bars.some((b) => b.hour !== undefined)
  const place = new Map<string, number>()
  bars.forEach((b, i) => { if (hours) place.set(b.key, i); else for (let d = b.from; d <= b.to; d = addDays(d, 1)) place.set(d, i) })
  const own: Row[][] = bars.map(() => [])
  for (const r of rows) {
    const i = place.get(hours ? `${r.day}T${String(r.hour ?? -1).padStart(2, '0')}` : r.day)
    if (i !== undefined) own[i]?.push(r)
  }
  return own
}
export const series = (rows: readonly Row[], bars: readonly Bar[], m: Metric): (number | null)[] => sort(rows, bars).map((list) => measure(list, m))
/** Which bars have something recorded for these metrics. A recorded zero counts. */
export const filled = (rows: readonly Row[], bars: readonly Bar[], metrics: readonly Metric[]): boolean[] => sort(rows, bars).map((list) => list.some((r) => metrics.some((m) => m.how === 'days' || typeof r.v[m.of ?? m.id] === 'number')))

/** Where the bars of a chart stand, in percent from the bottom. Values under zero hang below the zero line. */
export function heights(values: readonly (number | null)[]): { zero: number; bars: { from: number; size: number }[] } {
  const top = Math.max(0, ...values.map((v) => v ?? 0))
  const low = Math.min(0, ...values.map((v) => v ?? 0))
  const part = (n: number) => (top > low ? (n / (top - low)) * 100 : 0)
  return { zero: part(-low), bars: values.map((v) => ({ from: part(Math.min(0, v ?? 0) - low), size: part(Math.abs(v ?? 0)) })) }
}

/**
 * The stretch to compare with. A period that is still running is set against as many days of the one before,
 * so the 5th of a month is not measured against a whole month. With `ahead`, entries dated after today are in the numbers
 * already, so the whole period before stands against them.
 */
export function rival(period: Period, span: Span, today: string, yearStart = 1, ahead = false): Span & { part: boolean } {
  const old = before(period, span, yearStart)
  const running = !ahead && today >= span.from && today < span.to
  if (!running) return { ...old, part: false }
  const to = addDays(old.from, length({ from: span.from, to: today }) - 1)
  return { from: old.from, to: to < old.to ? to : old.to, part: true }
}

/** What a person put on their own dashboard. */
export interface Board { period: Period; /** Every metric once, in the person's order. */ order: string[]; numbers: string[]; charts: string[] }

/** Fits a saved dashboard onto the metrics of today: unknown ones go, new ones join at the end, switched off. */
export function cleanBoard(raw: unknown, base: Board): Board {
  if (typeof raw !== 'object' || raw === null) return base
  const x = raw as Partial<Record<keyof Board, unknown>>
  const known = (list: unknown, or: string[]) => (Array.isArray(list) ? [...new Set(list)].filter((id): id is string => typeof id === 'string' && base.order.includes(id)) : or)
  const order = known(x.order, base.order)
  return {
    period: PERIODS.find((p) => p === x.period) ?? base.period,
    order: [...order, ...base.order.filter((id) => !order.includes(id))],
    numbers: known(x.numbers, base.numbers),
    charts: known(x.charts, base.charts),
  }
}

export function move(order: readonly string[], id: string, by: -1 | 1): string[] {
  const from = order.indexOf(id)
  const to = from + by
  if (from < 0 || to < 0 || to >= order.length) return [...order]
  const next = order.filter((x) => x !== id)
  next.splice(to, 0, id)
  return next
}

/** Text that starts like a formula is kept as text by spreadsheets. */
export function csv(rows: readonly (readonly (string | number | null)[])[]): string {
  const cell = (c: string | number | null) => (c === null ? '' : typeof c === 'number' ? String(Math.round(c * 100) / 100) : `"${c.replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`)
  return `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`
}
