import './report.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { after, barsOf, before, cleanBoard, csv, filled, heights, length, measure, move, PERIODS, rival, series, spanOf, within, type Bar, type Board, type Metric, type Period, type Row, type Span } from './periods'
import { REPORT_WORDS, type ReportLang } from './words'

interface Props {
  /** Name of the saved dashboard and of the CSV file. */
  id: string
  lang?: ReportLang
  rows: readonly Row[]
  metrics: readonly Metric[]
  /** What the dashboard shows until the person changes it. */
  start: Pick<Board, 'period' | 'numbers' | 'charts'>
  /** Today as "YYYY-MM-DD". Asked again whenever the page comes back into view. */
  today: () => string
  /** 4 for the Indian financial year. */
  yearStart?: 1 | 4
  title?: string
  note?: string
  heading?: 2 | 3
}

const LOCALE = { en: 'en-IN', hi: 'hi-IN', gu: 'gu-IN' }

/** A report by day, week, month or year that each person puts together: which numbers, which charts, in which order. */
export function MyReport({ id, lang = 'en', rows, metrics, start, today: ask, yearStart = 1, title, note, heading = 2 }: Props) {
  const w = REPORT_WORDS[lang]
  const key = `sparow-report:${id}`
  const usual = useMemo<Board>(() => ({ ...start, order: metrics.map((m) => m.id) }), [start, metrics])
  // The page may be drawn on a server first, so the clock and the saved choice are read once it is open.
  const [today, setToday] = useState('')
  const [board, setBoard] = useState(usual)
  const [day, setDay] = useState('')
  const [editing, setEditing] = useState(false)
  const box = useRef<HTMLElement>(null)
  const clock = useRef(ask)
  useEffect(() => { clock.current = ask }, [ask])
  useEffect(() => {
    const read = () => setToday(clock.current())
    read()
    document.addEventListener('visibilitychange', read)
    return () => document.removeEventListener('visibilitychange', read)
  }, [])
  useEffect(() => {
    const load = () => {
      let raw: unknown = null
      try { raw = JSON.parse(localStorage.getItem(key) ?? 'null') } catch { /* Blocked or damaged: the usual dashboard. */ }
      setBoard(cleanBoard(raw, usual))
    }
    load()
  }, [key, usual])
  const change = (part: Partial<Board>) => {
    const next = { ...board, ...part }
    setBoard(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* It still holds until the page is closed. */ }
  }

  const { period } = board
  const at = day || today
  const span = useMemo(() => (at ? spanOf(period, at, yearStart) : null), [at, period, yearStart])
  const say = useMemo(() => speaker(lang), [lang])
  const view = useMemo(() => {
    if (!span) return null
    const own = within(rows, span)
    const old = rival(period, span, today, yearStart, own.some((r) => r.day > today))
    return { rows: own, bars: barsOf(period, span), old, oldRows: within(rows, old) }
  }, [span, rows, period, today, yearStart])

  const H = `h${heading}` as 'h2' | 'h3'
  const Sub = `h${heading + 1}` as 'h3' | 'h4'
  if (!span || !view) return <section className="rp" aria-busy="true"><H>{title ?? w.title}</H></section>

  const fits = (m: Metric) => !m.monthly || period === 'month' || period === 'year'
  const byOrder = board.order.flatMap((x) => metrics.find((m) => m.id === x) ?? [])
  const numbers = byOrder.filter((m) => board.numbers.includes(m.id) && fits(m))
  const hours = view.rows.some((r) => r.hour !== undefined)
  // A number that is known by the month has no bars inside one month.
  const charts = byOrder.filter((m) => board.charts.includes(m.id) && m.how !== 'days' && (m.monthly ? period === 'year' : period !== 'day' || hours))
  const first = rows.reduce((a, r) => (r.day < a ? r.day : a), today)
  const isNow = today >= span.from && today <= span.to
  const what = view.old.part ? w.part(length(view.old), w.against[period]) : w.against[period]
  const shown = [...new Set([...numbers, ...charts])].filter((m) => !m.monthly || period === 'year')
  const name = say.span(period, span)
  const go = (s: Span) => setDay(today >= s.from && today <= s.to ? '' : s.from)

  const all = byOrder.filter((m) => (board.numbers.includes(m.id) || board.charts.includes(m.id)) && fits(m))
  const save = () => {
    const plain = (m: Metric, n: number | null) => (n === null ? null : m.plain ? m.plain(n) : n)
    const bars = period === 'day' && !hours ? [] : view.bars
    const cols = all.map((m) => (m.monthly && period !== 'year' ? bars.map(() => null) : series(view.rows, bars, m)))
    const text = csv([[title ?? w.title, name], [w.when, ...all.map((m) => m.label)], ...bars.map((b, i) => [say.bar(b, period), ...all.map((m, c) => plain(m, cols[c]?.[i] ?? null))]), [w.whole, ...all.map((m) => plain(m, measure(view.rows, m)))]])
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${id}-${period}-${span.from}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    done('download')
  }
  /** For the history of the account: which stretch it was. */
  const done = (how: 'download' | 'print') => dispatchEvent(new CustomEvent('sparow:work-done', { detail: { how, more: { report: name } } }))
  const toggle = (list: 'numbers' | 'charts', x: string) => change({ [list]: board[list].includes(x) ? board[list].filter((y) => y !== x) : [...board[list], x] })

  return (
    <section className="rp" ref={box} aria-label={title ?? w.title}>
      <div className="rp-head">
        <H>{title ?? w.title}</H>
        <div className="rp-acts">
          <button type="button" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? w.done : w.edit}</button>
          <button type="button" disabled={!view.rows.length || !all.length} onClick={save}>{w.csv}</button>
          <button type="button" onClick={() => { if (box.current) { printOnly(box.current); if (view.rows.length) done('print') } }}>{w.print}</button>
        </div>
      </div>
      {editing && (
        <div className="rp-edit">
          <p>{w.choose} {w.saved}</p>
          <table>
            <thead><tr><th scope="col">{w.what}</th><th scope="col">{w.number}</th><th scope="col">{w.chart}</th><th scope="col">{w.order}</th></tr></thead>
            <tbody>{byOrder.map((m, i) => (
              <tr key={m.id}>
                <th scope="row">{m.label}{m.monthly && <small>{w.monthly}</small>}</th>
                <td><label><input type="checkbox" checked={board.numbers.includes(m.id)} onChange={() => toggle('numbers', m.id)} /><span className="rp-sr">{m.label}: {w.number}</span></label></td>
                <td>{m.how === 'days' ? <span aria-hidden="true">–</span> : <label><input type="checkbox" checked={board.charts.includes(m.id)} onChange={() => toggle('charts', m.id)} /><span className="rp-sr">{m.label}: {w.chart}</span></label>}</td>
                <td><button type="button" aria-label={w.up(m.label)} disabled={i === 0} onClick={() => change({ order: move(board.order, m.id, -1) })}><Arrow turn={-90} /></button><button type="button" aria-label={w.down(m.label)} disabled={i === byOrder.length - 1} onClick={() => change({ order: move(board.order, m.id, 1) })}><Arrow turn={90} /></button></td>
              </tr>
            ))}</tbody>
          </table>
          <button type="button" className="rp-link" onClick={() => change({ order: usual.order, numbers: usual.numbers, charts: usual.charts })}>{w.reset}</button>
        </div>
      )}
      <div className="rp-when">
        <div className="rp-tabs" role="group" aria-label={w.period}>{PERIODS.map((p) => <button key={p} type="button" aria-pressed={p === period} onClick={() => change({ period: p })}>{w.periods[p]}</button>)}</div>
        <div className="rp-step">
          <button type="button" aria-label={w.prev[period]} disabled={span.from <= first} onClick={() => go(before(period, span, yearStart))}><Arrow turn={180} /></button>
          <b aria-live="polite">{name}</b>
          <button type="button" aria-label={w.next[period]} disabled={span.to >= today} onClick={() => go(after(period, span, yearStart))}><Arrow turn={0} /></button>
          {!isNow && <button type="button" className="rp-link" onClick={() => setDay('')}>{w.now}</button>}
        </div>
      </div>
      {!numbers.length && !charts.length && !view.rows.length ? <p className="rp-none">{w.empty}</p> : !board.numbers.length && !board.charts.length ? <p className="rp-none">{w.bare}</p> : (
        <>
          {!view.rows.length && <p className="rp-none">{w.empty}</p>}
          <dl className="rp-numbers">{numbers.map((m) => {
            const n = measure(view.rows, m)
            const old = view.oldRows.length ? measure(view.oldRows, m) : null
            const by = n === null || old === null ? null : n - old
            const apart = m.gap ?? m.show
            // Compared as they are read, so "0 more" never shows.
            const same = by !== null && apart(Math.abs(by)) === apart(0)
            return <div key={m.id}><dt>{m.label}</dt><dd><b>{n === null || (!view.rows.length && m.how !== 'sum' && m.how !== 'days') ? '–' : m.show(n)}</b><span>{m.monthly && view.old.part ? '' : old === null ? w.none(what) : by === null ? '' : same ? w.same(what) : (by > 0 ? w.more : w.less)(apart(Math.abs(by)), what)}</span></dd></div>
          })}</dl>
          {view.rows.length > 0 && charts.length > 0 && <div className="rp-charts">{charts.map((m) => <Chart key={`${m.id}${span.from}${period}`} metric={m} bars={view.bars} values={series(view.rows, view.bars, m)} period={period} say={say} title={Sub} today={today} />)}</div>}
          {view.rows.length > 0 && shown.length > 0 && (period !== 'day' || hours) && (
            <details className="rp-table"><summary>{w.table}</summary>
              <div tabIndex={0} role="region" aria-label={name}><table>
                <thead><tr><th scope="col">{w.when}</th>{shown.map((m) => <th key={m.id} scope="col">{m.label}</th>)}</tr></thead>
                <tbody><Lines bars={view.bars} rows={view.rows} metrics={shown} say={(b) => say.bar(b, period)} /></tbody>
                <tfoot><tr><th scope="row">{w.whole}</th>{shown.map((m) => { const n = measure(view.rows, m); return <td key={m.id}>{n === null ? '–' : m.show(n)}</td> })}</tr></tfoot>
              </table></div>
            </details>
          )}
        </>
      )}
      {note && <p className="rp-note">{note}</p>}
    </section>
  )
}

/** Only stretches with something recorded in them, so a year of one busy month is not twelve empty lines. */
function Lines({ bars, rows, metrics, say }: { bars: Bar[]; rows: Row[]; metrics: Metric[]; say: (b: Bar) => string }) {
  const cols = metrics.map((m) => series(rows, bars, m))
  const full = filled(rows, bars, metrics)
  return bars.map((b, i) => (full[i] ? <tr key={b.key}><th scope="row">{say(b)}</th>{metrics.map((m, c) => { const n = cols[c]?.[i] ?? null; return <td key={m.id}>{n === null ? '–' : m.show(n)}</td> })}</tr> : null))
}

type Say = ReturnType<typeof speaker>
function speaker(lang: ReportLang) {
  const f = (o: Intl.DateTimeFormatOptions) => { const x = new Intl.DateTimeFormat(LOCALE[lang], { ...o, timeZone: 'UTC', numberingSystem: 'latn' }); return (key: string) => x.format(new Date(`${key}T00:00:00Z`)) }
  const [full, short, week, month, brief, year] = [f({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), f({ day: 'numeric', month: 'short' }), f({ weekday: 'short' }), f({ month: 'long', year: 'numeric' }), f({ month: 'short' }), f({ year: 'numeric' })]
  const hour = (h: number) => `${String(h).padStart(2, '0')}:00`
  return {
    span: (p: Period, s: Span) => (p === 'day' ? full(s.from) : p === 'week' ? `${short(s.from)} – ${short(s.to)} ${year(s.to)}` : p === 'month' ? month(s.from) : year(s.from) === year(s.to) ? year(s.from) : `${month(s.from)} – ${month(s.to)}`),
    bar: (b: Bar, p: Period) => (b.hour !== undefined ? `${hour(b.hour)}–${hour((b.hour + 1) % 24)}` : p === 'year' ? month(b.from) : `${week(b.from)}, ${short(b.from)}`),
    tick: (b: Bar, i: number, p: Period) => (p === 'day' ? (i % 6 === 0 ? hour(b.hour ?? 0) : '') : p === 'week' ? week(b.from) : p === 'month' ? (i % 5 === 0 ? String(Number(b.from.slice(8))) : '') : brief(b.from)),
  }
}

/** One measure, one colour, from zero. The value under the finger, the mouse or the arrow keys stands beside the title. */
function Chart({ metric: m, bars, values, period, say, title: Title, today }: { metric: Metric; bars: Bar[]; values: (number | null)[]; period: Period; say: Say; title: 'h3' | 'h4'; today: string }) {
  const [on, setOn] = useState<number | null>(null)
  const { zero, bars: places } = heights(values)
  const top = Math.max(...values.map((v) => v ?? 0))
  const best = values.findIndex((v) => v !== null && v !== 0 && v === (top > 0 ? top : Math.min(...values.map((x) => x ?? 0))))
  const i = on ?? best
  const bar = bars[i]
  const text = bar ? `${say.bar(bar, period)}: ${values[i] === null || values[i] === undefined ? '–' : m.show(values[i])}` : ''
  const last = bars.length - 1
  return (
    <figure className="rp-chart">
      <figcaption><Title>{m.label}</Title><span>{text}</span></figcaption>
      <div className="rp-plot" data-many={bars.length > 12 || undefined} tabIndex={0} role="slider" aria-label={m.label} aria-valuemin={0} aria-valuemax={last} aria-valuenow={Math.max(0, i)} aria-valuetext={text}
        onPointerLeave={() => setOn(null)} onBlur={() => setOn(null)}
        onKeyDown={(e) => { const to = ({ ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: last } as Record<string, number>)[e.key]; if (to === undefined) return; e.preventDefault(); setOn(Math.max(0, Math.min(last, to))) }}>
        {zero > 0 && <b style={{ bottom: `${zero}%` }} />}
        {bars.map((b, n) => { const v = values[n] ?? 0; const p = places[n]; return <span key={b.key} data-on={n === on || undefined} data-ahead={b.from > today || undefined} onPointerEnter={() => setOn(n)} onPointerDown={() => setOn(n)}>{v !== 0 && p && <i data-below={v < 0 || undefined} style={v < 0 ? { top: `${100 - zero}%`, height: `max(3px, ${p.size}%)` } : { bottom: `${zero}%`, height: `max(3px, ${p.size}%)` }} />}</span> })}
      </div>
      <div className="rp-ticks" data-many={bars.length > 12 || undefined} aria-hidden="true">{bars.map((b, n) => <span key={b.key}><small>{say.tick(b, n, period)}</small></span>)}</div>
    </figure>
  )
}

const Arrow = ({ turn }: { turn: number }) => <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" style={{ transform: `rotate(${turn}deg)` }}><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>

/** Prints the report without the page around it. */
function printOnly(el: HTMLElement) {
  const hidden: Element[] = []
  for (let at: Element | null = el; at?.parentElement && at !== document.body; at = at.parentElement) for (const x of at.parentElement.children) if (x !== at && !x.hasAttribute('data-rp-away')) { x.setAttribute('data-rp-away', ''); hidden.push(x) }
  // A product may keep the part around the report off paper, and may print its own sheets without a margin.
  const way: Element[] = []
  for (let at = el.parentElement; at && at !== document.body; at = at.parentElement) { at.setAttribute('data-rp-way', ''); way.push(at) }
  const page = document.body.appendChild(document.createElement('style'))
  page.textContent = '@media print { @page { size: A4; margin: 12mm } }'
  const table = el.querySelector('details')
  const was = table?.open
  if (table) table.open = true
  const back = () => { hidden.forEach((x) => x.removeAttribute('data-rp-away')); way.forEach((x) => x.removeAttribute('data-rp-way')); page.remove(); if (table) table.open = Boolean(was); window.removeEventListener('afterprint', back) }
  window.addEventListener('afterprint', back)
  window.print()
}
