// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { describe, expect, it } from 'vitest'
import { PassThrough } from 'node:stream'
import type { IncomingMessage } from 'node:http'
import { bearerOf, readBody, tokenEquals } from './http_util'

const reqWith = (headers: Record<string, string>): IncomingMessage => ({ headers }) as unknown as IncomingMessage

describe('http_util', () => {
  it('tokenEquals: never true for an empty token, constant-time match otherwise', () => {
    expect(tokenEquals('', '')).toBe(false)
    expect(tokenEquals('a', 'a')).toBe(true)
    expect(tokenEquals('a', 'ab')).toBe(false)
  })

  it('bearerOf: token after "Bearer ", else empty', () => {
    expect(bearerOf(reqWith({ authorization: 'Bearer xyz' }))).toBe('xyz')
    expect(bearerOf(reqWith({ authorization: 'Basic xyz' }))).toBe('')
    expect(bearerOf(reqWith({}))).toBe('')
  })

  it('readBody: returns the bytes, rejects above max', async () => {
    const ok = new PassThrough()
    const p = readBody(ok as unknown as IncomingMessage, 5)
    ok.end(Buffer.from('abc'))
    expect((await p).toString()).toBe('abc')

    const big = new PassThrough()
    const q = readBody(big as unknown as IncomingMessage, 5)
    big.write(Buffer.alloc(10))
    await expect(q).rejects.toThrow('too large')
    expect(big.destroyed).toBe(true)
  })
})
