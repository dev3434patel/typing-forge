import { describe, expect, it } from 'vitest'
import { barsOf, cleanBoard, csv, filled, heights, isDay, measure, move, rival, series, spanOf, before, after, within, type Board, type Metric, type Row } from './periods'

const show = String
const time: Metric = { id: 'time', label: 'Time', how: 'sum', show }
const speed: Metric = { id: 'speed', label: 'Speed', how: 'mean', weight: 'time', show }
const top: Metric = { id: 'top', label: 'Best', how: 'max', of: 'speed', show }
const days: Metric = { id: 'days', label: 'Days', how: 'days', show }
const rows: Row[] = [
  { day: '2026-12-21', hour: 9, v: { time: 60, speed: 30 } },
  { day: '2026-12-21', hour: 9, v: { time: 180, speed: 50 } },
  { day: '2026-12-25', hour: 22, v: { time: 60, speed: null } },
  { day: '2026-11-30', hour: 0, v: { time: 10, speed: 90 } },
]

describe('periods', () => {
  it('finds the week from Monday, the month and both kinds of year', () => {
    expect(spanOf('week', '2026-12-27')).toEqual({ from: '2026-12-21', to: '2026-12-27' })
    expect(spanOf('week', '2027-01-01')).toEqual({ from: '2026-12-28', to: '2027-01-03' })
    expect(spanOf('month', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(spanOf('year', '2026-12-25')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
    expect(spanOf('year', '2027-03-31', 4)).toEqual({ from: '2026-04-01', to: '2027-03-31' })
    expect(spanOf('year', '2027-04-01', 4)).toEqual({ from: '2027-04-01', to: '2028-03-31' })
  })
  it('steps to the period before and after without gaps', () => {
    for (const p of ['day', 'week', 'month', 'year'] as const) for (const start of [1, 4]) {
      const s = spanOf(p, '2028-03-01', start)
      expect(after(p, before(p, s, start), start)).toEqual(s)
    }
  })
  it('has one bar for each hour, day or month', () => {
    const n = (p: 'day' | 'week' | 'month' | 'year', d: string) => barsOf(p, spanOf(p, d, 4)).length
    expect([n('day', '2026-12-25'), n('week', '2026-12-25'), n('month', '2028-02-01'), n('year', '2026-12-25')]).toEqual([24, 7, 29, 12])
  })
  it('refuses days that do not exist', () => {
    expect(['2026-02-29', '2028-02-29', '2026-13-01', '', null].map(isDay)).toEqual([false, true, false, false, false])
  })
})

describe('sums', () => {
  const week = within(rows, spanOf('week', '2026-12-25'))
  it('adds, weighs averages by time, finds the best and counts days', () => {
    expect([time, speed, top, days].map((m) => measure(week, m))).toEqual([300, 45, 50, 2])
  })
  it('keeps nothing apart from zero', () => {
    expect([time, speed, top, days].map((m) => measure([], m))).toEqual([0, null, null, 0])
  })
  it('puts every row in one bar, so the bars add up to the total', () => {
    for (const p of ['day', 'week', 'month', 'year'] as const) {
      const s = spanOf(p, '2026-12-21')
      const mine = within(rows, s)
      expect(series(mine, barsOf(p, s), time).reduce<number>((a, b) => a + (b ?? 0), 0)).toBe(measure(mine, time))
    }
  })
  it('compares a running period with as many days of the one before', () => {
    expect(rival('month', spanOf('month', '2026-12-25'), '2026-12-05')).toEqual({ from: '2026-11-01', to: '2026-11-05', part: true })
    expect(rival('month', spanOf('month', '2026-03-31'), '2026-03-30')).toEqual({ from: '2026-02-01', to: '2026-02-28', part: true })
    expect(rival('month', spanOf('month', '2026-10-01'), '2026-12-05')).toEqual({ from: '2026-09-01', to: '2026-09-30', part: false })
  })
})

describe('dashboard', () => {
  const base: Board = { period: 'week', order: ['a', 'b', 'c'], numbers: ['a'], charts: ['a'] }
  it('takes a saved one, drops unknown parts and adds new measures switched off', () => {
    expect(cleanBoard({ period: 'year', order: ['b', 'gone', 'a', 'b'], numbers: [], charts: ['b', 5] }, base)).toEqual({ period: 'year', order: ['b', 'a', 'c'], numbers: [], charts: ['b'] })
    for (const bad of [null, 'x', 4, [], { period: 'x', order: 'a' }]) expect(cleanBoard(bad, base)).toEqual(base)
  })
  it('moves a measure and stops at the ends', () => {
    expect([move(base.order, 'b', -1), move(base.order, 'a', -1), move(base.order, 'b', 1)]).toEqual([['b', 'a', 'c'], ['a', 'b', 'c'], ['a', 'c', 'b']])
  })
  it('writes numbers as numbers and never a formula', () => {
    expect(csv([['=1+1', 1.005, null], ['a "b"', 2, 0]])).toBe('\uFEFF"\'=1+1",1,\r\n"a ""b""",2,0')
  })
})

describe('zero, less than zero and days to come', () => {
  it('keeps a recorded zero apart from nothing', () => {
    const bars = barsOf('week', { from: '2026-12-21', to: '2026-12-27' })
    expect(filled([{ day: '2026-12-22', v: { time: 0 } }, { day: '2026-12-23', v: { other: 5 } }], bars, [time])).toEqual([false, true, false, false, false, false, false])
  })
  it('hangs values under zero below the line', () => {
    expect(heights([30, -10, null])).toEqual({ zero: 25, bars: [{ from: 25, size: 75 }, { from: 0, size: 25 }, { from: 25, size: 0 }] })
    expect(heights([-5, 0]).bars[0]).toEqual({ from: 0, size: 100 })
    expect(heights([0, null])).toEqual({ zero: 0, bars: [{ from: 0, size: 0 }, { from: 0, size: 0 }] })
  })
  it('compares whole periods once later days are filled in', () => {
    const month = spanOf('month', '2026-12-05')
    expect(rival('month', month, '2026-12-05')).toEqual({ from: '2026-11-01', to: '2026-11-05', part: true })
    expect(rival('month', month, '2026-12-05', 1, true)).toEqual({ from: '2026-11-01', to: '2026-11-30', part: false })
  })
})
