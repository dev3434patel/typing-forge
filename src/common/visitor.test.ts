// @vitest-environment jsdom
/**
 * The parts that every Sparow product shares and that only live in a browser: Back on a phone, lost internet, the cookie
 * choice, the first-visit guide and the question after finished work. The same file is in every product.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// jsdom has no top layer: these stand in for it, with the events a browser sends.
const open = new Set<HTMLDialogElement>()
const D = HTMLDialogElement.prototype
D.showModal = function () { this.setAttribute('open', ''); open.add(this) }
D.close = function () { if (!open.delete(this)) return; this.removeAttribute('open'); setTimeout(() => this.dispatchEvent(new Event('close'))) }
const all = document.querySelectorAll.bind(document)
document.querySelectorAll = ((what: string) => (what === 'dialog:modal' ? [...open].filter((d) => d.isConnected) : all(what))) as typeof document.querySelectorAll
window.matchMedia ??= ((media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia

const until = (ok: () => unknown) => vi.waitFor(() => { if (!ok()) throw new Error('not yet') }, { timeout: 4000, interval: 20 })
const rest = (ms: number) => new Promise((go) => setTimeout(go, ms))
const steps = () => (history.state as { sparowOpen?: number } | null)?.sparowOpen ?? 0
const dialog = (own = false) => { const d = document.createElement('dialog'); if (own) d.dataset.ownBack = ''; document.body.append(d); d.showModal(); return d }

beforeEach(() => { document.body.replaceChildren(); localStorage.clear() })
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('Back on a phone', () => {
  beforeEach(async () => { await import('./back') })

  it('closes an open window and stays on the page', async () => {
    const at = location.href, d = dialog()
    await until(() => steps() === 1)
    history.back()
    await until(() => !d.open)
    await until(() => steps() === 0)
    expect(location.href).toBe(at)
  })
  it('closes only the window on top', async () => {
    const below = dialog()
    await until(() => steps() === 1)
    const top = dialog()
    await until(() => steps() === 2)
    history.back()
    await until(() => !top.open)
    expect(below.open).toBe(true)
    await rest(500)
    history.back()
    await until(() => !below.open)
  })
  it('takes its step back when the window is closed by hand', async () => {
    const d = dialog()
    await until(() => steps() === 1)
    d.close()
    await until(() => steps() === 0)
  })
  it('leaves a window alone that has an address of its own', async () => {
    const d = dialog(true)
    await rest(150)
    expect(steps()).toBe(0)
    d.close()
  })
  it('asks a window first, and keeps it when it says no', async () => {
    const d = dialog()
    d.addEventListener('cancel', (e) => e.preventDefault(), { once: true })
    await until(() => steps() === 1)
    history.back()
    await rest(600)
    expect(d.open).toBe(true)
    d.close()
    await until(() => steps() === 0)
  })
})

describe('lost internet', () => {
  const online = (on: boolean) => Object.defineProperty(navigator, 'onLine', { value: on, configurable: true })
  afterEach(() => online(true))

  it('waits for a part, says so, and fetches it again when the internet is back', async () => {
    // Brings offline.ts with it.
    await import('./back')
    const { part } = await import('./part')
    online(false)
    const button = document.createElement('button')
    document.body.append(button)
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('Failed to fetch dynamically imported module')).mockResolvedValue('here')
    let got = ''
    button.addEventListener('click', () => void part(load).then((x) => { got = x }))
    button.click()
    await until(() => document.querySelector('.sparow-offline [role="status"]')?.textContent?.includes('No internet'))
    expect(got).toBe('')
    online(true)
    dispatchEvent(new Event('online'))
    await until(() => got === 'here')
    expect(load).toHaveBeenCalledTimes(2)
    await until(() => !document.querySelector('.sparow-offline'))
  })
})

describe('the cookie choice', () => {
  type Ads = { adsbygoogle?: { requestNonPersonalizedAds?: number } }
  beforeEach(() => { delete (window as Ads).adsbygoogle })

  it('writes nothing before somebody chooses, and keeps the choice', async () => {
    const { choose, chosen, COOKIES, personal } = await import('../cookies/choice')
    expect(chosen()).toBe(null)
    expect(localStorage.getItem(COOKIES)).toBe(null)
    choose('plain')
    expect([chosen(), personal(), (window as Ads).adsbygoogle?.requestNonPersonalizedAds]).toEqual(['plain', false, 1])
    choose('all')
    expect([chosen(), personal(), (window as Ads).adsbygoogle?.requestNonPersonalizedAds]).toEqual(['all', true, 0])
  })
  it('follows a browser that asks not to share, until its owner says otherwise', async () => {
    const { choose, personal, prepareAds } = await import('../cookies/choice')
    Object.defineProperty(navigator, 'globalPrivacyControl', { value: true, configurable: true })
    try {
      expect(personal()).toBe(false)
      prepareAds()
      expect((window as Ads).adsbygoogle?.requestNonPersonalizedAds).toBe(1)
      choose('all')
      expect(personal()).toBe(true)
    } finally { delete (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl }
  })
  it('takes a damaged entry for no choice', async () => {
    const { chosen, COOKIES } = await import('../cookies/choice')
    for (const bad of ['{', 'null', '{"ads":"everything"}', '[]']) { localStorage.setItem(COOKIES, bad); expect(chosen(), bad).toBe(null) }
  })
})

describe('the first-visit guide', () => {
  it('remembers an answer, and counts as answered where nothing can be stored', async () => {
    const { KEY, remember } = await import('../tour')
    expect(remember()).toBe(null)
    expect([remember('done'), remember(), localStorage.getItem(KEY)]).toEqual(['done', 'done', 'done'])
    vi.stubGlobal('localStorage', { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } })
    expect(remember()).toBe('done')
  })
})

describe('the question after finished work', () => {
  const ask = async () => {
    const { show } = await import('../felt/card')
    const sent = vi.fn<(url: string, how: RequestInit) => Promise<Response>>(async () => new Response('{}'))
    vi.stubGlobal('fetch', sent)
    show()
    await until(() => document.querySelector('.spc-bar [role="status"]')?.textContent)
    return sent
  }
  const press = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.spc-bar button')].find((b) => b.textContent === label)!.click()

  it('sends one answer without cookies or words of the visitor', async () => {
    const sent = await ask()
    press('Good')
    expect(sent).toHaveBeenCalledTimes(1)
    const [url, how] = sent.mock.calls[0]!
    expect(url).toBe('/sparow-account/api.php')
    expect(how.credentials).toBe('omit')
    expect(JSON.parse(String(how.body))).toEqual({ act: 'felt', how: 'good' })
    expect(document.querySelector('.spc-bar')?.textContent).toContain('Thank you')
    document.querySelector<HTMLButtonElement>('.spc-x')!.click()
  })
  it('shows the way to us after a bad answer', async () => {
    document.body.innerHTML = '<a href="/feedback">Problems and ideas</a>'
    await ask()
    press('Not good')
    expect(document.querySelector<HTMLAnchorElement>('.spc-bar a')?.pathname).toBe('/feedback')
    document.querySelector<HTMLButtonElement>('.spc-x')!.click()
  })
  it('leaves when somebody goes on working, and is not asked again soon', async () => {
    const sent = await ask()
    document.body.append(document.createElement('input'))
    document.querySelector('input')!.dispatchEvent(new InputEvent('input', { bubbles: true }))
    expect(document.querySelector('.spc-bar')).toBe(null)
    expect(sent).not.toHaveBeenCalled()
    const { FELT } = await import('../felt/watch')
    expect(Date.now() - Number(localStorage.getItem(FELT))).toBeLessThan(5000)
  })
})
