// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// The one place that reads the user guide (docs/USER_GUIDE.md and docs/<lang>/USER_GUIDE.md) into a list of sections:
// the website's feature pages, the JSON-LD featureList and llms.txt use it. tools/guide_sections.py does the same for
// the wiki builder; a test keeps the two equal.
//
// A section is a numbered chapter ("## 3. Text to image") or a "###" heading inside one. The unnumbered "## Contents"
// (table of contents) is skipped: it only lists the chapters again. Headings inside code fences are ignored.
// The sentence is the first sentence of the section's first plain paragraph (no picture, table, list, quote or HTML
// line), with markdown and HTML removed; empty when the heading is followed by another heading first.
// The link targets follow tools/wiki/wiki_build.py: one wiki page per chapter ("<Chapter>" or "<Chapter>-<lang>"),
// a "###" heading is an anchor on its chapter's page.
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

export const WIKI = 'https://github.com/revil-O/VulKara/wiki/'

const plain = (s) => s
  .replace(/!\[(?:[^\[\]]|\[[^\]]*\])*\]\([^)]*\)/g, '')
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/<[^>]+>/g, '')
  .replace(/[*`]/g, '')
  .replace(/\s+/g, ' ')
  .trim()

// GitHub/Gitea heading anchor (same rule as slug() in wiki_build.py)
export const slug = (t) => t.replace(/<[^>]+>/g, '').trim().toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, '').replace(/ /g, '-')

// wiki page name of a chapter title ("3. Über & mehr" -> "Uber-and-mehr")
export const pageName = (t) => t.replace(/^\d+\.\s*/, '').replace(/&/g, 'and').replace(/,/g, '')
  .replace(/ß/g, 'ss').normalize('NFKD').replace(/[^\x00-\x7f]/g, '').trim().replace(/\s+/g, '-')

const firstSentence = (s) => (/^(.*?[.!?])(?=\s+[A-ZÀ-ÝÑ¿¡]|$)/s.exec(s) || [0, s])[1]

export function parseGuide(markdown, lang = 'en') {
  const lines = markdown.split('\n')
  const out = []
  let fence = false
  let chapter = null
  const headings = []
  lines.forEach((l, i) => {
    if (/^```/.test(l)) fence = !fence
    if (fence) return
    const m = /^(#{2,3}) (.+)$/.exec(l)
    if (m) headings.push({ i, level: m[1].length, raw: m[2].trim() })
  })
  for (const h of headings) {
    if (h.level === 2) {
      if (!/^\d+\.\s/.test(h.raw)) { chapter = null; continue }
      chapter = pageName(h.raw) + (lang === 'en' ? '' : '-' + lang)
    } else if (!chapter) continue
    // first plain paragraph: skip blank lines, stop at the next heading
    let sentence = ''
    let j = h.i + 1
    let inFence = false
    const para = []
    for (; j < lines.length; j++) {
      const l = lines[j]
      if (/^```/.test(l)) { inFence = !inFence; continue }
      if (/^#{1,6} /.test(l) && !inFence) break
      if (inFence) continue
      if (!l.trim()) { if (para.length) break; continue }
      if (!para.length && /^(!|<|\||>|[-*] |\d+\. |---)/.test(l)) { // not a plain paragraph: skip it whole
        while (j + 1 < lines.length && lines[j + 1].trim()) j++
        continue
      }
      para.push(l)
    }
    sentence = firstSentence(plain(para.join(' ')))
    const title = plain(h.raw.replace(/^\d+\.\s*/, ''))
    out.push({ level: h.level, title, sentence, page: chapter, anchor: h.level === 3 ? slug(h.raw) : '' })
  }
  return out
}

export const wikiUrl = (s) => WIKI + s.page + (s.anchor ? '#' + s.anchor : '')

// docs/USER_GUIDE.md for English, docs/<lang>/USER_GUIDE.md for the others; null when a language has no guide
export function loadGuide(root, lang) {
  const f = lang === 'en' ? join(root, 'docs/USER_GUIDE.md') : join(root, 'docs', lang, 'USER_GUIDE.md')
  return existsSync(f) ? readFileSync(f, 'utf8') : null
}
export function loadSections(root, lang) {
  const md = loadGuide(root, lang)
  return md ? parseGuide(md, lang) : []
}
