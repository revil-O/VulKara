// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createServer, request as httpRequest } from 'node:http'
import { ApiRefusal, createApiServer, type ApiDeps, type ApiModel, type ApiOutcome } from './api_server'

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const pngOf = (name: string): Buffer => Buffer.concat([SIG, Buffer.from(name)])

const MODEL: ApiModel = { id: 'flux', name: 'FLUX', defaults: { steps: 4, guidance: 3.5, size: '1024x1024' }, sizes: ['1024x1024', '768x1344'] }

function fakeDeps(over: Partial<ApiDeps> = {}): ApiDeps {
  return {
    token: () => 'tok',
    lan: () => false,
    log: () => {},
    models: () => [MODEL],
    busy: () => undefined,
    add: vi.fn(async () => ['j1']),
    settle: vi.fn(async (ids: string[]) => ids.map((id): ApiOutcome => ({ state: 'done', files: [`${id}.png`] }))),
    cancel: vi.fn(),
    png: async (file: string) => pngOf(`png:${file}`),
    ...over,
  }
}

let servers: ReturnType<typeof createApiServer>[] = []
afterEach(async () => {
  await Promise.all(servers.map((s) => s.stop()))
  servers = []
})

async function serve(deps: ApiDeps): Promise<number> {
  const s = createApiServer(deps)
  servers.push(s)
  return s.start(0)
}

async function call(port: number, path: string, opts: { method?: string; body?: unknown; raw?: string; token?: string | null } = {}) {
  const token = opts.token === undefined ? 'tok' : opts.token
  const r = await fetch(`http://127.0.0.1:${port}${path}`, {
    method: opts.method ?? 'POST',
    headers: token === null ? {} : { authorization: `Bearer ${token}` },
    body: opts.raw ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
  })
  return { status: r.status, body: (await r.json()) as any }
}

const gen = (port: number, body: unknown) => call(port, '/v1/images/generations', { body })
const ok = { model: 'flux', prompt: 'a cat' }

describe('api_server', () => {
  it('401 without or with a wrong bearer, and always with an empty token', async () => {
    const port = await serve(fakeDeps())
    expect((await call(port, '/v1/models', { method: 'GET', token: null })).status).toBe(401)
    const wrong = await call(port, '/v1/models', { method: 'GET', token: 'nope' })
    expect(wrong.status).toBe(401)
    expect(wrong.body.error).toMatchObject({ type: 'invalid_request_error', code: 'unauthorized' })
    expect((await call(port, '/nothing', { method: 'GET', token: null })).status).toBe(401)
    const open = await serve(fakeDeps({ token: () => '' }))
    expect((await call(open, '/v1/models', { method: 'GET', token: '' })).status).toBe(401)
  })

  it('GET /v1/models lists the models', async () => {
    const port = await serve(fakeDeps())
    const r = await call(port, '/v1/models', { method: 'GET' })
    expect(r.status).toBe(200)
    expect(r.body).toEqual({
      object: 'list',
      data: [{ id: 'flux', object: 'model', owned_by: 'vulkara', vulkara: { name: 'FLUX', defaults: MODEL.defaults, sizes: MODEL.sizes } }],
    })
  })

  it('400 for every invalid field and broken JSON', async () => {
    const deps = fakeDeps()
    const port = await serve(deps)
    const bad = [
      { model: 'flux' },
      { model: 'flux', prompt: '   ' },
      { model: 'flux', prompt: 'x'.repeat(4001) },
      { ...ok, n: 5 },
      { ...ok, steps: 0 },
      { ...ok, steps: 81 },
      { ...ok, guidance: 21 },
      { ...ok, size: '512x512' },
      { ...ok, response_format: 'url' },
    ]
    for (const body of bad) {
      const r = await gen(port, body)
      expect(r.status, JSON.stringify(body).slice(0, 80)).toBe(400)
      expect(r.body.error.type).toBe('invalid_request_error')
    }
    expect((await call(port, '/v1/images/generations', { raw: '{oops' })).status).toBe(400)
    expect(deps.add).not.toHaveBeenCalled()
  })

  it('404 for an unknown model and any other path, 413 above 64 KB', async () => {
    const port = await serve(fakeDeps())
    const unknown = await gen(port, { model: 'nope', prompt: 'a cat' })
    expect(unknown.status).toBe(404)
    expect(unknown.body.error.code).toBe('model_not_found')
    expect((await call(port, '/v1/other', { method: 'GET' })).status).toBe(404)
    expect((await call(port, '/v1/models', { method: 'POST', body: {} })).status).toBe(404)
    const big = await call(port, '/v1/images/generations', { raw: JSON.stringify({ ...ok, pad: 'x'.repeat(70 * 1024) }) })
    expect(big.status).toBe(413)
  })

  it('503 with the busy reason, 400 on ApiRefusal', async () => {
    const busy = await serve(fakeDeps({ busy: () => 'An update is being installed' }))
    const r = await gen(busy, ok)
    expect(r.status).toBe(503)
    expect(r.body.error).toMatchObject({ message: 'An update is being installed', type: 'server_error', code: 'busy' })
    const refused = await serve(fakeDeps({ add: async () => { throw new ApiRefusal('prohibited prompt') } }))
    const q = await gen(refused, ok)
    expect(q.status).toBe(400)
    expect(q.body.error.message).toBe('prohibited prompt')
    expect(q.body.error.code).toBe('prompt_refused')
  })

  it('an ApiRefusal of VulKara itself (no content filter, incomplete model) gives 500 refused', async () => {
    const port = await serve(fakeDeps({ add: async () => { throw new ApiRefusal('The content filter is not installed', 500, 'refused') } }))
    const r = await gen(port, ok)
    expect(r.status).toBe(500)
    expect(r.body.error).toMatchObject({ message: 'The content filter is not installed', type: 'server_error', code: 'refused' })
  })

  it('500 image_unreadable for empty or non-PNG bytes', async () => {
    for (const bytes of [Buffer.alloc(0), Buffer.from('not a png')]) {
      const r = await gen(await serve(fakeDeps({ png: async () => bytes })), ok)
      expect(r.status).toBe(500)
      expect(r.body.error).toMatchObject({ code: 'image_unreadable', message: 'A picture could not be read as PNG' })
    }
  })

  it('hides local paths in the messages to the client', async () => {
    const path = '/Users/name/x/y.safetensors'
    for (const error of [`cannot load ${path}`, `X needs about 30 GB RAM for ${path}`]) {
      const r = await gen(await serve(fakeDeps({ settle: async () => [{ state: 'failed', error }] })), ok)
      expect(r.body.error.message).not.toContain('name/x')
      expect(r.body.error.message).toContain('y.safetensors')
    }
    const refused = await gen(await serve(fakeDeps({ add: async () => { throw new ApiRefusal(`no weights in ${path}`, 500, 'refused') } })), ok)
    expect(refused.body.error.message).not.toContain('name/x')
  })

  it('maps failed outcomes: memory 422, filter 400 content_policy_violation, else 500', async () => {
    const outcome = (o: ApiOutcome) => serve(fakeDeps({ settle: async () => [o] }))
    const mem = await gen(await outcome({ state: 'failed', error: 'X needs about 30 GB RAM with 8 bit' }), ok)
    expect(mem.status).toBe(422)
    expect(mem.body.error.code).toBe('insufficient_memory')
    const other = await gen(await outcome({ state: 'failed', error: 'engine crashed' }), ok)
    expect(other.status).toBe(500)
    expect(other.body.error).toMatchObject({ message: 'engine crashed', type: 'server_error' })
    const filtered = await gen(await outcome({ state: 'failed', error: 'did not pass', filtered: true }), ok)
    expect(filtered.status).toBe(400)
    expect(filtered.body.error.code).toBe('content_policy_violation')
  })

  it('200 with the PNG as base64; n=2 with one failure gives one picture', async () => {
    const one = await gen(await serve(fakeDeps()), ok)
    expect(one.status).toBe(200)
    expect(typeof one.body.created).toBe('number')
    expect(one.body.data).toEqual([{ b64_json: pngOf('png:j1.png').toString('base64') }])

    const two = await serve(fakeDeps({
      add: async () => ['a', 'b'],
      settle: async () => [{ state: 'done', files: ['a.png'] }, { state: 'failed', error: 'boom' }],
    }))
    const r = await gen(two, { ...ok, n: 2 })
    expect(r.status).toBe(200)
    expect(r.body.data).toHaveLength(1)
  })

  it('passes the default size and undefined steps/guidance to add', async () => {
    const deps = fakeDeps()
    const port = await serve(deps)
    await gen(port, ok)
    expect(deps.add).toHaveBeenLastCalledWith({ model: 'flux', prompt: 'a cat', n: 1, width: 1024, height: 1024, steps: undefined, guidance: undefined })
    await gen(port, { ...ok, prompt: ' a dog ', size: '768x1344', steps: 20, guidance: 0, n: 3 })
    expect(deps.add).toHaveBeenLastCalledWith({ model: 'flux', prompt: 'a dog', n: 3, width: 768, height: 1344, steps: 20, guidance: 0 })
  })

  it('cancels exactly the ids when the client drops while settle is open', async () => {
    let settling!: () => void
    const waiting = new Promise<void>((r) => (settling = r))
    const deps = fakeDeps({ add: async () => ['x1', 'x2'], settle: () => { settling(); return new Promise(() => {}) } })
    const port = await serve(deps)
    const req = httpRequest({ port, host: '127.0.0.1', method: 'POST', path: '/v1/images/generations', headers: { authorization: 'Bearer tok' } })
    req.on('error', () => {})
    req.end(JSON.stringify(ok))
    await waiting
    req.destroy()
    await vi.waitFor(() => expect(deps.cancel).toHaveBeenCalledWith(['x1', 'x2']))
    expect(deps.cancel).toHaveBeenCalledTimes(1)
  })

  it('two calls at once each get only their own pictures', async () => {
    const release: (() => void)[] = []
    const deps = fakeDeps({
      add: async (r) => [`${r.prompt}-id`],
      settle: (ids) => new Promise((resolve) => {
        release.push(() => resolve([{ state: 'done', files: [`${ids[0]}.png`] }]))
      }),
    })
    const port = await serve(deps)
    const a = gen(port, { ...ok, prompt: 'a' })
    const b = gen(port, { ...ok, prompt: 'b' })
    await vi.waitFor(() => expect(release).toHaveLength(2))
    release[1]()
    release[0]()
    const [ra, rb] = await Promise.all([a, b])
    expect(Buffer.from(ra.body.data[0].b64_json, 'base64')).toEqual(pngOf('png:a-id.png'))
    expect(Buffer.from(rb.body.data[0].b64_json, 'base64')).toEqual(pngOf('png:b-id.png'))
    expect(deps.cancel).not.toHaveBeenCalled()
  })

  it('stop() during an open call cancels its jobs and resolves', async () => {
    let settling!: () => void
    const waiting = new Promise<void>((r) => (settling = r))
    const deps = fakeDeps({ settle: () => { settling(); return new Promise(() => {}) } })
    const s = createApiServer(deps)
    const port = await s.start(0)
    const pending = gen(port, ok).catch((err: unknown) => err)
    await waiting
    await s.stop()
    expect(deps.cancel).toHaveBeenCalledWith(['j1'])
    expect(deps.cancel).toHaveBeenCalledTimes(1)
    expect(await pending).toBeInstanceOf(Error)
    expect(s.port()).toBe(0)
  })

  it('takes a free port when the one asked for and the next are busy', async () => {
    const p = await serve(fakeDeps())
    const blocker = createServer()
    await new Promise<void>((resolve) => blocker.once('error', () => resolve()).listen(p + 1, '127.0.0.1', () => resolve()))
    try {
      const next = createApiServer(fakeDeps())
      servers.push(next)
      const got = await next.start(p)
      expect(got).toBeGreaterThan(p + 1)
      expect(next.port()).toBe(got)
      expect((await call(got, '/v1/models', { method: 'GET' })).status).toBe(200)
    } finally {
      blocker.close()
    }
  })

  it('cancels once with the ids when the client drops while add is still pending', async () => {
    let addCalled!: () => void
    const adding = new Promise<void>((r) => (addCalled = r))
    let finishAdd!: (ids: string[]) => void
    const deps = fakeDeps({ add: () => { addCalled(); return new Promise((r) => (finishAdd = r)) } })
    const port = await serve(deps)
    const req = httpRequest({ port, host: '127.0.0.1', method: 'POST', path: '/v1/images/generations', headers: { authorization: 'Bearer tok' } })
    req.on('error', () => {})
    req.end(JSON.stringify(ok))
    await adding
    req.destroy()
    await new Promise((r) => setTimeout(r, 50))
    expect(deps.cancel).not.toHaveBeenCalled()
    finishAdd(['y1', 'y2'])
    await vi.waitFor(() => expect(deps.cancel).toHaveBeenCalledWith(['y1', 'y2']))
    expect(deps.cancel).toHaveBeenCalledTimes(1)
    expect(deps.settle).not.toHaveBeenCalled()
  })

  it('no picture: the first failure decides, only cancelled gives 503', async () => {
    const mixed = await serve(fakeDeps({
      add: async () => ['a', 'b'],
      settle: async () => [{ state: 'failed', error: 'X needs about 30 GB RAM' }, { state: 'failed', error: 'no', filtered: true }],
    }))
    expect((await gen(mixed, { ...ok, n: 2 })).status).toBe(422)
    const cancelled = await serve(fakeDeps({ settle: async () => [{ state: 'cancelled' }] }))
    const r = await gen(cancelled, ok)
    expect(r.status).toBe(503)
    expect(r.body.error).toMatchObject({ type: 'server_error', code: 'cancelled', message: 'The generation was cancelled in VulKara' })
  })

  it('413 for a chunked body above 64 KB (no Content-Length)', async () => {
    const port = await serve(fakeDeps())
    const r = await new Promise<{ status: number; body: any }>((resolve, reject) => {
      const req = httpRequest({ port, host: '127.0.0.1', method: 'POST', path: '/v1/images/generations', headers: { authorization: 'Bearer tok', 'transfer-encoding': 'chunked' } }, (res) => {
        let text = ''
        res.on('data', (c) => (text += c))
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body: JSON.parse(text) }))
      })
      req.on('error', reject)
      req.write(Buffer.alloc(80 * 1024, 120))
      setTimeout(() => req.end(Buffer.alloc(1024, 120)), 50)
    })
    expect(r.status).toBe(413)
    expect(r.body.error.code).toBe('too_large')
  })

  it('a third call while two wait gets 503 busy, and the slot is free again after they end', async () => {
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => (release = resolve))
    const port = await serve(fakeDeps({ settle: async (ids) => { await gate; return ids.map((id): ApiOutcome => ({ state: 'done', files: [id] })) } }))
    const first = gen(port, ok)
    const second = gen(port, ok)
    await vi.waitFor(async () => {
      const third = await gen(port, ok)
      expect(third.status).toBe(503)
      expect(third.body.error.code).toBe('busy')
    })
    release()
    expect([(await first).status, (await second).status]).toEqual([200, 200])
    expect((await gen(port, ok)).status).toBe(200)
  })

  it('an unexpected error gives a generic 500 and logs the real message', async () => {
    const log = vi.fn()
    const port = await serve(fakeDeps({ log, png: async () => { throw new Error('disk secret /Users/x') } }))
    const r = await gen(port, ok)
    expect(r.status).toBe(500)
    expect(r.body.error).toEqual({ message: 'Internal error', type: 'server_error', code: 'internal_error' })
    expect(log).toHaveBeenCalledWith('[api] disk secret /Users/x')
  })

  it('a job longer than requestTimeout is not cut off; a slow request body is', async () => {
    const opts = { requestTimeout: 300, connectionsCheckingInterval: 50 }
    const deps = fakeDeps({ settle: async (ids) => { await new Promise((r) => setTimeout(r, 800)); return ids.map((id): ApiOutcome => ({ state: 'done', files: [`${id}.png`] })) } })
    const s = createApiServer(deps, opts)
    servers.push(s)
    const port = await s.start(0)
    const r = await gen(port, ok)
    expect(r.status).toBe(200)
    expect(r.body.data).toHaveLength(1)

    // the guard still works: a body that never finishes is answered 408 by Node
    const status = await new Promise<number>((resolve, reject) => {
      const req = httpRequest({ port, host: '127.0.0.1', method: 'POST', path: '/v1/images/generations', headers: { authorization: 'Bearer tok', 'content-length': '100' } },
        (res) => resolve(res.statusCode ?? 0))
      req.on('error', reject)
      req.write('{')
    })
    expect(status).toBe(408)
  })
})
