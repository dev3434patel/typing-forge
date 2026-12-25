import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { MAIL, type Kind, type Lang } from './head'
import { prepare, type Picture } from './pictures'
import { DESK, words } from './words'
import './send.css'

const MOST = 3
const MAILLIKE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
type Fault = '' | 'short' | 'badMail' | 'badPicture' | 'tooMany' | 'wait' | 'failed'

/** The page the visitor came from on this site. Only a plain address: one with a key or a long code in it is left out. */
function before(): string {
  try {
    const from = new URL(document.referrer)
    return from.origin === location.origin && from.pathname !== location.pathname && /^\/[a-z\d/-]{0,60}$/i.test(from.pathname) && !/[a-z\d]{20}/i.test(from.pathname) ? from.pathname : ''
  } catch { return '' }
}

export function SendForm({ kind, lang = 'en' }: { kind: Kind; lang?: Lang }) {
  const t = words[lang]
  const ideas = kind === 'ideas'
  const id = useId()
  const [about, setAbout] = useState<'problem' | 'idea'>('problem')
  const [text, setText] = useState('')
  const [page, setPage] = useState(before)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [trap, setTrap] = useState('')
  const [pictures, setPictures] = useState<Picture[]>([])
  const [fault, setFault] = useState<Fault>('')
  const [state, setState] = useState<'write' | 'busy' | 'sent'>('write')
  const [over, setOver] = useState(false)
  const opened = useRef(0)
  const form = useRef<HTMLFormElement>(null)
  const thanks = useRef<HTMLHeadingElement>(null)
  useEffect(() => { opened.current = Date.now() }, [])
  useEffect(() => { if (state === 'sent') thanks.current?.focus() }, [state])

  async function add(files: Iterable<File>) {
    const chosen = [...files]
    if (!chosen.length) return
    setFault('')
    const ready: Picture[] = []
    let bad = false
    for (const file of chosen.slice(0, MOST)) await prepare(file).then((p) => ready.push(p), () => { bad = true })
    const room = MOST - pictures.length
    setPictures((now) => [...now, ...ready].slice(0, MOST))
    if (bad) setFault('badPicture')
    else if (chosen.length > room) setFault('tooMany')
  }

  async function send(e: FormEvent) {
    e.preventDefault()
    if (state === 'busy') return
    const wrong: Fault = [...text.trim()].length < 10 ? 'short' : (email.trim() || !ideas) && !MAILLIKE.test(email.trim()) ? 'badMail' : ''
    setFault(wrong)
    if (wrong) { form.current?.querySelector<HTMLElement>(wrong === 'short' ? 'textarea' : 'input[type=email]')?.focus(); return }
    setState('busy')
    const data = new FormData()
    const fields = { type: ideas ? about : 'contact', message: text.trim(), page: page.trim(), name: name.trim(), email: email.trim(), lang, website: trap, spent: String(Math.round((Date.now() - opened.current) / 1000)), screen: `${innerWidth} x ${innerHeight}` }
    for (const [key, value] of Object.entries(fields)) data.append(key, value)
    pictures.forEach((p, i) => data.append('pictures[]', p.blob, `picture-${i + 1}.jpg`))
    try {
      const res = await fetch(DESK, { method: 'POST', body: data, credentials: 'omit', signal: AbortSignal.timeout(60_000) })
      if (res.ok) { setState('sent'); return }
      setFault(res.status === 429 ? 'wait' : 'failed')
    } catch { setFault('failed') }
    setState('write')
  }

  if (state === 'sent') return (
    <div className="sf sf-done" role="status">
      <h2 tabIndex={-1} ref={thanks}>{t.done}</h2>
      <p>{email.trim() ? t.willAnswer : t.noAnswer}</p>
      <button type="button" className="sf-plain" onClick={() => { setText(''); setPictures([]); setState('write'); opened.current = Date.now() }}>{t.again}</button>
    </div>
  )
  const mailto = `mailto:${MAIL}?subject=${encodeURIComponent(location.hostname)}&body=${encodeURIComponent(text.slice(0, 1500))}`
  const say = (...these: Fault[]) => these.includes(fault) && <p className="sf-bad" role="alert" id={`${id}-bad`}>{t[fault as Exclude<Fault, ''>]}{(fault === 'wait' || fault === 'failed') && <> <a href={mailto}>{MAIL}</a></>}</p>
  const [ask, hint] = !ideas ? [t.text, ''] : about === 'problem' ? [t.problemText, t.problemHint] : [t.ideaText, t.ideaHint]
  return (
    <form className="sf" ref={form} onSubmit={(e) => void send(e)} noValidate
      onPaste={(e) => { const files = ideas ? [...e.clipboardData.files] : []; if (files.length) { e.preventDefault(); void add(files) } }}>
      {ideas && (
        <fieldset className="sf-kind">
          <legend>{t.about}</legend>
          {(['problem', 'idea'] as const).map((k) => <label key={k}><input type="radio" name={`${id}-about`} checked={about === k} onChange={() => setAbout(k)} /><span>{t[k]}</span></label>)}
        </fieldset>
      )}
      <div>
        <label htmlFor={`${id}-text`}>{ask}</label>
        {hint && <p className="sf-hint" id={`${id}-hint`}>{hint}</p>}
        <textarea id={`${id}-text`} rows={6} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={fault === 'short' || undefined} aria-describedby={fault === 'short' ? `${id}-bad` : hint ? `${id}-hint` : undefined} />
        {say('short')}
      </div>
      {ideas && (
        <div className="sf-drop" data-over={over || undefined} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files) }}>
          <p><b>{t.pictures}</b> <span>({t.optional})</span></p>
          <p className="sf-hint" id={`${id}-pics`}>{t.picturesHint}</p>
          {pictures.length > 0 && (
            <ul>{pictures.map((p, i) => (
              <li key={p.id}>
                {/* A canvas, not an img: a strict security policy of the page allows no picture from memory. */}
                <canvas role="img" aria-label={`${t.pictures} ${i + 1}`} width={p.small.width} height={p.small.height} ref={(c) => { c?.getContext('2d')?.drawImage(p.small, 0, 0) }} />
                <button type="button" aria-label={`${t.remove} ${i + 1}`} onClick={() => setPictures((now) => now.filter((x) => x.id !== p.id))}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg></button>
              </li>
            ))}</ul>
          )}
          {pictures.length < MOST && (
            <p className="sf-add">
              <label className="sf-plain"><input type="file" accept="image/*" multiple aria-describedby={`${id}-pics`} onChange={(e) => { void add(e.target.files ?? []); e.target.value = '' }} />{t.add}</label>
              <span className="sf-or">{t.or}</span>
            </p>
          )}
          {say('badPicture', 'tooMany')}
        </div>
      )}
      <div className="sf-two">
        {ideas
          ? <div><label htmlFor={`${id}-page`}>{t.page} <span>({t.optional})</span></label><input id={`${id}-page`} type="text" maxLength={200} autoComplete="off" autoCapitalize="none" value={page} onChange={(e) => setPage(e.target.value)} /></div>
          : <div><label htmlFor={`${id}-name`}>{t.name} <span>({t.optional})</span></label><input id={`${id}-name`} type="text" maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></div>}
        <div>
          <label htmlFor={`${id}-mail`}>{t.email} {ideas && <span>({t.emailWhy})</span>}</label>
          <input id={`${id}-mail`} type="email" maxLength={160} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={fault === 'badMail' || undefined} aria-describedby={fault === 'badMail' ? `${id}-bad` : undefined} />
          {say('badMail')}
        </div>
      </div>
      {/* People never see this box. Programs that fill in every box do. */}
      <div className="sf-trap" aria-hidden="true"><label>Website<input type="text" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} /></label></div>
      <p className="sf-hint">{t.sent}</p>
      {say('wait', 'failed')}
      <button className="sf-send" aria-disabled={state === 'busy' || undefined}>{state === 'busy' ? t.sending : t.send}</button>
    </form>
  )
}
