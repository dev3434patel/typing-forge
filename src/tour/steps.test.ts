import { describe, expect, it } from 'vitest'
import { tourLink } from './index'
import { hello, steps } from './steps'
import { words, type Lang } from './words'

describe('the first-visit guide', () => {
  const langs = Object.keys(hello) as Lang[]
  it('says everything in each language of the site', () => {
    for (const lang of langs) {
      for (const part of [hello, ...steps]) {
        const [title, text] = part[lang] ?? ['', '']
        expect(title.length, `${lang}: title of ${part.en[0]}`).toBeGreaterThan(2)
        expect(title.length, `${lang}: ${title}`).toBeLessThan(45)
        expect(text.length, `${lang}: text of ${part.en[0]}`).toBeGreaterThan(10)
        expect(text.length, `${lang}: ${text}`).toBeLessThan(170)
      }
      expect(words[lang].count).toContain('{{current}}')
    }
  })
  it('is short and names each place once', () => {
    expect(steps.length).toBeGreaterThan(3)
    expect(steps.length).toBeLessThan(8)
    const places = steps.map((s) => String(s.on))
    expect(new Set(places).size).toBe(places.length)
  })
  it('has a link for the footer', () => {
    expect(tourLink.en.href).toBe('/#tour')
    expect(tourLink.hi.href).toBe('/hi#tour')
  })
})
