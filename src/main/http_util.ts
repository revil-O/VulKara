// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// Small HTTP helpers shared by the remote web UI server and the image API server.

import type { IncomingMessage, ServerResponse } from 'node:http'
import { timingSafeEqual } from 'node:crypto'

/** Constant-time token check; an empty token never matches. Unequal lengths are refused before the compare. */
export function tokenEquals(given: string, token: string): boolean {
  if (!token) return false
  const a = Buffer.from(given)
  const b = Buffer.from(token)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** The token after "Bearer " in the Authorization header, else ''. */
export function bearerOf(req: IncomingMessage): string {
  const auth = req.headers.authorization
  return auth && auth.startsWith('Bearer ') ? auth.slice(7) : ''
}

/** Read the whole body; above max bytes reject 'too large' and stop collecting (or the limit would not cap memory).
 *  destroy: also destroy the request; false leaves the socket to the caller, who must answer and then cut it. */
export function readBody(req: IncomingMessage, max: number, destroy = true): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > max) {
        if (size - chunk.length <= max) reject(new Error('too large'))
        if (destroy) req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

export const json = (res: ServerResponse, code: number, body: unknown): void => {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

/** On every answer: no type guessing, never inside a frame of another page, no address (with a token) as referrer. */
export function securityHeaders(res: ServerResponse): void {
  res.setHeader('x-content-type-options', 'nosniff')
  res.setHeader('x-frame-options', 'DENY')
  res.setHeader('content-security-policy', "frame-ancestors 'none'")
  res.setHeader('referrer-policy', 'no-referrer')
}
