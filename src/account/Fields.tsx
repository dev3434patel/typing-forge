import { useState, type FormEvent, type ReactNode } from 'react'
import type { Words } from './words'

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="spa-field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}

export function Secret({ t, label, name, value, set, hint, first }: { t: Words; label: string; name: 'current-password' | 'new-password'; value: string; set: (v: string) => void; hint?: string; first?: boolean }) {
  const [seen, setSeen] = useState(false)
  return (
    <div>
      <Field label={label} hint={hint}><input data-first={first ? '' : undefined} type={seen ? 'text' : 'password'} name={name} autoComplete={name} required maxLength={200} spellCheck={false} autoCapitalize="none" value={value} onChange={(e) => set(e.target.value)} /></Field>
      <Tick checked={seen} set={setSeen}>{t.show}</Tick>
    </div>
  )
}

export function Tick({ checked, set, children }: { checked: boolean; set: (v: boolean) => void; children: ReactNode }) {
  return <label className="spa-tick"><input type="checkbox" checked={checked} onChange={(e) => set(e.target.checked)} /><span>{children}</span></label>
}

export function Go({ busy, t, danger, children }: { busy: boolean; t: Words; danger?: boolean; children: ReactNode }) {
  return <button type="submit" className={danger ? 'spa-main spa-danger' : 'spa-main'} aria-disabled={busy || undefined}>{busy ? t.wait : children}</button>
}

export function Big({ title, about, busy, onClick }: { title: string; about: string; busy: boolean; onClick: () => void }) {
  return <button type="button" className="spa-big" aria-disabled={busy || undefined} onClick={onClick}><b>{title}</b>{about && <span>{about}</span>}</button>
}

export type Send = (e: FormEvent, work: () => Promise<void>, own?: Partial<Words['why']>) => void

export const Cross = () => <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg>
