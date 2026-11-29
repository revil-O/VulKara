// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// What search engines, crawlers and AI agents read, all generated from the user guide (tools/guide_sections.mjs) by
// tools/build_site_pages.mjs, invisible to visitors: the JSON-LD block of the start pages, robots.txt,
// sitemap.xml, llms.txt and llms-full.txt. Nothing here is edited by hand: a new release's guide is the only source.
import { wikiUrl } from './guide_sections.mjs'

// JSON-LD SoftwareApplication of a start page, as the <script> block for the head. Data only: the CSP's script-src
// 'self' does not run it, and "<" is escaped so that the text can never close the tag.
export function jsonLd({ lang, name, description, sections, BASE, VERSION }) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name,
    description,
    applicationCategory: 'MultimediaApplication',
    operatingSystem: 'macOS',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    license: 'https://polyformproject.org/licenses/noncommercial/1.0.0',
    softwareVersion: VERSION,
    downloadUrl: 'https://github.com/revil-O/VulKara/releases/latest',
    url: BASE + lang.dir,
    image: BASE + 'social_preview.png',
    inLanguage: lang.code,
    featureList: sections.map((s) => s.title),
  }
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`
}

export const AI_CRAWLERS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'PerplexityBot',
  'Google-Extended', 'CCBot', 'Applebot-Extended', 'Bytespider', 'cohere-ai', 'Meta-ExternalAgent', 'Amazonbot']

export const robotsTxt = (BASE) => `# VulKara: everything may be read, by search engines and AI crawlers alike.
User-agent: *
Allow: /

${AI_CRAWLERS.map((a) => `User-agent: ${a}\nAllow: /`).join('\n\n')}

Sitemap: ${BASE}sitemap.xml
`

// every start page in all languages (with their language alternates), then the English-only pages
export function sitemapXml({ BASE, langs, single = ['changes/', 'benchmarks/', 'results/'] }) {
  const group = (path) => langs.map((l) => {
    const alts = langs.map((a) => `    <xhtml:link rel="alternate" hreflang="${a.code}" href="${BASE}${a.dir}${path}"/>`).join('\n')
    return `  <url>\n    <loc>${BASE}${l.dir}${path}</loc>\n${alts}\n    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE}${path}"/>\n  </url>`
  }).join('\n')
  const one = (path) => `  <url>\n    <loc>${BASE}${path}</loc>\n  </url>`
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${[group(''), ...single.map(one)].join('\n')}
</urlset>
`
}

// llms.txt in the llmstxt.org form: H1, a quote with the summary, then sections of "- [name](url): note" lists
export function llmsTxt({ BASE, GH, description, sections }) {
  const blob = `${GH}/blob/main`
  const chapters = sections.filter((s) => s.level === 2)
  return `# VulKara

> ${description}

VulKara is free software for Macs with Apple silicon (source available under PolyForm Noncommercial 1.0.0). Everything is computed on the Mac itself; prompts, pictures and paths never leave it.

## Features

${chapters.map((c) => `- [${c.title}](${wikiUrl(c)})${c.sentence ? ': ' + c.sentence : ''}`).join('\n')}

## Documentation

- [User guide](${blob}/docs/USER_GUIDE.md): every page of the app, every setting, where the data is
- [Full user guide as one text](${BASE}llms-full.txt): the English guide as Markdown without pictures
- [Wiki](https://github.com/revil-O/VulKara/wiki): the guide chapter by chapter
- [Changes](${BASE}changes/): new features and fixes of every release

## Measurements

- [Benchmarks](${BASE}benchmarks/): generation times and memory use per model and Mac
- [Results](${BASE}results/): pictures made with VulKara at full size

## Download

- [Latest release](${GH}/releases/latest): the DMG for macOS; also \`brew install --cask revil-O/tap/vulkara\`
- [Source code](${GH}): repository and issue tracker
`
}

// the whole English guide for llms-full.txt: plain Markdown. Pictures go, the guide's few HTML tables become lines of
// text (only the tags the guide uses; <date>, <version> and the like in the prose are placeholders and stay), links to
// files become absolute (the guide sits in docs/ of the repository), links to a heading of the guide keep only their text.
const HTML_TAGS = /<\/?(?:table|tr|td|img|br|sub|b|i)\b[^>]*>/g
export const llmsFull = (guideMarkdown, GH = 'https://github.com/revil-O/VulKara') => guideMarkdown
  .replace(/!\[(?:[^\[\]]|\[[^\]]*\])*\]\([^)]*\)/g, '')
  .replace(/<\/td>|<br\s*\/?>/g, '\n')
  .replace(HTML_TAGS, '')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
  .replace(/\[([^\]]*)\]\(([^)\s]+)\)/g, (m, text, url) => /^(https?:|mailto:)/.test(url) ? m
    : url.startsWith('#') ? text : `[${text}](${new URL(url, `${GH}/blob/main/docs/USER_GUIDE.md`).href})`)
  .replace(/[ \t]+\n/g, '\n')
  .replace(/\n{3,}/g, '\n\n')
  .trim() + '\n'
