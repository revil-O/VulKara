// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// Stand-in for the Swift develop helper in unit tests: same line protocol, behaviour picked by the photo's path.
import { createInterface } from 'node:readline'
import { existsSync, writeFileSync } from 'node:fs'

const raced = new Set()
const reply = (o) => process.stdout.write(JSON.stringify(o) + '\n')
createInterface({ input: process.stdin }).on('line', (line) => {
  let m
  try { m = JSON.parse(line) } catch { return reply({ id: null, ok: false, error: 'Not a JSON object line' }) }
  const { id, cmd, path = '', out } = m
  if (cmd === 'render') {
    if (path.includes('crash')) process.exit(1)
    if (path.includes('hang')) return
    // half written when it is stopped, like the real helper's <out>.part
    if (path.includes('stall')) return writeFileSync(out + '.part', 'half')
    // another writer takes the name between our check and the helper's write, once
    if (path.includes('race') && !raced.size) { raced.add(out); writeFileSync(out, 'x') }
    if (existsSync(out)) return reply({ id, ok: false, error: `File already exists: ${out}` })
    writeFileSync(out, 'rendered ' + path)
    return reply({ id, ok: true, out })
  }
  if (cmd === 'preview') { writeFileSync(out, 'p'); return reply({ id, ok: true, out, ms: 1 }) }
  if (cmd === 'info' || cmd === 'auto') return reply({ id, ok: true, pid: process.pid })
  if (cmd === 'forget') return reply({ id, ok: true })
  reply({ id, ok: false, error: 'Unknown command' })
})
