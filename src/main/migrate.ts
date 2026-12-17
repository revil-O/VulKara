// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// One-time steps at start after an update: the installed LoRAs and models checked again with the current detection.

import { spawn } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve as resolvePath, sep } from 'node:path'
import { log } from './log'
import { processEnv } from './env'

/**
 * The flag of the one-time check of the installed LoRAs and models (LoRA detection of October 2026); -2: once more,
 * now that Chroma runs, for the Chroma checkpoints the first check marked as not runnable; -3: once more, now that
 * Z-Image runs, for the labels of Z-Image LoRAs that said no model can use them.
 */
/** starts at which the check gives up on a move to the trash that keeps failing (a read-only drive) or a model file that stays unreadable */
export const RECHECK_TRIES = 3
export const RECHECK_FLAG = 'loras-rechecked-9'  // 4: sub-bases out of model.json "variant"; 5: FLUX.2 [klein] inpaints; 6: advice as negative prompt; 7: whole models filed as LoRAs; 8: Ming-Image files imported as Z-Image; 9: Qwen-Image 2.1 plans get the measured encoding peak (tight)

/**
 * Once: the installed LoRAs and models are checked again with the current detection (engines/diffusers/recheck.py,
 * run with the Diffusers runtime): a LoRA filed under the wrong family or without its sub-base (FLUX.2 [klein]
 * 4B / 9B), a Chroma checkpoint filed as FLUX.1 (it becomes a Chroma model, its base takes FLUX.1's T5 and VAE over),
 * a whole model filed as a LoRA (GhostMix v2: its folder goes to the trash, the model can be imported again), a
 * Ming-Image file imported as Z-Image (it becomes a Ming-Image model; its Z-Image base folder goes to the trash), a
 * Qwen-Image 2.1 plan without the measured encoding peak (it gets it, and the tight flag where that is over the budget).
 * Each changed manifest is kept as .bak. A model file that could not be read is left alone and checked again at the
 * next start (RECHECK_TRIES at most). Without the runtime it
 * waits for a later start, as it does for a models or LoRA folder on a drive that is not connected (exit 3); the flag
 * is written only after a run that ended well. Resolves true when it ran.
 */
export function recheckLibrary(command: { command: string; args: string[]; env?: Record<string, string> } | undefined,
  env: Record<string, string>, dataDir: string, changed: () => void,
  trash: (path: string) => Promise<void>): Promise<boolean> {
  const flag = join(dataDir, RECHECK_FLAG)
  if (existsSync(flag) || !command) return Promise.resolve(false)
  return new Promise((resolve) => {
    let out = ''
    const proc = spawn(command.command, [...command.args, '--apply'], { env: { ...processEnv(), ...command.env, ...env } })
    proc.stdout.on('data', (d: Buffer) => { out += d.toString() })
    proc.stderr.on('data', () => {})
    proc.on('error', (err) => {
      log(`checking the installed LoRAs failed: ${String(err)}`)
      resolve(false)
    })
    proc.on('close', async (code) => {
      if (code !== 0) {
        log(`checking the installed LoRAs failed (exit ${code})`)
        resolve(false)
        return
      }
      const lines = out.split('\n').filter((l) => l.startsWith('{'))
      let failedRead = false  // a model file that could not be read (drive away, cut-off download): not done yet
      let failedMove = false
      for (const line of lines) {
        log(`installed LoRAs / models checked again: ${line}`)
        let item: { type?: string; folder?: string; not_lora?: boolean; trash?: string; retry?: boolean } = {}
        try { item = JSON.parse(line) } catch { /* not a report line */ }
        if (item.retry) failedRead = true
        // a re-sorted model's old base: only a folder inside the model's own folder (checked here too)
        const base = item.type === 'model' && item.trash && item.folder ? resolvePath(item.trash) : undefined
        const gone = item.type === 'lora' && item.not_lora ? item.folder
          : base && item.folder && base.startsWith(resolvePath(item.folder) + sep) ? base : undefined
        if (gone) {
          await trash(gone).catch((err) => {
            failedMove = true
            log(`moving ${gone} to the trash failed: ${String(err)}`)
          })
        }
      }
      // a failed move or an unreadable model is tried again at the next start, RECHECK_TRIES starts per kind at most
      // (the two counts, as JSON, beside the flag)
      const tries = join(dataDir, `${RECHECK_FLAG}.tries`)
      let old = { read: 0, move: 0 }
      try { old = { ...old, ...JSON.parse(readFileSync(tries, 'utf8')) } } catch { /* none yet, or an older count */ }
      const count = { read: failedRead ? old.read + 1 : 0, move: failedMove ? old.move + 1 : 0 }
      if ((failedRead || failedMove) && count.read < RECHECK_TRIES && count.move < RECHECK_TRIES) {
        writeFileSync(tries, JSON.stringify({ read: failedRead ? count.read : old.read, move: failedMove ? count.move : old.move }))
      } else {
        if (failedRead || failedMove) log(`a move to the trash or an unreadable model file failed ${RECHECK_TRIES} times: the start check gives up`)
        writeFileSync(flag, '')
        rmSync(tries, { force: true })
      }
      if (lines.length) changed()
      resolve(true)
    })
  })
}

/**
 * At every start, in the background: previews for imported models and LoRAs that have none, from their source
 * (engines/diffusers/previews.py: Civitai's sample, a picture file of the Hugging Face repo, else the first picture of
 * its model card, checked by the content filter in safe mode). A source found to have no picture is not asked again.
 * Resolves with how many were found; the pages reload the list when there was one. A run that hangs (a network that
 * lets no connection through) is stopped after timeoutMs; what it found until then is kept, the rest is tried again at
 * the next start.
 */
export function fetchMissingPreviews(command: { command: string; args: string[]; env?: Record<string, string> } | undefined,
  env: Record<string, string>, changed: () => void, timeoutMs = 10 * 60_000): Promise<number> {
  if (!command) return Promise.resolve(0)
  return new Promise((resolve) => {
    let out = ''
    let timedOut = false
    const proc = spawn(command.command, command.args, { env: { ...processEnv(), ...command.env, ...env } })
    const timer = setTimeout(() => {
      timedOut = true
      log('fetching missing previews took too long and was stopped')
      proc.kill()
    }, timeoutMs)
    proc.stdout.on('data', (d: Buffer) => { out += d.toString() })
    proc.stderr.on('data', () => {})
    proc.on('error', (err) => {
      clearTimeout(timer)
      log(`fetching missing previews failed: ${String(err)}`)
      resolve(0)
    })
    proc.on('close', (code) => {
      clearTimeout(timer)
      if (code !== 0 && !timedOut) {
        log(`fetching missing previews failed (exit ${code})`)
        resolve(0)
        return
      }
      let found = 0
      for (const line of out.split('\n')) {
        if (!line.startsWith('__preview__ ')) continue
        try {
          const r = JSON.parse(line.slice('__preview__ '.length)) as { preview?: string | null; error?: string; folder?: string }
          if (r.preview) found++
          else if (r.error) log(`no preview for ${r.folder}: ${r.error}`)
        } catch {
          // a line that is not ours
        }
      }
      if (found) changed()
      resolve(found)
    })
  })
}
