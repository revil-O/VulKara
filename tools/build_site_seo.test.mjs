// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AI_CRAWLERS, jsonLd, llmsFull, llmsTxt, robotsTxt, sitemapXml } from './build_site_seo.mjs'
import { loadGuide, parseGuide, wikiUrl } from './guide_sections.mjs'

const ROOT = join(import.meta.dirname, '..')
const BASE = 'https://www.vulkara.net/'
const GH = 'https://github.com/revil-O/VulKara'
const LANGS = [{ code: 'en', dir: '' }, { code: 'de', dir: 'de/' }, { code: 'es', dir: 'es/' }, { code: 'pt-BR', dir: 'pt-BR/' }, { code: 'pt-PT', dir: 'pt-PT/' }]

const FIXTURE = `# Guide

Intro text.

## Contents

1. [One](#1-one)

## 1. Getting started & more

![pic](a.png)

- a list first

First *sentence* here. Second sentence.

### Installing

\`\`\`
## not a heading
\`\`\`

VulKara comes as a [DMG](x.md). It is signed.

## 2. Über

### Empty

### Next
`

describe('guide sections', () => {
  const s = parseGuide(FIXTURE)
  it('takes numbered chapters and ### headings, not the contents', () => {
    expect(s.map((x) => x.title)).toEqual(['Getting started & more', 'Installing', 'Über', 'Empty', 'Next'])
  })
  it('takes the first sentence of the first plain paragraph without markdown', () => {
    expect(s[0].sentence).toBe('First sentence here.')
    expect(s[1].sentence).toBe('VulKara comes as a DMG.')
    expect(s[3].sentence).toBe('')
  })
  it('links to the wiki page and anchor the wiki builder produces', () => {
    expect(wikiUrl(s[0])).toBe('https://github.com/revil-O/VulKara/wiki/Getting-started-and-more')
    expect(wikiUrl(s[1])).toBe('https://github.com/revil-O/VulKara/wiki/Getting-started-and-more#installing')
    expect(wikiUrl(parseGuide(FIXTURE, 'de')[2])).toBe('https://github.com/revil-O/VulKara/wiki/Uber-de')
  })
  it('reads the real guides in all five languages', () => {
    for (const l of LANGS) expect(parseGuide(loadGuide(ROOT, l.code), l.code).length).toBeGreaterThan(40)
  })
})

describe('structured data and files', () => {
  const sections = parseGuide(loadGuide(ROOT, 'en'), 'en')
  it('JSON-LD parses, is a SoftwareApplication and lists every section title', () => {
    const tag = jsonLd({ lang: LANGS[0], name: 'VulKara', description: 'x </script> y', sections, BASE, VERSION: '1.2.3' })
    const m = /^<script type="application\/ld\+json">(.*)<\/script>$/.exec(tag)
    expect(m).not.toBeNull()
    expect(m[1]).not.toContain('</script')
    const d = JSON.parse(m[1])
    expect(d['@context']).toBe('https://schema.org')
    expect(d['@type']).toBe('SoftwareApplication')
    expect(d.softwareVersion).toBe('1.2.3')
    expect(d.downloadUrl).toBe(`${GH}/releases/latest`)
    expect(d.offers.price).toBe('0')
    expect(d.featureList).toEqual(sections.map((x) => x.title))
  })
  it('sitemap lists 5 languages x start page with alternates, plus changes, benchmarks, results', () => {
    const x = sitemapXml({ BASE, langs: LANGS })
    for (const l of LANGS) for (const p of ['']) expect(x).toContain(`<loc>${BASE}${l.dir}${p}</loc>`)
    expect(x).toContain(`<loc>${BASE}changes/</loc>`)
    expect(x).toContain(`<loc>${BASE}benchmarks/</loc>`)
    expect((x.match(/hreflang="pt-PT"/g) || []).length).toBe(5)
  })
  it('robots.txt allows every listed AI crawler and names the sitemap', () => {
    const r = robotsTxt(BASE)
    for (const a of AI_CRAWLERS) expect(r).toContain(`User-agent: ${a}\nAllow: /`)
    for (const a of ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'CCBot', 'Applebot-Extended']) expect(AI_CRAWLERS).toContain(a)
    expect(r).not.toMatch(/Disallow: \//)
    expect(r).toContain(`Sitemap: ${BASE}sitemap.xml`)
  })
  it('llms.txt has the llmstxt.org shape', () => {
    const t = llmsTxt({ BASE, GH, description: 'A tool.', sections })
    const lines = t.split('\n')
    expect(lines[0]).toBe('# VulKara')
    expect(lines[2]).toBe('> A tool.')
    expect(lines.filter((l) => l.startsWith('## ')).length).toBeGreaterThanOrEqual(3)
    expect(lines.filter((l) => l.startsWith('- ')).every((l) => /^- \[[^\]]+\]\(https:\/\/[^)]+\)(: .+)?$/.test(l))).toBe(true)
  })
  it('llms-full.txt is the guide without pictures', () => {
    const t = llmsFull(loadGuide(ROOT, 'en'))
    expect(t).toContain('## 1. Getting started')
    expect(t).not.toMatch(/!\[/)
    expect(t).not.toMatch(/<\/?(table|tr|td|img|br|sub|b|i)\b/)
    expect(t).toContain('Cinematic: a lighthouse on a rocky coast')
    // no link left that points into the repository relative or to a heading of the guide
    const targets = [...t.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1])
    expect(targets.length).toBeGreaterThan(5)
    expect(targets.every((u) => /^(https?:|mailto:)/.test(u))).toBe(true)
  })
  it('llmsFull rewrites links: files absolute, headings keep the text, placeholders stay', () => {
    const t = llmsFull('See [x](../README.md) and [y](#1-one), <date> and <td>a</td><td>b</td>', GH)
    expect(t).toBe(`See [x](${GH}/blob/main/README.md) and y, <date> and a\nb\n`.replace('a\nb\n', 'a\nb\n'))
  })
  it('no feature page is linked or listed', () => {
    expect(sitemapXml({ BASE, langs: LANGS })).not.toContain('features')
    expect(llmsTxt({ BASE, GH, description: 'x', sections })).not.toContain('/features/')
  })
})
