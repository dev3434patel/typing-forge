import '../cookies/cookies.css'
import { FELT } from './watch'

type How = 'good' | 'ok' | 'bad'
const all = {
  en: { ask: 'How was it?', good: 'Good', ok: 'Okay', bad: 'Not good', thanks: 'Thank you.', better: 'Thank you. What should be better?', write: 'Write to us', close: 'Close' },
  hi: { ask: 'अनुभव कैसा रहा?', good: 'अच्छा', ok: 'ठीक-ठाक', bad: 'अच्छा नहीं', thanks: 'धन्यवाद।', better: 'धन्यवाद। क्या बेहतर होना चाहिए?', write: 'हमें लिखें', close: 'बंद करें' },
  gu: { ask: 'અનુભવ કેવો રહ્યો?', good: 'સારો', ok: 'ઠીક', bad: 'સારો નહીં', thanks: 'આભાર.', better: 'આભાર. શું વધુ સારું હોવું જોઈએ?', write: 'અમને લખો', close: 'બંધ કરો' },
}

/** One tap goes to the count of this site. No cookie goes with it, so the server cannot tell whose answer it is. */
const send = (how: How) => void fetch('/sparow-account/api.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit', keepalive: true, body: JSON.stringify({ act: 'felt', how }) }).catch(() => { /* one answer less */ })

/** The small question at the bottom. It takes no focus, and leaves as soon as somebody goes on working. */
export function show() {
  try { localStorage.setItem(FELT, String(Date.now())) } catch { return }
  const lang = document.documentElement.lang.slice(0, 2), w = all[lang as keyof typeof all] ?? all.en
  const root = document.createElement('div'), bar = document.createElement('section'), text = document.createElement('p'), row = document.createElement('div')
  root.className = 'spc-root'
  root.lang = lang in all ? lang : 'en'
  bar.className = 'spc-bar'
  bar.setAttribute('aria-label', w.ask)
  text.setAttribute('role', 'status')
  bar.append(text, row)
  root.append(bar)
  // A click in here is not one of the page's.
  root.addEventListener('click', (e) => e.stopPropagation())
  // The tools tell of work without a field, such as a keyboard on the screen, with "sparow:work".
  const signs = ['input', 'keydown', 'click', 'sparow:work']
  const work = (e: Event) => {
    const at = e.target instanceof Element ? e.target : null
    if (at && root.contains(at)) return
    // Sliders and lists of our own change by arrow keys and clicks, which the browser reports as no input. Elsewhere those only move about.
    if (e.type === 'click' && !at?.closest('[role="option"], [role="gridcell"]')) return
    if (e instanceof KeyboardEvent && (e.ctrlKey || e.metaKey || e.altKey || !(e.key.length === 1 || /^(Backspace|Delete)$/.test(e.key) || (/^(Arrow|Page|Home|End)/.test(e.key) && at?.closest('input, select, [role="slider"], [role="spinbutton"], [role="combobox"], [role="listbox"], [role="grid"]'))))) return
    leave()
  }
  const leave = () => { for (const sign of signs) removeEventListener(sign, work, true); root.remove() }
  for (const sign of signs) addEventListener(sign, work, true)

  const button = (label: string, run: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = run; return b }
  const cross = button('', leave)
  cross.className = 'spc-x'
  cross.setAttribute('aria-label', w.close)
  cross.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg>'
  const answer = (how: How) => {
    send(how)
    const page = how === 'good' ? null : document.querySelector<HTMLAnchorElement>('a[href$="/feedback"]')
    text.textContent = page ? w.better : w.thanks
    if (page) { const a = document.createElement('a'); a.href = page.href; a.textContent = w.write; row.replaceChildren(a, cross) }
    else { row.replaceChildren(cross); setTimeout(leave, 5000) }
    cross.focus()
  }
  row.append(button(w.good, () => answer('good')), button(w.ok, () => answer('ok')), button(w.bad, () => answer('bad')), cross)
  document.body.append(root)
  // Said once the place for it is on the page, so that a screen reader reads it.
  requestAnimationFrame(() => { text.textContent = w.ask })
}
