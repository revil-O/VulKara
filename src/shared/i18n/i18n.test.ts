// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { CATALOGS, englishText, LANG_NAMES, LANGS, LOCALES, pickLang, regionLocale, resolveLang, translate } from '.'

type Tree = { [k: string]: string | Tree }

/** every text as key -> text (a plural as key.one and key.other) */
function leaves(tree: Tree, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  for (const [k, v] of Object.entries(tree)) {
    if (typeof v === 'string') out[prefix + k] = v
    else leaves(v, `${prefix}${k}.`, out)
  }
  return out
}

const placeholders = (s: string): string[] => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort()

const en = leaves(CATALOGS.en as unknown as Tree)

describe('the texts', () => {
  for (const lang of LANGS.filter((l) => l !== 'en')) {
    const other = leaves(CATALOGS[lang] as unknown as Tree)
    it(`${lang} has the same keys as English`, () => {
      expect(Object.keys(other).filter((k) => !(k in en))).toEqual([])
      expect(Object.keys(en).filter((k) => !(k in other))).toEqual([])
    })
    it(`${lang} has the same placeholders as English`, () => {
      const differ = Object.keys(en).filter((k) => k in other && placeholders(en[k]).join() !== placeholders(other[k]).join())
      expect(differ.map((k) => `${k}: ${other[k]}`)).toEqual([])
    })
    it(`${lang} has no empty texts`, () => {
      expect(Object.keys(other).filter((k) => en[k] !== '' && other[k].trim() === '')).toEqual([])
    })
  }
  it('English has no empty texts and no unfilled placeholders of the {{ }} kind', () => {
    expect(Object.keys(en).filter((k) => en[k].trim() === '' || /\{\{/.test(en[k]))).toEqual([])
  })
})

describe('translate', () => {
  it('fills in placeholders and picks the plural form', () => {
    expect(translate('en', 'settings.runtimes.lastChecked', { when: 'today' })).toBe('Updates last checked: today')
    expect(translate('en', 'no.such.key')).toBe('no.such.key')
    // Models page header: each count has its own singular
    const head = (l: 'en' | 'de' | 'es' | 'pt-BR' | 'pt-PT', m: number, k: number) =>
      translate(l, 'models.subtitle', { models: translate(l, 'models.countModels', { n: m }), loras: translate(l, 'models.countLoras', { n: k }) })
    expect(head('en', 1, 1)).toBe('1 model · 1 LoRA')
    expect(head('en', 2, 3)).toBe('2 models · 3 LoRAs')
    expect(head('de', 1, 1)).toBe('1 Modell · 1 LoRA')
    expect(head('es', 1, 2)).toBe('1 modelo · 2 LoRAs')
    expect(head('pt-BR', 1, 1)).toBe('1 modelo · 1 LoRA')
    expect(head('pt-PT', 3, 1)).toBe('3 modelos · 1 LoRA')
  })
  it('System picks the first language macOS uses that the app has, else English', () => {
    expect(pickLang(['fr-FR', 'de-DE', 'en-US'])).toBe('de')
    expect(pickLang(['pt-BR'])).toBe('pt-BR')
    expect(pickLang(['pt-PT'])).toBe('pt-PT')
    expect(pickLang(['pt_PT'])).toBe('pt-PT')
    // a language without its region: the first variant the app has
    expect(pickLang(['pt'])).toBe('pt-BR')
    expect(pickLang(['de-AT'])).toBe('de')
    expect(pickLang(['es_419'])).toBe('es')
    expect(pickLang(['fr-FR', 'it'])).toBe('en')
    expect(pickLang([])).toBe('en')
    expect(resolveLang('es', ['de-DE'])).toBe('es')
    expect(resolveLang('system', ['de-DE'])).toBe('de')
  })
})

describe('a main text back in English (for the problem report)', () => {
  it('finds the text, also with its placeholders filled in', () => {
    expect(englishText('Die Engine wurde beendet.')).toBe('The engine stopped.')
    expect(englishText('Die Seite dieser LoRA konnte nicht gelesen werden (HTTP 403).')).toBe('The page of this LoRA could not be read (HTTP 403).')
  })
  it('also a text over several lines (a traceback), a text of another language, and never a short template', () => {
    expect(englishText('Die Engine diffusers wurde beendet: Traceback\n  line 2')).toBe('The diffusers engine stopped: Traceback\n  line 2')
    expect(englishText('El motor se detuvo.')).toBe('The engine stopped.')
    expect(englishText('Modell kaputt')).toBe('Modell kaputt')
  })
  it('leaves other texts (an engine error, English) as they are', () => {
    expect(englishText('CUDA out of memory')).toBe('CUDA out of memory')
    expect(englishText('The engine stopped.')).toBe('The engine stopped.')
  })
})

describe('numbers in placeholders', () => {
  it('take the decimal mark of the language, never grouped; English stays as it is', () => {
    expect(translate('en', 'settings.runtimes.confirmRemove', { name: 'MLX', size: 0.9 })).toContain('(0.9 GB)')
    expect(translate('de', 'settings.runtimes.confirmRemove', { name: 'MLX', size: 0.9 })).toContain('0,9 GB')
    expect(translate('de', 'jobs.labels.upscale', { factor: 12345 })).toContain('12345')
  })
})

describe('the languages', () => {
  it('are English and every folder of locales/, each with its name and locale', () => {
    expect(LANGS[0]).toBe('en')
    expect(LANGS).toEqual(expect.arrayContaining(['de', 'es', 'pt-BR', 'pt-PT']))
    for (const l of LANGS) {
      expect(LANG_NAMES[l]).toBeTruthy()
      expect(() => new Intl.NumberFormat(LOCALES[l])).not.toThrow()
    }
  })
  it('a setting that names no language of the app follows macOS', () => {
    expect(resolveLang('xx', ['de-DE'])).toBe('de')
  })
})

describe('the region of macOS', () => {
  it('takes the region macOS adds to another language (rg=), for every pair', () => {
    expect(regionLocale('en-US@rg=dezzzz')).toBe('en-DE')
    expect(regionLocale('en_US@rg=dezzzz')).toBe('en-DE')
    expect(regionLocale('pt_BR@rg=ptzzzz')).toBe('pt-PT')
    expect(regionLocale('es_ES@calendar=gregorian;rg=mxzzzz')).toBe('es-MX')
  })
  it('reads the plain forms, with an underscore too', () => {
    expect(regionLocale('de-DE')).toBe('de-DE')
    expect(regionLocale('en_DE')).toBe('en-DE')
    expect(regionLocale('zh_Hans_CN')).toBe('zh-Hans-CN')
    expect(regionLocale('en_US@calendar=gregorian')).toBe('en-US')
  })
  it('gives nothing for what it cannot read: the formats of the language apply', () => {
    for (const bad of ['', 'und', '@@@', 'x_y_z_1234567890']) expect(regionLocale(bad)).toBeUndefined()
  })
})
