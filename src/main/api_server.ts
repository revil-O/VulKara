// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// The image API: a small OpenAI-compatible HTTP server (GET /v1/models, POST /v1/images/generations, text to image
// only) for okAI-helper. Pure routes: everything VulKara-specific comes in through ApiDeps, so it runs without Electron.

import { createServer, type IncomingMessage, type Server, type ServerOptions, type ServerResponse } from 'node:http'
import { bearerOf, json, readBody, securityHeaders, tokenEquals } from './http_util'
import { redact } from './log_redact'

export interface ApiModel { id: string; name: string; defaults: { steps: number; guidance: number; size: string }; sizes: string[] }
export interface ApiRequest { model: string; prompt: string; n: number; width: number; height: number; steps?: number; guidance?: number }
export type ApiOutcome =
  | { state: 'done'; files: string[] }
  | { state: 'failed'; error: string; filtered?: boolean }
  | { state: 'cancelled' }

/** Thrown by deps.add when VulKara refuses the job: 400 for the caller's request (a prohibited prompt, a missing
 *  prompt enhancer), 500 'refused' for a state of VulKara (no content filter, an incomplete model). */
export class ApiRefusal extends Error {
  constructor(message: string, readonly status = 400, readonly code = 'prompt_refused') { super(message) }
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
export const isPng = (buf: Buffer): boolean => buf.subarray(0, 8).equals(PNG_SIGNATURE)

export interface ApiDeps {
  /** the API token; '' refuses every request */
  token(): string
  /** true: listen on every interface, else only on 127.0.0.1 */
  lan(): boolean
  log(line: string): void
  models(): ApiModel[]
  /** a reason while VulKara can not take a job (answered with 503) */
  busy(): string | undefined
  /** queue the jobs, resolves with their ids; throws ApiRefusal */
  add(req: ApiRequest): Promise<string[]>
  /** resolves when every id has ended */
  settle(ids: string[]): Promise<ApiOutcome[]>
  cancel(ids: string[]): void
  /** the result file as PNG bytes */
  png(file: string): Promise<Buffer>
}

const MAX_BODY = 64 * 1024
const MAX_OPEN_CALLS = 2
const MAX_IMAGE = 20 * 1024 * 1024
const FREE_PORT_TRIES = 20
const MEMORY_REFUSAL = /needs about \d+ GB RAM/

class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message) }
}

function fail(res: ServerResponse, status: number, code: string, message: string): void {
  json(res, status, { error: { message, type: status < 500 ? 'invalid_request_error' : 'server_error', code } })
}

// engine and queue messages can name files of this Mac: the client gets them without the local paths
const safe = (message: string): string => redact(message).text

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max

/** The request fields checked against the contract; throws ApiError. */
function parseRequest(models: ApiModel[], body: unknown): ApiRequest {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(400, 'invalid_request', 'The body must be a JSON object')
  const b = body as Record<string, unknown>
  if (typeof b.model !== 'string' || !b.model) throw new ApiError(400, 'invalid_model', 'model is required')
  const model = models.find((m) => m.id === b.model)
  if (!model) throw new ApiError(404, 'model_not_found', `The model '${b.model}' does not exist`)
  const prompt = typeof b.prompt === 'string' ? b.prompt.trim() : ''
  if (prompt.length < 1 || prompt.length > 4000) throw new ApiError(400, 'invalid_prompt', 'prompt must be 1 to 4000 characters')
  const n = b.n ?? 1
  if (!isInt(n, 1, 4)) throw new ApiError(400, 'invalid_n', 'n must be an integer from 1 to 4')
  const size = b.size ?? model.defaults.size
  if (typeof size !== 'string' || !/^\d+x\d+$/.test(size) || !model.sizes.includes(size)) {
    throw new ApiError(400, 'invalid_size', `size must be one of ${model.sizes.join(', ')}`)
  }
  if (b.response_format !== undefined && b.response_format !== 'b64_json') {
    throw new ApiError(400, 'invalid_response_format', "response_format must be 'b64_json'")
  }
  if (b.steps !== undefined && !isInt(b.steps, 1, 80)) throw new ApiError(400, 'invalid_steps', 'steps must be an integer from 1 to 80')
  const guidance = b.guidance
  if (guidance !== undefined && !(typeof guidance === 'number' && guidance >= 0 && guidance <= 20)) {
    throw new ApiError(400, 'invalid_guidance', 'guidance must be a number from 0 to 20')
  }
  const [width, height] = size.split('x').map(Number)
  return { model: model.id, prompt, n, width, height, steps: b.steps as number | undefined, guidance: guidance as number | undefined }
}

/** The answer when no picture came through: the first failure decides. */
function noPicture(outcomes: ApiOutcome[]): ApiError {
  const failed = outcomes.find((o): o is Extract<ApiOutcome, { state: 'failed' }> => o.state === 'failed')
  // cancelled in the app: a state of VulKara the caller may retry, not a fault of the request
  if (!failed) return new ApiError(503, 'cancelled', 'The generation was cancelled in VulKara')
  const message = safe(failed.error)
  if (failed.filtered) return new ApiError(400, 'content_policy_violation', message)
  if (MEMORY_REFUSAL.test(failed.error)) return new ApiError(422, 'insufficient_memory', message)
  return new ApiError(500, 'generation_failed', message)
}

/** The image API server. start() listens on the port asked for or the next free one and returns the real port;
 *  stop() closes every connection, which cancels the jobs of calls still waiting. */
export function createApiServer(deps: ApiDeps, opts: Pick<ServerOptions, 'requestTimeout' | 'connectionsCheckingInterval'> = {}): { start(port: number): Promise<number>; stop(): Promise<void>; port(): number } {
  let server: Server | undefined
  const calls = new Set<() => void>()
  let open = 0  // calls past the checks, waiting for their jobs

  async function generate(req: IncomingMessage, res: ServerResponse): Promise<void> {
    let ids: string[] | undefined
    let gone = false
    // the client went away (or stop()) before the answer: cancel the jobs once, at once or as soon as add() returns
    const drop = (): void => {
      if (gone || res.writableEnded) return
      gone = true
      if (ids) deps.cancel(ids)
    }
    calls.add(drop)
    // also ends the awaits below, so a call whose socket closed leaves nothing hanging
    const closed = new Promise<null>((resolve) => res.on('close', () => {
      calls.delete(drop)
      drop()
      resolve(null)
    }))

    if (Number(req.headers['content-length']) > MAX_BODY) {
      res.setHeader('connection', 'close')
      fail(res, 413, 'too_large', 'The request is larger than 64 KB')
      return void req.resume()
    }
    let raw: Buffer | null
    try {
      raw = await Promise.race([readBody(req, MAX_BODY, false), closed])
    } catch (err) {
      // any other read error means the socket is dead: nothing to answer
      if (err instanceof Error && err.message === 'too large') {
        // no Content-Length (chunked): answer first, then cut the rest off, so the client can read the 413
        res.setHeader('connection', 'close')
        fail(res, 413, 'too_large', 'The request is larger than 64 KB')
        res.once('finish', () => req.destroy())
      }
      return
    }
    if (!raw) return
    let body: unknown
    try {
      body = JSON.parse(raw.toString('utf8'))
    } catch {
      return fail(res, 400, 'invalid_json', 'The body is not valid JSON')
    }
    const request = parseRequest(deps.models(), body)
    const busy = deps.busy()
    if (busy) return fail(res, 503, 'busy', busy)
    if (open >= MAX_OPEN_CALLS) return fail(res, 503, 'busy', `VulKara is already making pictures for ${MAX_OPEN_CALLS} requests: try again when one is done`)
    open++
    try {
      try {
        ids = await deps.add(request)
      } catch (err) {
        if (err instanceof ApiRefusal) return fail(res, err.status, err.code, safe(err.message))
        throw err
      }
      if (gone) return deps.cancel(ids)
      const outcomes = await Promise.race([deps.settle(ids), closed])
      if (!outcomes) return
      const files = outcomes.flatMap((o) => (o.state === 'done' ? o.files : []))
      if (!files.length) throw noPicture(outcomes)
      const data: { b64_json: string }[] = []
      for (const file of files) {
        const png = await deps.png(file)
        if (!isPng(png)) throw new ApiError(500, 'image_unreadable', 'A picture could not be read as PNG')
        if (png.length > MAX_IMAGE) throw new ApiError(500, 'image_too_large', 'A picture is larger than 20 MiB')
        data.push({ b64_json: png.toString('base64') })
      }
      json(res, 200, { created: Math.floor(Date.now() / 1000), data })
    } finally {
      open--
    }
  }

  async function answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
    // the token first, so a caller without it learns nothing (not even which paths exist)
    if (!tokenEquals(bearerOf(req), deps.token())) return fail(res, 401, 'unauthorized', 'Missing or wrong bearer token')
    const path = (req.url ?? '/').split('?')[0]
    if (req.method === 'GET' && path === '/v1/models') {
      const data = deps.models().map((m) => ({ id: m.id, object: 'model', owned_by: 'vulkara', vulkara: { name: m.name, defaults: m.defaults, sizes: m.sizes } }))
      return json(res, 200, { object: 'list', data })
    }
    if (req.method === 'POST' && path === '/v1/images/generations') return generate(req, res)
    fail(res, 404, 'not_found', 'Unknown path')
  }

  function route(req: IncomingMessage, res: ServerResponse): void {
    securityHeaders(res)
    answer(req, res).catch((err: unknown) => {
      if (res.writableEnded || res.destroyed) return
      if (err instanceof ApiError) return fail(res, err.status, err.code, err.message)
      const message = err instanceof Error ? err.message : String(err)
      deps.log(`[api] ${message}`)
      if (!res.headersSent) fail(res, 500, 'internal_error', 'Internal error')
      else res.destroy()
    })
  }

  const listen = (p: number): Promise<Server> => new Promise((resolve, reject) => {
    // Node's request/headers timeouts only bound receiving the request, not a long job: keep the defaults
    // (slowloris guard); opts only lets the test lower them
    const s = createServer(opts, route)
    s.once('error', reject)
    s.listen(p, deps.lan() ? '0.0.0.0' : '127.0.0.1', () => {
      s.off('error', reject)
      s.on('error', (err) => deps.log(`[api] ${err.message}`))
      resolve(s)
    })
  })

  return {
    async start(port: number): Promise<number> {
      if (server) return (server.address() as { port: number }).port
      // the port asked for, else the next free one: another app may hold it
      for (let p = port, tries = 0; tries < FREE_PORT_TRIES; p = port === 0 ? 0 : p + 1, tries++) {
        try {
          server = await listen(p)
          const real = (server.address() as { port: number }).port
          deps.log(`[api] serving on port ${real}`)
          return real
        } catch (err) {
          if ((err as NodeJS.ErrnoException).code !== 'EADDRINUSE' || port === 0) {
            deps.log(`[api] ${err instanceof Error ? err.message : String(err)}`)
            throw err
          }
        }
      }
      deps.log(`[api] no free port from ${port} to ${port + FREE_PORT_TRIES - 1}`)
      throw new Error('no free port')
    },
    stop(): Promise<void> {
      return new Promise((resolve) => {
        if (!server) return resolve()
        const s = server
        server = undefined
        // cancel before the sockets go: their 'close' events come later than stop() may resolve
        for (const drop of calls) drop()
        s.close(() => resolve())
        s.closeAllConnections()
      })
    },
    port(): number {
      const addr = server?.address()
      return addr && typeof addr === 'object' ? addr.port : 0
    },
  }
}
