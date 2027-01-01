// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// The image API's life: on while Settings -> API for other apps is on, with its own token, restarted when the port
// or the network switch changes (a new token applies at once), closed when the app quits.

import { createApiServer } from './api_server'
import { apiJobs } from './ipc'
import { getSettings, onSettingChanged, setSetting } from './settings'
import { lanIps, newToken } from './remote'
import { log } from './log'

const server = createApiServer({
  ...apiJobs,
  token: () => (getSettings().apiAccess ? getSettings().apiToken : ''),
  lan: () => getSettings().apiLan,
  log,
})

let running = false

async function apply(): Promise<void> {
  const s = getSettings()
  if (s.apiAccess && !s.apiToken) {
    // switched on for the first time: the token is made here, never by a page
    setSetting('apiToken', newToken())
  }
  await server.stop()
  running = false
  if (!s.apiAccess) return
  try {
    await server.start(s.apiPort)
    running = true
  } catch {
    // the server logged why (no free port): api:info shows it as not running
  }
}

/** Whether the API serves, on which port (the one set, or the next free one), where and with which token. */
export async function apiInfo(): Promise<{ running: boolean; port: number; addresses: string[]; token: string }> {
  await applying.catch(() => {})  // a restart in flight must be over, or a fresh setting reads as "not running"
  const s = getSettings()
  return { running, port: server.port() || s.apiPort, addresses: running ? ['127.0.0.1', ...(s.apiLan ? lanIps() : [])] : [], token: s.apiToken }
}

// one apply() after the other: two settings changed close together must not start two servers
let applying = Promise.resolve()
const reapply = (): void => { applying = applying.then(apply, apply) }

/** After the IPC handlers are registered. */
export function startApi(): void {
  onSettingChanged((key) => {
    if (key === 'apiAccess' || key === 'apiLan' || key === 'apiPort') return reapply()
    // the token is read per request: renewing it must not restart the server (that would cancel running calls)
    if (key === 'apiToken' && !getSettings().apiToken && getSettings().apiAccess) setSetting('apiToken', newToken())
  })
  reapply()
}

export function stopApi(): Promise<void> {
  running = false
  return server.stop()
}
