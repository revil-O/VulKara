// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// What the pages can ask of the main process (src/shared/api.ts, exposed by the preload script as window.vk).

import { app, BrowserWindow, clipboard, ClipboardItem, dialog, ipcMain, nativeImage, net, powerSaveBlocker, ShareMenu, shell, type IpcMainInvokeEvent } from 'electron'
import { type ChildProcess, execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { readFile, statfs } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join } from 'node:path'
import { totalmem } from 'node:os'
import { describeMac, macModel } from './mac_model'
import { dataDir, enginesDir, isInside } from './paths'
import { isMedia } from './protocols'
import { REMOTE_CHANNELS, REMOTE_EVENTS } from './remote_channels'
import { adoptFolder, incompleteRefusal, listAssets, removeAsset, setDisplayName, titleOfFolder } from './assets'
import { foreignRefusalOf, reimportRequest } from './foreign_mac'
import { anyEngineInstalled, dispatch, readManifest, forgetMlxRefusals, guard, stopEngines, stopJob, unloadEngines } from './engines'
import { History } from './history'
import { FileAccess } from './file_access'
import { unlabelledOf } from './unlabelled'
import { ImportError, ImportQueue, processRunner, publicRef } from './imports'
import { PhotoSelector, installedTools, recommendedTools } from './photo_tools'
import { pruneSelections, selectionsDir, subjectMask, nativeHelper } from './subject_mask'
import { listHelpers, usesNonCommercialHelper } from './helpers'
import { SystemMonitor, hardwareInfo, treeFootprintGb } from './system_stats'
import { Benchmarks } from './benchmark'
import { currentSession, log, logFolder, logLines, logOutput, onLog } from './log'
import { hiddenSummary, redact } from './log_redact'
import { listSessions, machineContext, readSession, sessionStart } from './log_sessions'
import { linkParts, reportIssueUrl, type ReportParts } from '@shared/report'
import { environmentLines, jobBlock, reportHeader, redactUserParts, reportInput, saveReport, shownParts } from './report_context'
import { EDITION } from '@shared/edition'
import { is1080pSize, maxVideoSecondsFor, videoLimitProblem } from '@shared/video_limits'
import { cachedLicence, fetchLicence, setOrigin } from './licence_info'
import { cachedInfo, fetchInfo } from './lora_info'
import { loraDetails, setCategory, setTriggerWords } from './loras'
import { previewPicture, searchLoras, type FetchLike } from './lora_search'
import { captionImage, detect, detectPose, findFaces } from './pose'
import { HeicRenders, checkPhotos, exportCopy } from './scans'
import { DevelopHelper, exportPhotos, grantPhotos, onlyDropped, photoPath, rememberDropped } from './develop'
import { loadPresets, loadSettings, removePreset, savePreset, saveSettings } from './develop_store'
import { DEFAULT_SETTINGS, DEVELOP_EXT, DEVELOP_PHOTO, cleanSettings, detailSide } from '../shared/develop'
import { Trainer, folderImages } from './training'
import { JobQueue } from './queue'
import { runTool } from './tool_process'
import { dirSize, engineCommand, installRuntime, listRuntimes, removeRuntime, runtimeDir, runtimePython, staleRuntimes, updateTargets, type RuntimeId } from './runtimes'
import { AUTO_INTERVAL, UpdateChecker, installedPackageVersion, versionInFile } from './runtime_updates'
import { ABOUT_MAX_BYTES, ModelRadar, type AboutFetch, readCapped, type RadarRun } from './model_radar'
import { ModelUpdates, tokenOnRetry } from './model_updates'
import curatedModels from '@shared/data/curated_models.json'
import { APP_CHECK_INTERVAL, AppUpdater, appCheckDue } from './app_update'
import { checkToken, getToken, hasToken, setToken, type TokenService } from './secrets'
import { closeViewers, isRadarInfo, isViewer, openRadarInfo, openViewer, radarAction, radarInfoPayload, radarReportFor, radarShows, radarSize, sendToRadarInfo, viewerPayload } from './viewer'
import { isMonitor, monitorContents } from './monitor_window'
import { confirmSplash, isSplash, splashState } from './splash'
import { engineLine, mainLanguage, t } from './i18n'
import { englishText } from '@shared/i18n'
import { MAX_REFERENCES } from '@shared/engine_job'
import { engineEnv, forRemote, getSettings, helpersDir, historyDir, imagesDir, isValidSetting, modelsDir, scanExportDir, settableByPage, lorasDir, onSettingChanged, setSetting } from './settings'
import type { LoraSearchRequest } from '@shared/lora_bases'
import type { AppUpdateState, FoundPhotos, ImportJob, ImportRequest, LogReport, QueueSnapshot, RadarModel, ReportRequest, TrainingRequest, UpdateWork, ViewerAction, ViewerItem } from '@shared/api'
import { FOLDER_KEYS, type FolderKey, type Settings } from '@shared/settings'
import type { Asset, Job } from '@shared/types'
import { apiSizes, isTextToImage, modelDefaults, takesUpsampler, upsamplerHelper } from '@shared/model_defaults'
import { ApiRefusal, type ApiDeps } from './api_server'
import { apiJob, JobWaiters, toPng } from './api_jobs'
import { attachZoomKeys, setZoomHover } from './zoom_keys'

let win: BrowserWindow | undefined

/** where the pose editor's skeletons go (files:writePose): pictures that show no person */
const posesDir = (): string => join(dataDir(), 'inputs', 'poses')

// what the monitor window hears besides the language
const MONITOR_EVENTS = new Set(['system:stats', 'queue:change'])

function send(channel: string, ...args: unknown[]): void {
  if (win && !win.isDestroyed()) win.webContents.send(channel, ...args)
  if (MONITOR_EVENTS.has(channel)) monitorContents()?.send(channel, ...args)
  if (REMOTE_EVENTS.has(channel)) for (const fn of remoteListeners) fn(channel, args)
}

/** An event that main's own code sends to every window by itself: the browsers of the remote web UI hear it too. */
export function sendToRemote(channel: string, ...args: unknown[]): void {
  if (REMOTE_EVENTS.has(channel)) for (const fn of remoteListeners) fn(channel, args)
}

// the remote web UI (remote.ts): the handlers it may call by channel, and who hears what the pages hear
const remoteHandlers = new Map<string, (...args: unknown[]) => unknown>()
const remoteListeners = new Set<(channel: string, args: unknown[]) => void>()

/** The bridge as the remote web UI sees it: only the channels of remote.ts's list, the same events as the pages. */
export const remoteBridge = {
  call(channel: string, args: unknown[]): Promise<unknown> {
    const fn = remoteHandlers.get(channel)
    if (!fn) return Promise.reject(new Error('not allowed'))
    return Promise.resolve().then(() => fn(...args))
  },
  subscribe(fn: (channel: string, args: unknown[]) => void): () => void {
    remoteListeners.add(fn)
    return () => remoteListeners.delete(fn)
  },
}

// snapshots at most every 100 ms: an engine reports progress far more often than a page needs it
let snapshotTimer: NodeJS.Timeout | undefined
const snapshot = (): QueueSnapshot => ({ jobs: queue.snapshot(), engineReady: anyEngineInstalled() })

// the packages whose installed versions the problem report names (read from the venv, no Python started)
const REPORT_RUNTIMES: [RuntimeId, string, string[]][] = [
  ['diffusers', 'Diffusers', ['diffusers', 'torch', 'transformers']], ['mlx', 'MLX', ['mflux', 'mlx']], ['comfyui', 'ComfyUI', ['comfyui', 'torch']],
]

/** The problem report of a page's request, everything redacted with the same context as the log. */
async function problemReport(input: ReportRequest): Promise<LogReport> {
  const folder = logFolder()
  if (!folder) throw new Error(t('main.logs.noLogFile'))
  const ctx = machineContext()
  const { text, counts } = redact(await readSession(folder, input.session), ctx)
  // the summary and the header name what the description, the steps and the job lost too
  const user = redactUserParts(input, counts, ctx)
  const modelsFreeBytes = await statfs(modelsDir()).then((f) => f.bavail * f.bsize, () => undefined)
  const runtimes = REPORT_RUNTIMES.filter(([id]) => id !== 'comfyui' || EDITION.comfyui).map(([id, name, packages]) => ({
    name,
    packages: runtimePython(id) ? packages.map((p): [string, string | undefined] => [p, p === 'comfyui'
      ? versionInFile(join(runtimeDir(id), 'ComfyUI', 'comfyui_version.py'))
      : installedPackageVersion(join(runtimeDir(id), 'venv'), p)]) : undefined,
  }))
  const s = getSettings()
  const stats = monitor.current
  const environment = environmentLines({
    version: app.getVersion(), macos: process.getSystemVersion(), mac: describeMac(macModel()),
    totalGb: stats.totalGb, usedGb: stats.usedGb, swapGb: stats.swapGb, modelsFreeBytes, runtimes,
    settings: { language: mainLanguage().lang, ssdStreaming: s.ssdStreaming, comfyStreaming: s.comfyStreaming, stepCache: s.stepCache, allowExplicit: s.allowExplicit },
  })
  // the job's error may be a text of the app's language (queue.ts): the issue is English
  const jobs = queue.snapshot().map((q) => (q.job.id === input.jobId && q.error ? { ...q, error: englishText(q.error) } : q))
  const job = input.jobId ? jobBlock(jobs, input.jobId, (id) => {
    const a = listAssets().find((m) => m.type === 'model' && m.id === id)
    return a && { name: a.title, meta: a.meta }
  }, ctx, counts) : undefined
  const header = reportHeader(sessionStart(input.session) ?? 0, text.split('\n').filter(Boolean).length, hiddenSummary(counts))
  const parts: ReportParts = { header, ...user, environment, job, log: text }
  return { header, parts, counts }
}

const queue: JobQueue<RuntimeId> = new JobQueue<RuntimeId>({
  dispatch: (job, listener) => dispatch('generate', job, listener),
  stop: stopJob,
  check: (path, model, label) => guard.check(path, { safeMode: !getSettings().allowExplicit, model, label }),
  // skeletons of the pose editor (written by files:writePose only) show no person
  generated: (path) => isInside(path, posesDir()),
  // a fresh result the filter did not pass leaves the pictures folder too (also when the filter could not run)
  discard: (path) => { if (isInside(path, imagesDir())) rmSync(path, { force: true }) },
  log,
  now: Date.now,
  finished: (job, results, timing) => {
    // a preview of Restore (a part of the photo) is shown on its page only
    if (job.restore?.preview) return
    history.add(job, results, Date.now(), timing)
    if (job.restore && typeof job.exportName === 'string' && job.exportName && results[0]) {
      try {
        exportCopy(results[0], job.exportName.slice(0, 200), scanExportDir(), t('main.scans.restored'))
      } catch (err) {
        log(`[scans] the restored photo could not be copied into the export folder: ${(err as Error).message}`)
      }
    }
    if (results.length && !getSettings().firstPictureMade) setSetting('firstPictureMade', true)
    if (getSettings().notifySound && !queue.snapshot().some((j) => j.state === 'waiting')) doneSound()
  },
  changed: () => {
    jobWaiters.changed()
    watchIdle()
    snapshotTimer ??= setTimeout(() => {
      snapshotTimer = undefined
      benchmarks.observe(queue.snapshot(), Date.now())
      send('queue:change', snapshot())
    }, 100)
  },
})

// benchmarks of single models (Hardware page): measured from the queue's snapshots and the monitor's samples
const benchmarks = new Benchmarks(() => join(dataDir(), 'benchmarks.json'), (runs) => send('benchmark:change', runs),
  `${app.getVersion()} ${__VK_BUILD__}`, () => t('main.status.starting'))

// the engines free their models after a while without a job (Settings → Engine): the memory goes back to the other
// programs; the next job loads its model again
let idleTimer: NodeJS.Timeout | undefined
function watchIdle(restart = false): void {
  const minutes = getSettings().idleUnloadMinutes
  if (restart || busy() || !minutes) {
    clearTimeout(idleTimer)
    idleTimer = undefined
  }
  // restart: armed also while busy, it looks again when it fires
  if (!minutes || (busy() && !restart)) return
  idleTimer ??= setTimeout(() => {
    idleTimer = undefined
    // an import or training is not a queue change that would arm the timer again when it ends: wait another round
    if (busy()) return watchIdle(true)
    log(`[app] ${minutes} min without a job: the engines free their models`)
    unloadEngines()
  }, minutes * 60_000)
}
onSettingChanged((key) => { if (key === 'idleUnloadMinutes') watchIdle(true) })

// one sound when the last waiting job is done, not one for every picture of a series
function doneSound(): void {
  execFile('/usr/bin/afplay', ['/System/Library/Sounds/Glass.aiff'], () => {})
}

const TOKEN_HOSTS = ['civitai.com', 'huggingface.co']

/** The text of a page on Civitai or Hugging Face, undefined when it does not exist. lora: the page of a LoRA (else a
 * model's licence page), for errors. */
async function fetchPage(url: string, headers: Record<string, string>, lora: boolean): Promise<string | undefined> {
  // an access token goes to the sites it belongs to and nowhere else, not along a redirect either
  const withToken = TOKEN_HOSTS.includes(new URL(url).hostname)
  let res = await net.fetch(url, { headers: withToken ? headers : {}, redirect: withToken ? 'manual' : 'follow' })
  const to = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
  if (to) {
    const next = new URL(to, url)
    if (next.protocol !== 'https:') throw new Error(t(lora ? 'main.fetch.loraMoved' : 'main.fetch.licenceMoved'))
    res = await net.fetch(next.toString(), { headers: next.hostname === new URL(url).hostname ? headers : {} })
  }
  if (res.status === 404) return undefined
  if (res.status === 401 || res.status === 403) throw new Error(t(lora ? 'main.fetch.loraToken' : 'main.fetch.licenceToken'))
  if (!res.ok) throw new Error(t(lora ? 'main.fetch.loraHttp' : 'main.fetch.licenceHttp', { status: res.status }))
  return res.text()
}

const history = new History(historyDir, () => send('history:change'), () => [join(historyDir(), 'pictures'), imagesDir()], log)

// which pictures the pages may see (vk-file://) or hand to a job: the app's folders, the history's files and what
// the user chose or dropped (file_access.ts)
export const fileAccess = new FileAccess(
  () => [imagesDir(), modelsDir(), lorasDir(), helpersDir(), dataDir()],
  () => join(dataDir(), 'granted-files.json'),
  (path) => history.hasFile(path),
)

// CPU, memory and the streaming caches for the status bar and the Hardware page
let measuring = false
const monitor = new SystemMonitor({
  modelsDir, streamCacheDir: () => getSettings().streamCacheDir,
  send: (stats) => {
    send('system:stats', stats)
    // the footprint with what the GPU holds (appGb, the resident size, leaves an MLX engine's weights out); `top` costs
    // about half a second of CPU: only while a benchmark runs or the monitor window watches a running job
    const watched = !!monitorContents() && queue.snapshot().some((j) => j.state === 'running')
    if (!benchmarks.running) benchmarks.sample(stats)
    if ((benchmarks.running || watched) && !measuring) {
      measuring = true  // a busy Mac can take longer than the 2 s for `top`: one at a time
      void treeFootprintGb(process.pid).then((gb) => {
        if (benchmarks.running) benchmarks.sample(stats, gb || undefined)
        if (watched && gb) monitorContents()?.send('monitor:footprint', gb)
      }).finally(() => { measuring = false })
    }
  },
})
onSettingChanged((key) => { if (key === 'modelsDir' || key === 'streamCacheDir') monitor.refreshStorage() })

// selecting objects with a photo tool: one process, kept while the page is used
const selector = new PhotoSelector(() => engineCommand('diffusers', ['photo_select']), engineEnv, (chunk) => logOutput('photo select', chunk))

// what a browser (remote web UI) imports and sees of the imports: downloads only, no file or folder of the Mac
const WEB_SOURCES = ['hf', 'civitai']
const isWeb = (job: ImportJob): boolean => WEB_SOURCES.includes(job.request.source)
const webJobs = (jobs: ImportJob[]): ImportJob[] => jobs.filter(isWeb)

const imports = new ImportQueue(
  processRunner(
    (args) => engineCommand('diffusers', args),
    () => {
      // the tokens go to the importer only, in its environment
      const env: Record<string, string> = { ...engineEnv() }
      const hf = getToken('huggingface')
      const civitai = getToken('civitai')
      if (hf) env.HF_TOKEN = hf
      if (civitai) env.CIVITAI_TOKEN = civitai
      return env
    },
    (chunk) => logOutput('import', chunk),
  ),
  () => {
    const jobs = imports.list()
    if (win && !win.isDestroyed()) win.webContents.send('imports:change', jobs)
    sendToRemote('imports:change', webJobs(jobs))
  },
  (result) => {
    try {
      if (typeof result.model_path === 'string') adoptFolder(result.model_path)
    } catch (err) {
      log(`[import] the model could not be linked into the models folder: ${(err as Error).message}`)
    }
    send('assets:change')
    if (getSettings().modelUpdateChecks && typeof result.model_path === 'string') void checkModelUpdates(result.model_path)
    // the preview picture from the source passes the content filter like a result (safe mode included)
    const preview = typeof result.model_path === 'string' ? join(result.model_path, 'preview.jpg') : ''
    if (preview && existsSync(preview)) {
      void guard.check(preview, { safeMode: !getSettings().allowExplicit, model: '', preview: true }).then((v) => {
        if (v.ok) return
        rmSync(preview, { force: true })
        log(`[import] the preview picture was removed: ${v.reason ?? 'the content filter did not pass it'}`)
        send('assets:change')
      })
    }
  },
)

// the Mac must not go to sleep in the middle of a training
let awake: number | undefined

const trainer = new Trainer({
  command: (arch, jobFile) => engineCommand(arch === 'sdxl' ? 'diffusers' : 'mlx', ['train', jobFile]),
  env: engineEnv,
  workDir: () => join(dataDir(), 'training'),
  lorasDir,
  prepare: unloadEngines,
  changed: (state) => {
    if (state.running && awake === undefined) awake = powerSaveBlocker.start('prevent-app-suspension')
    if (!state.running && awake !== undefined) {
      powerSaveBlocker.stop(awake)
      awake = undefined
    }
    send('training:change', state)
  },
  installed: () => send('assets:change'),
  // the pictures a LoRA learns from pass the content filter like results (they are only read, never removed)
  check: (path) => guard.check(path, { safeMode: !getSettings().allowExplicit, model: '', keep: true }),
  checked: () => guard.stop(),
  log: (chunk) => logOutput('training', chunk),
})

// generating, importing and training all run on the runtimes' Python
const busy = (): boolean => queue.busy || imports.busy || trainer.running

const installing = new Set<RuntimeId>()
const lastStage: Partial<Record<RuntimeId, string>> = {}
const installError: Partial<Record<RuntimeId, string>> = {}

/** Install or update a runtime (Settings → Runtimes, and the repair at the start), with its progress on the pages. */
async function runInstall(id: RuntimeId): Promise<{ version: string }> {
  if (installing.has(id)) throw new Error(t('main.runtimes.installingAlready'))
  installing.add(id)
  delete installError[id]
  delete lastStage[id]
  try {
    if (busy()) throw new Error(t('main.runtimes.busyInstall'))
    stopEngines()
    selector.stop()
    forgetMlxRefusals()
    const res = await installRuntime(id, (stage, percent) => {
      if (stage !== lastStage[id]) log(`[runtime ${id}] ${stage}`)
      lastStage[id] = stage
      send('runtimes:progress', id, stage, percent)
    })
    send('queue:change', snapshot())
    return res
  } catch (err) {
    installError[id] = (err as Error).message
    throw err
  } finally {
    installing.delete(id)
    send('runtimes:progress', id, '', 100)  // over: the pages read the list again
    send('runtimes:updatesChanged', runtimeUpdates().status())
  }
}

/** At the start: every installed runtime that is not the tested set of this app version (installed by an earlier one,
 *  or broken by an untested package release) is brought to it, before a job can use it. Usually seconds (cache). */
export async function repairRuntimes(): Promise<void> {
  for (const id of staleRuntimes()) {
    log(`[runtime ${id}] not the tested package set of this version: brought to it`)
    try {
      await runInstall(id)
    } catch (err) {
      log(`[runtime ${id}] repair failed: ${(err as Error).message}`)  // shown in Settings → Runtimes; Update tries again
    }
  }
}
// a model being written as one file (assets:exportSingle): it holds the memory, so no job starts meanwhile
let exporting: ChildProcess | undefined
// the photos being cut out of a scan (scans:cut): waited for by an update, stopped by its Stop
let cutting: ChildProcess | undefined
// the photos being developed to files (develop:export): waited for by an update, stopped by its Stop
let developing: { stopped: boolean } | undefined
// the native develop helper, started with the first photo and kept for the next
let developHelper: DevelopHelper | undefined
const developer = (): DevelopHelper =>
  (developHelper ??= new DevelopHelper(nativeHelper('develop', app.isPackaged, process.resourcesPath, app.getAppPath()), log, join(dataDir(), 'develop', 'previews')))
// resolves when no develop export runs (the helper is busy with it, a second render would hit its time limit)
const developIdle = async (gaveUp: () => boolean = () => false): Promise<void> => {
  while (developing && !gaveUp()) await new Promise((r) => setTimeout(r, 500))
}
// phone photos (HEIC) of the Scans page as JPEG for the engine, rendered by the develop helper with neutral settings; deleted at quit
let heicRenders: HeicRenders | undefined
const heics = (): HeicRenders =>
  (heicRenders ??= new HeicRenders(join(app.getPath('temp'), `vulkara-heic-${process.pid}`), (path, out) => developer().render(path, DEFAULT_SETTINGS, out, 'jpeg'), developIdle))
// a picture being described (caption:image), stopped by caption:stop
let captioning: { proc?: ChildProcess; stopped: boolean } | undefined

/** What runs: an app update waits for it, or stops it first (updateStop). */
function updateWork(): UpdateWork[] {
  const open = (state: string): boolean => state === 'waiting' || state === 'running'
  const counts: [UpdateWork['kind'], number][] = [
    ['jobs', queue.snapshot().filter((j) => open(j.state)).length],
    ['imports', imports.list().filter((j) => open(j.state)).length],
    ['training', trainer.running ? 1 : 0],
    ['runtime', installing.size],
    ['caption', captioning ? 1 : 0],
    ['export', exporting ? 1 : 0],
    ['scans', cutting ? 1 : 0],
    ['develop', developing ? 1 : 0],
  ]
  return counts.filter(([, count]) => count > 0).map(([kind, count]) => ({ kind, count }))
}

/** Stops what runs for an update, all but a runtime install: stopped halfway it would leave half a Python behind. */
function updateStop(): void {
  for (const j of queue.snapshot()) if (j.state === 'waiting' || j.state === 'running') queue.cancel(j.job.id)
  imports.cancelAll()
  if (trainer.running) trainer.stop()
  if (captioning) {
    captioning.stopped = true
    captioning.proc?.kill()
  }
  exporting?.kill()
  cutting?.kill()
  if (developing) {
    developing.stopped = true
    developHelper?.stop()
  }
}

// the update waits for the running work (updateWork): checked every 2 s
let updateWaiting: ReturnType<typeof setInterval> | undefined
/** No new work while an update waits for the running one: it would wait for that too, and Stop would miss it. */
const holdForUpdate = (): void => {
  if (updateWaiting) throw new Error(t('main.appUpdate.waiting'))
}
const updateState = (): AppUpdateState => ({ ...appUpdate().status(), ...(updateWaiting ? { waiting: true, work: updateWork() } : {}) })

// newer versions of the runtimes' key packages: public PyPI and GitHub lists, no token is sent
let updateChecker: UpdateChecker | undefined
const runtimeUpdates = (): UpdateChecker => (updateChecker ??= new UpdateChecker({
  fetcher: (url, init) => net.fetch(url, { ...init, headers: { ...(init?.headers as Record<string, string>), 'User-Agent': 'VulKara' } }),
  targets: updateTargets,
  file: join(dataDir(), 'runtime-updates.json'),
  log,
}))

// newer versions of installed models at Hugging Face / Civitai (model_updates.ts)
let modelUpdatesChecker: ModelUpdates | undefined
const modelUpdates = (): ModelUpdates => (modelUpdatesChecker ??= new ModelUpdates({
  fetcher: tokenOnRetry((url, init) => net.fetch(url, { ...init, signal: AbortSignal.timeout(20_000) }), () => getToken('huggingface')),
  file: join(dataDir(), 'model-updates.json'),
  log,
}))

/** Checks the installed models (never LoRAs: they have their own version check) and tells the pages; with `only`
 *  just the model in that folder (one just imported), the others keep their last result. */
// checks run one after the other: a full check asked for while one model is checked waits for it, never joins it
let modelUpdatesQueue: Promise<unknown> = Promise.resolve()
let fullCheck: Promise<unknown> | undefined
function checkModelUpdates(only?: string): Promise<unknown> {
  if (!only && fullCheck) return fullCheck
  const run = async (): Promise<void> => {
    const real = (p: string): string => { try { return realpathSync(p) } catch { return p } }
    const assets = listAssets().filter((a) => a.type === 'model' && (!only || real(a.folder) === real(only))).flatMap((a) => {
      const manifest = readJsonFile(join(a.folder, 'model.json'))
      return manifest ? [{ folder: a.folder, manifest }] : []
    })
    if (only && !assets.length) return // a LoRA: it has its own version check
    send('modelUpdates:changed', await modelUpdates().check(assets, { only: !!only }))
  }
  const p = modelUpdatesQueue.then(run, run)
  modelUpdatesQueue = p.catch(() => undefined)
  if (!only) {
    fullCheck = p
    void p.finally(() => { if (fullCheck === p) fullCheck = undefined }).catch(() => undefined)
  }
  return p
}

function readJsonFile(path: string): Record<string, unknown> | undefined {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>
  } catch {
    return undefined
  }
}

const RADAR_TIMEOUT = 5 * 60_000

/** The Python radar (engines/diffusers/radar.py): one `__radar__` line; undefined when it fails or takes too long. */
function runRadar(since: number, enums: string[], safe: boolean): Promise<RadarRun | undefined> {
  // the curated list is bundled into the JS: the script reads it from a file
  const curated = join(dataDir(), 'curated_models.json')
  const enumsFile = join(dataDir(), 'radar-enums.json')
  writeFileSync(curated, JSON.stringify(curatedModels))
  writeFileSync(enumsFile, JSON.stringify(enums))
  const cmd = engineCommand('diffusers', ['radar', String(since), curated, ...(safe ? ['--safe'] : []), '--enums', enumsFile])
  if (!cmd) return Promise.resolve(undefined)
  let result: RadarRun | undefined
  let proc: ChildProcess | undefined
  const timer = setTimeout(() => { log('[radar] took too long and was stopped'); proc?.kill() }, RADAR_TIMEOUT)
  return runTool(cmd, engineEnv(), (tag, payload) => { if (tag === '__radar__') result = payload as unknown as RadarRun }, (p) => { proc = p })
    .then((end) => {
      if (end.code !== 0) log(`[radar] no result (exit ${end.code})`)
      return end.code === 0 ? result : undefined
    }, (err) => { log(`[radar] failed: ${String(err)}`); return undefined })
    .finally(() => clearTimeout(timer))
}

let modelRadarCache: ModelRadar | undefined
const modelRadar = (): ModelRadar => (modelRadarCache ??= new ModelRadar({ run: runRadar, file: join(dataDir(), 'model-radar.json'), log }))
// one run at a time: the schedule's tick and the "Turn on" click share it
let radarRunning: Promise<unknown> | undefined
const radarCheck = (force: boolean): Promise<unknown> => (radarRunning ??= (async () => {
  const result = await modelRadar().check(force, !getSettings().allowExplicit)
  send('radar:changed', result)
  sendToRadarInfo('radar:changed', result)
  return result
})().finally(() => { radarRunning = undefined }))

// the app's own update: the newest release on GitHub (app_update.ts)
let appUpdater: AppUpdater | undefined
const appUpdate = (): AppUpdater => (appUpdater ??= new AppUpdater({
  fetcher: (url, init) => net.fetch(url, { ...init, headers: { ...(init?.headers as Record<string, string>), 'User-Agent': 'VulKara' } }),
  current: app.getVersion(),
  exe: app.getPath('exe'),
  packaged: app.isPackaged,
  pid: process.pid,
  args: process.argv.slice(1),
  changed: () => send('app:updateChanged', updateState()),
  log,
}))

/** An update downloads, is checked or restarts the app: no second one from the menus. */
export const appUpdateBusy = (): boolean => ['downloading', 'checking', 'restarting'].includes(appUpdater?.status().stage ?? 'idle')

/** A few seconds after the start and then every 15 minutes, while nothing is generated: the app's own release list
 *  (every 15 minutes), the runtimes' packages (once a day, and not while one is installed). */
function scheduleUpdateChecks(): void {
  const tick = (): void => {
    // the model checks have their own switches, independent of the runtimes' one
    const { modelUpdateChecks, modelRadar: radarOn } = getSettings()
    if (modelUpdateChecks && modelUpdates().olderThan(AUTO_INTERVAL) && !busy() && !installing.size) void checkModelUpdates()
    if (radarOn && modelRadar().olderThan(7 * 86_400_000) && !busy()) void radarCheck(false)
    if (!getSettings().updateChecks) return
    const own = appUpdate().status()
    if (appCheckDue(own.checkedAt, !!own.checkError, Date.now(), busy())) void appUpdate().check()
    const checker = runtimeUpdates()
    if (!checker.olderThan(AUTO_INTERVAL) || busy() || installing.size) return
    checker.check(true).then((u) => send('runtimes:updatesChanged', u), () => undefined)
  }
  setTimeout(tick, 8000).unref()
  setInterval(tick, APP_CHECK_INTERVAL).unref()
}

// what a viewer window may ask for; everything else is for the main window only
// every window asks for the app's language (i18n:lang) before it shows its page
const VIEWER_CHANNELS = new Set(['viewer:payload', 'viewer:act', 'files:saveAs', 'files:reveal', 'files:share', 'files:copyImage', 'zoom:hover', 'i18n:lang'])
// a radar info window only reads its model and its description and hands a check or import back
const RADAR_CHANNELS = new Set(['radar:infoPayload', 'radar:about', 'radar:size', 'radar:act', 'radar:report', 'i18n:lang'])
const SPLASH_CHANNELS = new Set(['splash:state', 'splash:confirm', 'app:info', 'i18n:lang'])
// the monitor window only reads: the stats, the Mac, the queue
const MONITOR_CHANNELS = new Set(['system:stats', 'system:hardware', 'queue:snapshot', 'i18n:lang'])

type Handler = (...args: never[]) => unknown
/** A handler that wants to know which window asked. */
type SenderHandler = (event: IpcMainInvokeEvent, ...args: never[]) => unknown

function handleFrom(channel: string, fn: SenderHandler): void {
  ipcMain.handle(channel, (event: IpcMainInvokeEvent, ...args: unknown[]) => {
    // only the app's own pages, not a frame something loaded into them
    const fromMain = !!win && event.sender === win.webContents
    const fromViewer = VIEWER_CHANNELS.has(channel) && isViewer(event.sender)
    const fromRadar = RADAR_CHANNELS.has(channel) && isRadarInfo(event.sender)
    const fromSplash = SPLASH_CHANNELS.has(channel) && isSplash(event.sender)
    const fromMonitor = MONITOR_CHANNELS.has(channel) && isMonitor(event.sender)
    if (!(fromMain || fromViewer || fromRadar || fromSplash || fromMonitor) || event.senderFrame !== event.sender.mainFrame) throw new Error('not allowed')
    return (fn as (e: IpcMainInvokeEvent, ...a: unknown[]) => unknown)(event, ...args)
  })
}

function handle(channel: string, fn: Handler): void {
  handleFrom(channel, (_event, ...args) => (fn as (...a: unknown[]) => unknown)(...args))
  if (REMOTE_CHANNELS.has(channel)) remoteHandlers.set(channel, fn as (...a: unknown[]) => unknown)
}

/** Why no job can be queued now (an update waits, training, an install, an export, a caption runs), else undefined. */
function busyProblem(): string | undefined {
  if (updateWaiting) return t('main.appUpdate.waiting')
  if (trainer.running) return t('main.queue.training')
  if (installing.size) return t('main.queue.installing')
  if (exporting) return t('main.queue.exporting')
  // the picture model would load beside Qwen3-VL (5.3 GB): a 16 GB Mac swaps
  if (captioning) return t('main.queue.captioning')
  return undefined
}

/** A job of a page, the remote web UI, a benchmark or the image API: every check before it is queued. */
function addJob(job: Omit<Job, 'id'>, count?: number): string[] {
  const busyNow = busyProblem()
  if (busyNow) throw new Error(busyNow)
  if (!job || typeof job !== 'object' || typeof job.modelDir !== 'string' || (job.prompt !== undefined && typeof job.prompt !== 'string'))
    throw new Error(t('main.queue.incomplete'))
  // the form keeps these limits, but the remote web UI and the history send jobs around it
  const manifest = readManifest(job.modelDir)
  const problem = videoLimitProblem(job, manifest?.arch, Math.round(totalmem() / 1024 ** 3), manifest?.kind === 'video')
  if (problem === 'tooLong') throw new Error(t('main.queue.videoTooLong', { max: maxVideoSecondsFor(manifest?.arch, is1080pSize(job.width, job.height)) }))
  if (problem === '1080p') throw new Error(t('main.queue.video1080p'))
  if (EDITION.commercialModelsOnly && usesNonCommercialHelper(job)) throw new Error(t('main.queue.notCommercial'))
  // Auto takes ObjectClear when it is there (MEASUREMENTS 7cb); whatever the sender said, this build decides
  if (job.removeObject) job = { ...job, removeObject: { method: job.removeObject.method, objectclear: !EDITION.commercialModelsOnly } }
  // without the content filter no result could be shown: the job does not start
  if (!engineCommand('diffusers', ['content_check']))
    throw new Error(t('main.queue.needsFilter'))
  // a model copied from another Mac: what its import decided there does not hold here (foreign_mac.ts)
  const foreign = foreignRefusalOf(job.modelDir)
  if (foreign) throw new Error(foreign)
  // a folder without weights (an import that stopped): a sentence instead of the engine's traceback
  const empty = manifest && incompleteRefusal(manifest as Record<string, unknown>, job.modelDir)
  if (empty) throw new Error(empty)
  fileAccess.check(job.inputImage)
  // a labelled result used as an input again: its picture without the label (unlabelled.ts)
  const clean = job.inputImage ? unlabelledOf(job.inputImage) : undefined
  if (clean && fileAccess.allows(clean)) job = { ...job, inputImage: clean }
  fileAccess.check(job.maskImage, 'mask')
  if (job.referenceImages !== undefined) {
    const refs: unknown = job.referenceImages
    if (!Array.isArray(refs) || refs.length > MAX_REFERENCES || refs.some((f) => typeof f !== 'string' || !f))
      throw new Error(t('main.queue.incomplete'))
    for (const f of refs) fileAccess.check(f)
    // labelled results used again: their pictures without the label, as the input picture above
    const unlabelled = (f: string): string => {
      const c = unlabelledOf(f)
      return c && fileAccess.allows(c) ? c : f
    }
    job = { ...job, referenceImages: (refs as string[]).map(unlabelled) }
  }
  fileAccess.check(job.controlnet?.image, 'control')
  fileAccess.check(job.photoTool?.mask, 'selection')
  return queue.add(job, count)
}

// the image API's calls wait here for their jobs (api.ts), told on every queue change
const jobWaiters = new JobWaiters(() => queue.snapshot())
const apiAssets = (): Asset[] => listAssets().filter((a) => a.type === 'model' && isTextToImage(a))

/** What the image API (api.ts) asks of the app: the text-to-image models, and jobs through addJob like a page's. */
export const apiJobs: Pick<ApiDeps, 'models' | 'busy' | 'add' | 'settle' | 'cancel' | 'png'> = {
  models: () => apiAssets().map((a) => {
    const d = modelDefaults(a)
    return { id: a.id, name: a.title, defaults: { steps: d.steps, guidance: d.guidance, size: `${d.width}x${d.height}` }, sizes: apiSizes(a) }
  }),
  busy: () => {
    const problem = appUpdater?.status().stage === 'restarting' ? t('main.appUpdate.restarting') : busyProblem()
    return problem && englishText(problem)
  },
  add: async (req) => {
    const asset = apiAssets().find((a) => a.id === req.model)
    if (!asset) throw new ApiRefusal(`The model '${req.model}' does not exist`, 404, 'model_not_found')
    const helper = upsamplerHelper(asset.meta)
    const installed = takesUpsampler(asset.meta) && !!listHelpers(enginesDir(), helpersDir()).find((h) => h.id === helper)?.installed
    const job = apiJob(asset, req, installed)
    try {
      return addJob(job, req.n)
    } catch (err) {
      // the request itself passed apiJob: what addJob refuses is a state of VulKara (no content filter, a model
      // without weights or from another Mac), or it became busy since busy() was asked
      const busy = busyProblem()
      if (busy) throw new ApiRefusal(englishText(busy), 503, 'busy')
      throw new ApiRefusal(englishText((err as Error).message), 500, 'refused')
    }
  },
  settle: (ids) => jobWaiters.wait(ids),
  // only jobs not ended yet: cancel() takes a finished one off the queue page
  cancel: (ids) => { for (const id of jobWaiters.open(ids)) queue.cancel(id) },
  png: async (file) => toPng(await readFile(file), (buf) => nativeImage.createFromBuffer(buf).toPNG()),
}

export function registerIpc(): void {
  void pruneSelections(selectionsDir(dataDir()), (path) => history.hasFile(path))
  const dropped = new Set<string>() // every path really dropped (folders too): develop:expand reads only these
  ipcMain.on('files:dropped', (event, path: unknown) => {
    // synchronous, so the picture can be shown right after; only the main window's own page
    if (win && event.sender === win.webContents && event.senderFrame === event.sender.mainFrame && typeof path === 'string') {
      if (isAbsolute(path)) rememberDropped(dropped, path)
      if (isMedia(path) || DEVELOP_PHOTO.test(path)) fileAccess.grantFile(path)
    }
    event.returnValue = true
  })
  // pictures made before the flag existed count as well
  if (!getSettings().firstPictureMade && history.list({ limit: 1 }).total > 0) setSetting('firstPictureMade', true)
  handle('settings:get', () => getSettings())
  remoteHandlers.set('settings:get', () => forRemote(getSettings()))
  handleFrom('zoom:hover', (event, on: boolean) => setZoomHover(event.sender.id, on === true))
  handle('i18n:lang', () => mainLanguage())
  const applySetting = (key: keyof Settings, value: Settings[keyof Settings]): void => {
    if (!isValidSetting(key, value)) throw new Error(t('main.settings.invalidValue', { key: String(key) }))
    if (key === 'runtimesDir' && (installing.size || busy())) throw new Error(t('main.settings.runtimesFolderBusy'))
    // the history moves along to a new folder that has none yet
    if (key === 'historyDir') history.relocate(String(value) || join(dataDir(), 'history'))
    setSetting(key, value)
  }
  handle('settings:set', (key: keyof Settings, value: Settings[keyof Settings]) => {
    // a folder decides where Python runs from and what is loaded: a page may only return it to the default,
    // a new one is chosen by the user in the dialog of settings:chooseFolder
    if (!settableByPage(key, value)) throw new Error(t('main.settings.chooseFolders'))
    applySetting(key, value)
  })
  handle('settings:chooseFolder', async (key: FolderKey) => {
    if (!win || !(FOLDER_KEYS as readonly string[]).includes(key)) return undefined
    if (key === 'runtimesDir' && (installing.size || busy())) throw new Error(t('main.settings.runtimesFolderBusy'))
    const current = getSettings()[key]
    const res = await dialog.showOpenDialog(win, {
      properties: ['openDirectory', 'createDirectory'], ...(current ? { defaultPath: current } : {}),
    })
    if (res.canceled || !res.filePaths[0]) return undefined
    applySetting(key, res.filePaths[0])
    return res.filePaths[0]
  })
  onSettingChanged((key) => {
    if (key === 'historyDir') history.reload()
  })

  handle('tokens:set', (service: TokenService, token: string) => setToken(service, String(token)))
  handle('tokens:has', (service: TokenService) => hasToken(service))
  handle('tokens:check', (service: TokenService) => checkToken(service, (url, init) =>
    net.fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), 'User-Agent': 'VulKara' } })))

  handle('runtimes:list', () => listRuntimes().map((r) => ({
    ...r, installing: installing.has(r.id) ? lastStage[r.id] ?? t('main.status.starting') : undefined, error: installError[r.id],
  })))
  handle('runtimes:install', (id: RuntimeId) => {
    holdForUpdate()
    return runInstall(id)
  })
  handle('runtimes:remove', (id: RuntimeId) => {
    if (installing.has(id)) throw new Error(t('main.runtimes.beingInstalled'))
    if (busy()) throw new Error(t('main.runtimes.busyRemove'))
    stopEngines()
    selector.stop()
    forgetMlxRefusals()
    removeRuntime(id)
    send('queue:change', snapshot())
    send('runtimes:updatesChanged', runtimeUpdates().status())
  })
  handle('runtimes:updates', () => runtimeUpdates().status())
  // the engines' prompt cache (prompt_cache.py): its size, and emptied on request
  const promptCache = (): string => join(dataDir(), 'prompt_cache')
  handle('app:promptCache', () => dirSize(promptCache()))
  handle('app:clearPromptCache', () => rmSync(promptCache(), { recursive: true, force: true }))
  handle('app:update', () => updateState())
  handle('app:checkUpdate', async () => { await appUpdate().check(); return updateState() })
  const stopWaiting = (): void => {
    clearInterval(updateWaiting)
    updateWaiting = undefined
  }
  const startUpdate = (): void => {
    stopWaiting()
    // a job queued while the update downloaded finishes first; the new version starts after the quit
    const quitWhenIdle = (): void => { if (updateWork().length) setTimeout(quitWhenIdle, 2000); else app.quit() }
    // also when install() does nothing (no release, one already on its way): the card leaves its waiting list
    void appUpdate().install(quitWhenIdle).finally(() => send('app:updateChanged', updateState()))
  }
  // nothing runs: at once; else the running work back, and with 'after' or 'stop' the update waits for it to end
  handle('app:installUpdate', (mode?: unknown) => {
    // without a newer version nothing waits and nothing is stopped
    if (!appUpdate().status().available) return []
    if (mode === 'stop') updateStop()
    const work = updateWork()
    if (!work.length) {
      startUpdate()
      return []
    }
    if (mode !== 'after' && mode !== 'stop') return work
    updateWaiting ??= setInterval(() => {
      if (updateWork().length) send('app:updateChanged', updateState())
      else startUpdate()
    }, 2000)
    send('app:updateChanged', updateState())
    return work
  })
  handle('app:cancelUpdateWait', () => {
    stopWaiting()
    send('app:updateChanged', updateState())
  })
  handle('runtimes:checkUpdates', async (force: boolean) => {
    const checker = runtimeUpdates()
    const pending = checker.check(force === true)
    send('runtimes:updatesChanged', checker.status())  // checking
    const result = await pending
    send('runtimes:updatesChanged', result)
    return result
  })
  handle('radar:status', () => modelRadar().status())
  handle('radar:check', (force: boolean) => radarCheck(force === true))
  // one fetch for what the info window reads: capped, 20 s, no token
  const radarFetch: AboutFetch = async (url) => {
    const res = await net.fetch(url, { headers: { 'User-Agent': 'VulKara' }, signal: AbortSignal.timeout(20_000) })
    if (!res.ok) return { ok: false, status: res.status }
    const md = url.endsWith('.md')
    // a JSON answer over the cap is refused (no description), a README is cut (its first paragraphs are what counts)
    if (!md && Number(res.headers.get('content-length')) > ABOUT_MAX_BYTES) {
      await res.body?.cancel()
      return { ok: true, status: res.status }
    }
    const { text, cut } = await readCapped(res.body)
    return { ok: true, status: res.status, ...(md ? { text } : cut ? {} : { json: JSON.parse(text) }) }
  }
  handleFrom('radar:about', (event, id: unknown) => {
    if (!radarShows(id, radarInfoPayload(event.sender))) throw new Error('Invalid radar id')
    return modelRadar().about(id, radarFetch, !getSettings().allowExplicit)
  })
  handleFrom('radar:size', (event, id: unknown) => radarSize(id, radarInfoPayload(event.sender), modelRadar(), radarFetch))
  handle('radar:setResult', (id: string, r: { stage: 'C' | 'E'; plan?: unknown; reason?: string }) => {
    if (typeof id !== 'string' || !r || (r.stage !== 'C' && r.stage !== 'E')) throw new Error('Invalid radar result')
    const result = modelRadar().setResult(id, { stage: r.stage, plan: r.plan, reason: typeof r.reason === 'string' ? r.reason : undefined })
    send('radar:changed', result)
    sendToRadarInfo('radar:changed', result) // an info window showing this model shows the new result
    return result
  })
  handle('radar:info', (model: RadarModel) => {
    if (!model || typeof model.name !== 'string' || !model.lead || typeof model.lead.id !== 'string') return
    openRadarInfo(model, win)
  })
  handleFrom('radar:infoPayload', (event) => radarInfoPayload(event.sender))
  handleFrom('radar:act', (event, a: unknown) => {
    const action = radarAction(a, radarInfoPayload(event.sender))
    if (!action || !win || win.isDestroyed()) return
    send('radar:action', action)
    if (win.isMinimized()) win.restore()
    win.focus()
  })
  handleFrom('radar:report', (event, a: unknown, open: boolean) => {
    const r = radarReportFor(a, radarInfoPayload(event.sender), modelRadar().status().entries, { mac: describeMac(macModel()), macos: process.getSystemVersion(), version: app.getVersion() })
    if (open === true && r?.url) void shell.openExternal(r.url)
    return r?.text
  })
  handle('modelUpdates:status', () => modelUpdates().status())
  handle('modelUpdates:check', async () => {
    await checkModelUpdates()
    return modelUpdates().status()
  })
  handle('modelUpdates:dismiss', (asset: string, ref: string) => {
    const result = modelUpdates().dismiss(String(asset), String(ref))
    send('modelUpdates:changed', result)
    return result
  })
  scheduleUpdateChecks()

  handle('queue:add', (job: Omit<Job, 'id'>, count?: number) => {
    // the app quits for its update as soon as the queue is empty
    if (appUpdater?.status().stage === 'restarting') throw new Error(t('main.appUpdate.restarting'))
    return addJob(job, count)
  })
  // a browser never writes into the scans' export folder (only a Restore batch from the Scans page does)
  {
    const local = remoteHandlers.get('queue:add')!
    remoteHandlers.set('queue:add', (job, ...rest) => local({ ...(job as Job), exportName: undefined }, ...rest))
  }
  handle('benchmark:start', (job: Omit<Job, 'id'>, count: number, model: string, freshPrompt?: boolean) => {
    const run = { ...job, page: 'benchmark' }
    // the engines keep the encodings of the last prompt: a number unique to this picture makes each one encode its prompt
    const n = Math.max(1, Math.min(100, Math.floor(Number(count) || 1)))
    // a number put into the prompt and the seeds counted up here: both must be what they claim
    if (freshPrompt === true && (typeof run.prompt !== 'string' || !Number.isInteger(run.seed))) throw new Error(t('main.queue.incomplete'))
    const ids = freshPrompt === true
      ? Array.from({ length: n }, (_, i) => addJob({ ...run, prompt: `${run.prompt}, ${Date.now() + i}`, seed: run.seed + i }, 1)[0])
      : addJob(run, count)
    benchmarks.track(ids, run, String(model ?? '').slice(0, 200), Date.now())
    return ids
  })
  handle('benchmark:list', () => benchmarks.list())
  handle('benchmark:clear', () => benchmarks.clear())
  handle('queue:cancel', (id: string) => {
    // stopping a picture of a benchmark stops the whole benchmark (the pictures waiting after it first)
    for (const other of benchmarks.together(String(id))) queue.cancel(other)
    queue.cancel(String(id))
  })
  handle('queue:clearFinished', () => queue.clearFinished())
  handle('queue:snapshot', () => snapshot())

  handle('assets:list', () => listAssets())
  handle('assets:rename', (id: string, title: string) => {
    setDisplayName(String(id), String(title ?? ''))
    send('assets:change')
  })
  // a model in folder layout written as one original-layout checkpoint (engines/diffusers/export_single.py)
  handle('assets:exportSingle', async (modelId: string) => {
    holdForUpdate()
    if (exporting) throw new Error(t('main.assets.exportingAlready'))
    if (installing.size) throw new Error(t('main.assets.exportInstalling'))
    if (busy()) throw new Error(t('main.assets.exportBusy'))
    const model = listAssets().find((a) => a.type === 'model' && a.id === String(modelId))
    if (!model?.meta.exportable) throw new Error(t('main.assets.notExportable'))
    const owner = BrowserWindow.getFocusedWindow() ?? win
    const res = owner
      ? await dialog.showSaveDialog(owner, { defaultPath: `${model.title.replace(/[/\\:]/g, '_')}.safetensors`, filters: [{ name: t('main.dialogs.checkpoint'), extensions: ['safetensors'] }] })
      : { canceled: true, filePath: '' }
    if (res.canceled || !res.filePath) return ''
    if (exporting || installing.size || busy()) throw new Error(t('main.assets.exportStarted'))
    holdForUpdate()  // the update may have started waiting while the save dialog was open
    const out = res.filePath
    const command = engineCommand('diffusers', ['export_single', model.folder, out])
    if (!command) throw new Error(t('main.assets.exportNeedsDiffusers'))
    let error = ''
    const end = await runTool(command, engineEnv(), (tag, payload) => {
      if (tag === '__progress__') send('assets:exportProgress', engineLine(String(payload.stage ?? '')), Number(payload.progress ?? -1))
      else if (tag === '__error__') error = String(payload.error ?? '')
    }, (proc) => { exporting = proc }).finally(() => { exporting = undefined })
    // 143 = ended by SIGTERM: stopped for an update or when the app quits (the engine removes its partial file)
    if (end.code === 143) throw new Error(t('main.assets.exportStopped'))
    if (end.code !== 0) throw new Error(error || end.stderr.trim().split('\n').slice(-3).join('\n') || `exit code ${end.code}`)
    log(`exported ${model.title} as one file: ${out}`)
    return out
  })

  // LoRAs baked into a new model (engines/diffusers/merge.py), run by the import queue like an import
  handle('assets:bake', (modelId: string, loras: { id: string; scale: number }[], name: string) => {
    holdForUpdate()
    if (installing.size) throw new Error(t('main.assets.bakeInstalling'))
    if (queue.busy) throw new Error(t('main.assets.bakeBusy'))
    const all = listAssets()
    const model = all.find((a) => a.type === 'model' && a.id === String(modelId))
    if (!model) throw new Error(t('main.assets.bakeChooseModel'))
    const foreign = foreignRefusalOf(model.folder)
    if (foreign) throw new Error(foreign)
    if (model.meta.incomplete) throw new Error(t('main.assets.weightsMissing', { name: model.title }))
    const chosen = (Array.isArray(loras) ? loras : []).map((l) => ({ asset: all.find((a) => a.type === 'lora' && a.id === String(l?.id)), scale: Number(l?.scale) }))
      .filter((l) => l.asset && Number.isFinite(l.scale) && l.scale !== 0)
    if (!chosen.length) throw new Error(t('main.assets.bakeChooseLora'))
    const title = String(name ?? '').trim() || `${model.title} + ${chosen.map((l) => l.asset!.title).join(' + ')}`
    const dir = join(dataDir(), 'merges')
    mkdirSync(dir, { recursive: true })
    const spec = join(dir, `${randomUUID()}.json`)
    writeFileSync(spec, JSON.stringify({ model: model.folder, name: title, loras: chosen.map((l) => ({ path: l.asset!.folder, scale: l.scale })) }))
    unloadEngines()  // the merge holds the whole model in memory
    return imports.add({ source: 'merge', ref: spec, name: title, quant: 'auto' }, t('main.assets.baking', { title }))
  })
  handle('assets:remove', async (id: string) => {
    if (queue.busy) throw new Error(t('main.assets.removeBusy'))
    stopEngines()  // an engine may hold files of the model open
    await removeAsset(String(id), (path) => shell.trashItem(path))
    send('assets:change')
  })
  // a model imported on another Mac and copied here (foreign_mac.ts), or one without weights (assets.ts): checked first
  // (a dry run), then its folder goes to the Trash and it is imported again from its source under the same name (removed
  // first: the names would collide)
  const reimporting = new Set<string>()
  handle('assets:reimport', async (id: string) => {
    holdForUpdate()
    if (queue.busy) throw new Error(t('main.assets.reimportBusy'))
    if (installing.size) throw new Error(t('main.assets.importInstalling'))
    const model = listAssets().find((a) => a.type === 'model' && a.id === String(id))
    if (!model) throw new Error(t('main.assets.notInstalled'))
    if (!model.meta.foreignMac && !model.meta.incomplete) throw new Error(t('main.assets.importedHere', { title: model.title }))
    if (reimporting.has(model.id) || imports.list().some((j) => ['waiting', 'running'].includes(j.state) && [model.name, basename(model.folder)].includes(j.request.name ?? '')))
      throw new Error(t('main.assets.importingAlready', { title: model.title }))
    let manifest: Record<string, unknown>
    try {
      manifest = JSON.parse(readFileSync(join(model.folder, 'model.json'), 'utf8')) as Record<string, unknown>
    } catch {
      throw new Error(t('main.assets.modelJsonUnreadable'))
    }
    const source = reimportRequest(manifest, model.folder)
    if (!source) throw new Error(t('main.assets.originalGone', { title: model.title }))
    // imported under the name of the folder that goes to the Trash, so the new folder takes its place (the importer
    // names it as importer.safe_name does); a folder of that name that is another model's is refused before anything goes
    const name = basename(model.folder)
    const target = join(dirname(model.folder), name.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^[._]+|[._]+$/g, ''))
    if (target !== model.folder && existsSync(target))
      throw new Error(t('main.assets.folderTaken', { folder: basename(target), title: model.title }))
    const req = { ...source, name }
    reimporting.add(model.id)
    try {
      const info = await imports.inspect(req)  // a dry run: nothing is removed for an import that could not be made
      if (info.fits === false) {
        throw new Error(t('main.assets.tooLittleRam', { title: model.title, need: info.minRamGb ?? '?', have: macModel().ramGb }))
      }
      if (queue.busy || installing.size) throw new Error(t('main.assets.reimportStarted'))
      holdForUpdate()  // before the model goes to the Trash: the update may have started waiting during the dry run
      stopEngines()  // an engine may hold files of the model open
      await removeAsset(model.id, (path) => shell.trashItem(path))
      send('assets:change')
      log(`[import] ${model.title} ${model.meta.incomplete ? 'had no weights' : 'was imported on another Mac'}: moved to the Trash, imported again from its source (${req.source})`)
      return imports.add(req, () => t('main.assets.importedAgain', { title: model.title }))
    } finally {
      reimporting.delete(model.id)
    }
  })

  // not 'toolfile' or 'merge': the app starts those itself (its file dialog, assets:bake with its checks)
  const SOURCES = ['hf', 'civitai', 'file', 'dir', 'tool', 'helper']
  const QUANTS = ['auto', 'none', 'q8', 'q4']
  const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim()) || undefined
  const checked = (req: ImportRequest): ImportRequest => {
    const ref = publicRef(text(req?.ref) ?? '')
    if (!ref || !SOURCES.includes(req.source)) throw new Error(t('main.imports.sayWhat'))
    return {
      source: req.source, ref, file: text(req.file), name: text(req.name),
      quant: req.quant && QUANTS.includes(req.quant) ? req.quant : getSettings().defaultQuant, force: req.force === true,
    }
  }
  // the error's name reaches the page as a prefix of its message: the radar tells "not supported" from a failed request by it
  handle('imports:inspect', (req: ImportRequest) => imports.inspect(checked(req)).catch((err) => {
    if (err instanceof ImportError && err.code === 'UnsupportedModel') throw Object.assign(new Error(err.message), { name: 'UnsupportedModel' })
    throw err
  }))
  handle('imports:add', (req: ImportRequest, title: string) => {
    holdForUpdate()
    if (installing.size) throw new Error(t('main.assets.importInstalling'))
    const clean = checked(req)
    return imports.add(clean, publicRef(String(title || clean.ref)))
  })
  handle('imports:cancel', (id: string) => imports.cancel(String(id)))

  // what the Mac is doing
  monitor.start()
  handle('system:stats', () => monitor.current)
  handle('system:hardware', () => hardwareInfo())

  // helper models (Models → Installed → Helper models)
  handle('helpers:list', () => listHelpers(enginesDir(), helpersDir()))
  handle('helpers:install', (id: string) => {
    holdForUpdate()
    if (installing.size) throw new Error(t('main.helpers.installing'))
    const h = listHelpers(enginesDir(), helpersDir()).find((x) => x.id === id)
    if (!h) throw new Error(t('main.helpers.unknown'))
    return imports.add({ source: 'helper', ref: h.id, quant: 'auto' }, h.name)
  })
  handle('helpers:remove', async (id: string) => {
    const h = listHelpers(enginesDir(), helpersDir()).find((x) => x.id === id)
    if (!h) throw new Error(t('main.helpers.unknown'))
    if (h.required) throw new Error(t('main.helpers.required'))
    if (busy() || installing.size) throw new Error(t('main.helpers.busy'))
    if (!isInside(h.folder, helpersDir()) || !existsSync(h.folder)) return
    // an engine may hold it: they start again with the next job
    stopEngines()
    selector.stop()
    await shell.trashItem(h.folder)
  })

  // photo tools (Enhance page)
  const toolsDir = (): string => join(helpersDir(), 'photo_tools')
  handle('tools:list', () => ({ installed: installedTools(toolsDir()), recommended: recommendedTools(enginesDir(), toolsDir()) }))
  handle('tools:install', (id: string) => {
    holdForUpdate()
    if (installing.size) throw new Error(t('main.tools.installing'))
    const tool = recommendedTools(enginesDir(), toolsDir()).find((r) => r.id === id)
    if (!tool) throw new Error(t('main.tools.unknown'))
    return imports.add({ source: 'tool', ref: tool.id, quant: 'auto' }, tool.name)
  })
  handle('tools:importFile', async () => {
    holdForUpdate()
    if (!win) return undefined
    if (installing.size) throw new Error(t('main.assets.importInstalling'))
    const res = await dialog.showOpenDialog(win, {
      properties: ['openFile'], filters: [{ name: t('main.dialogs.photoModels'), extensions: ['pth', 'pt', 'safetensors', 'onnx'] }],
    })
    if (res.canceled || !res.filePaths[0]) return undefined
    holdForUpdate()  // the update may have started waiting while the open dialog was open
    return imports.add({ source: 'toolfile', ref: res.filePaths[0], quant: 'auto' }, basename(res.filePaths[0]))
  })
  handle('tools:remove', async (folder: string) => {
    if (queue.busy) throw new Error(t('main.tools.removeBusy'))
    if (!isInside(String(folder), toolsDir()) || !existsSync(join(String(folder), 'tool.json'))) throw new Error(t('main.tools.notATool'))
    selector.stop()
    await shell.trashItem(String(folder))
  })
  handle('tools:select', (tool: string, image: string, points: [number, number, number][], pick?: number) => {
    holdForUpdate()
    if (!isInside(String(tool), toolsDir())) throw new Error(t('main.tools.notATool'))
    if (typeof image !== 'string' || !isAbsolute(image) || !isMedia(image)) throw new Error(t('main.files.choosePicture'))
    fileAccess.check(image)
    const clicks = (Array.isArray(points) ? points : []).slice(0, 64)
      .filter((p) => Array.isArray(p) && p.length === 3 && p.every((v) => Number.isFinite(Number(v))))
      .map((p) => [Number(p[0]), Number(p[1]), Number(p[2]) ? 1 : 0] as [number, number, number])
    return selector.select(String(tool), image, clicks, Number.isInteger(pick) && Number(pick) >= 0 && Number(pick) < 16 ? Number(pick) : undefined)
  })
  handle('tools:subject', (image: string) => {
    holdForUpdate()
    if (typeof image !== 'string' || !isAbsolute(image) || !isMedia(image) || !existsSync(image)) throw new Error(t('main.files.choosePicture'))
    fileAccess.check(image)
    // next to the selections of SAM (photo_tools.segment_serve), inside the data folder the pages may read
    const work = selectionsDir(dataDir())
    mkdirSync(work, { recursive: true })
    return subjectMask(nativeHelper('subject-mask', app.isPackaged, process.resourcesPath, app.getAppPath()), image, join(work, `subject_${randomUUID().slice(0, 16)}.png`), log)
  })
  handle('imports:clearFinished', () => imports.clearFinished())
  handle('imports:list', () => imports.list())
  // a browser imports from the web only: a file or folder named by it would be one of the Mac's
  remoteHandlers.set('imports:list', () => webJobs(imports.list()))
  for (const channel of ['imports:inspect', 'imports:add']) {
    const local = remoteHandlers.get(channel)!
    remoteHandlers.set(channel, (req, ...rest) => {
      if (!WEB_SOURCES.includes((req as ImportRequest | undefined)?.source ?? '')) throw new Error('not allowed')
      return local(req, ...rest)
    })
  }
  remoteHandlers.set('imports:cancel', (id) => {
    if (imports.list().some((j) => j.id === String(id) && isWeb(j))) imports.cancel(String(id))
  })
  remoteHandlers.set('imports:clearFinished', () => imports.clearFinished(isWeb))

  handle('history:list', (opts: { query?: string; offset?: number; limit?: number; favorites?: boolean }) => {
    if (!opts?.query?.trim()) return history.list(opts ?? {})
    const assets = listAssets()
    return history.list(opts, (folder) => titleOfFolder(folder, assets))
  })
  handle('history:remove', async (ids: string[], trashFiles: boolean) => {
    const files = history.remove(Array.isArray(ids) ? ids.map(String) : [])
    if (trashFiles) {
      for (const f of files) {
        if (!isMedia(f) || !existsSync(f)) continue
        await shell.trashItem(f).catch(() => undefined)
        const clean = unlabelledOf(f)  // its copy without the label goes too
        if (clean) await shell.trashItem(clean).catch(() => undefined)
      }
    }
  })
  handle('history:favorite', (id: string, file: string, on: boolean) => {
    if (typeof id !== 'string' || typeof file !== 'string' || typeof on !== 'boolean') throw new Error('not a favourite')
    if (!history.favorite(id, file, on)) throw new Error(t('main.files.notInHistory'))
  })
  handle('history:favorites', () => history.favorites())

  // a question with two answers as a macOS sheet on the window: true for the first (yes), false for the second
  handle('dialog:ask', async (message: string, yes: string, no: string, detail?: string) => {
    if (!win) return false
    const res = await dialog.showMessageBox(win, {
      type: 'question', message: String(message), detail: detail ? String(detail) : undefined,
      buttons: [String(yes), String(no)], defaultId: 1, cancelId: 1, noLink: true,
    })
    return res.response === 0
  })
  handle('files:choose', async (kind: 'image' | 'folder' | 'model') => {
    if (!win) return undefined
    const filter = kind === 'model'
      ? { name: t('main.dialogs.models'), extensions: ['safetensors', 'gguf', 'ckpt'] }
      : { name: t('main.dialogs.pictures'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }
    const res = await dialog.showOpenDialog(win, kind === 'folder'
      ? { properties: ['openDirectory', 'createDirectory'] }
      : { properties: ['openFile'], filters: [filter] })
    if (res.canceled || !res.filePaths[0]) return undefined
    // what the user chose here, the pages may show and use (file_access.ts)
    if (kind === 'folder') fileAccess.grantFolder(res.filePaths[0])
    else if (kind === 'image') fileAccess.grantFile(res.filePaths[0])
    return res.filePaths[0]
  })
  // a batch on Enhance and Restore: pictures and folders (their pictures, not the subfolders'), granted as chosen
  handle('files:chooseMany', async (photographed?: unknown) => {
    if (!win) return []
    const res = await dialog.showOpenDialog(win, { properties: ['openFile', 'openDirectory', 'multiSelections'],
      filters: [{ name: t('main.dialogs.pictures'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', ...(photographed === true ? ['heic', 'heif'] : [])] }] })
    if (res.canceled) return []
    const out: string[] = []
    for (const p of res.filePaths) {
      if (statSync(p, { throwIfNoEntry: false })?.isDirectory()) {
        fileAccess.grantFolder(p)
        out.push(...folderImages(p).map((i) => i.path))
      } else {
        fileAccess.grantFile(p)
        out.push(p)
      }
    }
    return [...new Set(out)]
  })
  handleFrom('files:saveAs', async (event, path: string, suggestedName: string) => {
    const owner = BrowserWindow.fromWebContents(event.sender)
    if (!owner || typeof path !== 'string' || !isMedia(path) || !existsSync(path) || !fileAccess.allows(path)) return false
    const ext = extname(path).slice(1)
    const res = await dialog.showSaveDialog(owner, { defaultPath: String(suggestedName ?? ''), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] })
    if (res.canceled || !res.filePath) return false
    copyFileSync(path, res.filePath)
    return true
  })
  // a picture a page made (a mask, a drawing) as PNG; the pose editor's skeletons go into a folder of their own, so
  // that the consent question knows they show no person
  const writePng = (dataUrl: string, folder: string): string => {
    // a canvas of 8192 × 8192 is far below this
    if (typeof dataUrl !== 'string' || dataUrl.length > 300 * 1024 ** 2) throw new Error(t('main.files.tooLarge'))
    const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
    if (!m) throw new Error('not a PNG picture')
    mkdirSync(folder, { recursive: true })
    const path = join(folder, randomUUID() + '.png')
    writeFileSync(path, Buffer.from(m[1], 'base64'))
    return path
  }
  handle('files:writeImage', (dataUrl: string) => writePng(dataUrl, join(dataDir(), 'inputs')))
  handle('files:writePose', (dataUrl: string) => writePng(dataUrl, posesDir()))
  handle('files:reveal', (path: string) => {
    if (typeof path === 'string' && isAbsolute(path) && existsSync(path) && fileAccess.allows(path)) shell.showItemInFolder(path)
  })
  // a result to Mail, Messages, AirDrop and every app that offers itself in macOS's share menu (WhatsApp, Telegram, …)
  handleFrom('files:share', (event, path: string) => {
    const owner = BrowserWindow.fromWebContents(event.sender)
    if (!owner || typeof path !== 'string' || !isMedia(path) || !existsSync(path) || !fileAccess.allows(path)) return false
    new ShareMenu({ filePaths: [path] }).popup({ window: owner })
    return true
  })
  // the picture itself on the clipboard, to paste into any app (Signal, Threema, a mail being written, …)
  handle('files:copyImage', async (path: string) => {
    if (typeof path !== 'string' || !isMedia(path) || !existsSync(path) || !fileAccess.allows(path)) return false
    const image = nativeImage.createFromPath(path)
    if (image.isEmpty()) return false  // a video: the share menu takes it, the clipboard does not
    await clipboard.write([new ClipboardItem({ 'image/png': new Blob([image.toPNG()], { type: 'image/png' }) })])
    return true
  })

  handle('viewer:open', (items: ViewerItem[], index: number) => {
    if (!Array.isArray(items) || !items.length) return
    // the index is the shown picture's place in the list as the page sent it
    const wanted = items[Math.floor(Number(index) || 0)]
    const valid = items.filter((i) => i && typeof i.file === 'string' && i.job)
    let at = Math.max(0, valid.indexOf(wanted))
    // at most 5000 pictures, around the shown one
    const from = Math.max(0, Math.min(at - 2500, valid.length - 5000))
    at -= from
    const list = valid.slice(from, from + 5000)
    if (!list.length) return
    openViewer({ items: list, index: at }, win)
  })
  handleFrom('viewer:payload', (event) => viewerPayload(event.sender))
  handle('viewer:act', (action: ViewerAction) => {
    if (!win || win.isDestroyed() || !['reuse', 'continue'].includes(action?.type)) return
    send('viewer:action', action)
    if (win.isMinimized()) win.restore()
    win.focus()
  })

  const installedAsset = (id: string) => {
    const asset = listAssets().find((a) => a.id === id)
    if (!asset) throw new Error(t('main.assets.notInstalled'))
    return { folder: asset.folder, manifest: asset.type === 'model' ? 'model.json' : 'lora.json' }
  }
  const loraFolder = (id: string): string => {
    const asset = listAssets().find((a) => a.id === id && a.type === 'lora')
    if (!asset) throw new Error(t('main.assets.loraNotInstalled'))
    return asset.folder
  }
  const tokens = () => ({ civitai: getToken('civitai'), huggingface: getToken('huggingface') })
  handle('licences:get', async (id: string, refresh?: boolean) => {
    const { folder, manifest } = installedAsset(String(id))
    const cached = cachedLicence(folder)
    if (cached && !refresh) return cached
    return readLicence(folder, manifest)
  })
  handle('licences:setOrigin', async (id: string, link: string) => {
    const { folder, manifest } = installedAsset(String(id))
    if (!setOrigin(folder, manifest, String(link ?? ''))) throw new Error(t('main.fetch.enterLink'))
    return readLicence(folder, manifest)
  })
  const readLicence = (folder: string, manifest: string) =>
    fetchLicence(folder, manifest, (url, headers) => fetchPage(url, headers, false), tokens(), getSettings().hashLookups)
  handle('loras:details', (id: string) => loraDetails(loraFolder(String(id))))
  // a Civitai LoRA's page is read again once per session, so that a newer version of it shows (LoraInfo.newer)
  const infoChecked = new Set<string>()
  handle('loras:info', async (id: string, refresh?: boolean) => {
    const folder = loraFolder(String(id))
    const cached = cachedInfo(folder)
    if (cached && !refresh && (cached.source !== 'civitai' || infoChecked.has(folder))) return cached
    try {
      const info = await fetchInfo(folder, async (url, headers) => {
        const text = await fetchPage(url, headers, true)
        if (text === undefined) throw new Error(t('main.fetch.loraGone'))
        return text
      }, tokens(), !getSettings().allowExplicit)
      // only a page that was read counts as read: offline, the next opening asks again
      infoChecked.add(folder)
      return info
    } catch (err) {
      if (cached && !refresh) return cached  // offline: what was read before
      throw err
    }
  })
  handle('loras:setTriggerWords', (id: string, words: string[]) => {
    const saved = setTriggerWords(loraFolder(String(id)), Array.isArray(words) ? words : [])
    send('assets:change')
    return saved
  })
  handle('loras:setCategory', (id: string, category: string) => {
    setCategory(loraFolder(String(id)), String(category ?? ''))
    send('assets:change')
  })
  // LoRAs on Civitai and Hugging Face that fit a model: public lists, no token is sent
  const publicFetch: FetchLike = (url, init) => net.fetch(url, { ...init, headers: { ...(init?.headers as Record<string, string>), 'User-Agent': 'VulKara' } })
  handle('loras:search', (req: LoraSearchRequest) => {
    if (!req || typeof req !== 'object') throw new Error(t('main.loras.sayWhat'))
    return searchLoras(req, { fetcher: publicFetch, safe: !getSettings().allowExplicit, assets: listAssets() })
  })
  handle('loras:thumb', (url: string) => previewPicture(String(url ?? ''), { fetcher: publicFetch, safe: !getSettings().allowExplicit }))
  handle('training:state', () => trainer.state())
  handle('training:start', (request: TrainingRequest) => {
    holdForUpdate()
    if (queue.busy) throw new Error(t('main.training.queueBusy'))
    const foreign = typeof request?.baseModel === 'string' ? foreignRefusalOf(request.baseModel) : undefined
    if (foreign) throw new Error(foreign)
    for (const img of Array.isArray(request?.images) ? request.images : []) fileAccess.check(img?.path, 'training')
    return trainer.start(request)
  })
  handle('training:stop', () => trainer.stop())
  handle('training:choosePictures', async () => {
    if (!win) return []
    const res = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [{ name: t('main.dialogs.pictures'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }] })
    if (res.canceled) return []
    fileAccess.grantFiles(res.filePaths)
    return res.filePaths
  })
  handle('training:chooseFolder', async () => {
    if (!win) return []
    const res = await dialog.showOpenDialog(win, { title: t('main.dialogs.trainingFolder'), properties: ['openDirectory'] })
    if (res.canceled || !res.filePaths.length) return []
    fileAccess.grantFolder(res.filePaths[0])
    return folderImages(res.filePaths[0])
  })

  handle('pose:detect', (path: string) => {
    holdForUpdate()
    // an absolute path can not be taken for an option of the detector
    if (typeof path !== 'string' || !isAbsolute(path) || !/\.(png|jpe?g|webp|bmp)$/i.test(path) || !existsSync(path)) throw new Error(t('main.files.choosePicture'))
    fileAccess.check(path)
    return detectPose(engineCommand('diffusers', ['detect_pose', path]), engineEnv(), (stage, percent) => send('pose:progress', stage, percent))
  })

  handle('caption:image', async (path: string) => {
    holdForUpdate()
    if (typeof path !== 'string' || !isAbsolute(path) || !/\.(png|jpe?g|webp|bmp|tiff?|heic)$/i.test(path) || !existsSync(path)) throw new Error(t('main.files.choosePicture'))
    fileAccess.check(path)
    if (busy() || captioning) throw new Error(t('main.caption.busy'))
    // an install or an export holds the disk and the runtime the caption needs
    if (installing.size) throw new Error(t('main.queue.installing'))
    if (exporting) throw new Error(t('main.queue.exporting'))
    const run: { proc?: ChildProcess; stopped: boolean } = { stopped: false }
    captioning = run
    unloadEngines()  // Qwen3-VL takes about 5 GB; next to a loaded picture model a 16 GB Mac would swap (MEASUREMENTS 7br)
    try {
      return await captionImage(engineCommand('diffusers', ['caption_image', path]), engineEnv(), (stage, percent) => send('caption:progress', stage, percent), (proc) => { run.proc = proc; if (run.stopped) proc.kill() })
    } catch (e) {
      if (run.stopped) return { text: '' }
      throw e
    } finally {
      captioning = undefined
    }
  })
  handle('caption:stop', () => {
    if (!captioning) return
    captioning.stopped = true
    captioning.proc?.kill()
  })

  handle('restore:faces', (path: string) => {
    holdForUpdate()
    if (typeof path !== 'string' || !isAbsolute(path) || !/\.(png|jpe?g|webp|bmp|tiff?|heic)$/i.test(path) || !existsSync(path)) throw new Error(t('main.files.choosePicture'))
    fileAccess.check(path)
    return findFaces(engineCommand('diffusers', ['find_faces', path]), engineEnv())
  })

  // Scans page: the photos on a scan found, then cut out into the export folder (engines/diffusers/scans.py)
  const scanFile = (path: unknown, photographed = false): string => {
    if (typeof path !== 'string' || !isAbsolute(path) || !(photographed ? /\.(png|jpe?g|heic|heif)$/i : /\.(png|jpe?g)$/i).test(path) || !existsSync(path)) throw new Error(t('main.files.choosePicture'))
    fileAccess.check(path)
    return path
  }
  handle('scans:find', (path: string) =>
    detect<FoundPhotos>(engineCommand('diffusers', ['find_photos', scanFile(path)]), engineEnv(), '__photos__', () => t('main.scans.needsDiffusers'), () => {}))
  handle('scans:findQuads', async (path: string) =>
    detect<FoundPhotos>(engineCommand('diffusers', ['find_quads', await heics().readable(scanFile(path, true))]), engineEnv(), '__quads__', () => t('main.scans.needsDiffusers'), () => {}))
  handle('scans:cut', async (path: string, photos: unknown, word: unknown) => {
    const checked = checkPhotos(photos)
    // a phone picture (HEIC) is read upright by the engine also for rectangle frames
    const scan = await heics().readable(scanFile(path, checked.some((p) => p.quad) || (typeof path === 'string' && /\.hei[cf]$/i.test(path))))
    holdForUpdate()
    // the word is part of a file name: no folder separators or characters Finder refuses
    const name = typeof word === 'string' ? word.replace(/[\\/:*?"<>|\0]/g, '').trim().slice(0, 40) : ''
    const out = scanExportDir()
    mkdirSync(out, { recursive: true })
    const job = join(app.getPath('temp'), `vulkara-scan-${process.pid}-${Date.now()}.json`)
    writeFileSync(job, JSON.stringify({ scan, photos: checked, out, word: name || 'Photo' }))
    try {
      const done = await detect<{ files: string[] }>(engineCommand('diffusers', ['cut_photos', job]), engineEnv(), '__cut__', () => t('main.scans.needsDiffusers'), () => {},
        (proc) => { cutting = proc })
      // only these files are given to the app (Restore takes them), not the whole export folder
      fileAccess.grantFiles(done.files)
      return done.files
    } finally {
      cutting = undefined
      rmSync(job, { force: true })
    }
  })
  // a removed scan: its rendered HEIC goes too
  handle('scans:forget', (path: unknown) => { if (typeof path === 'string') heicRenders?.forget(path) })
  handle('scans:openFolder', async () => {
    mkdirSync(scanExportDir(), { recursive: true })
    await shell.openPath(scanExportDir())
  })

  // Develop page: RAW/HEIC photos through the native develop helper; settings live in the data folder, never next to the photo
  const developFile = (path: unknown): string => {
    const p = photoPath(path)
    fileAccess.check(p)
    return p
  }
  // RAW and HEIC photos or folders of them (the picture chooser leaves these out); the photo files are granted to the pages
  handle('develop:choose', async () => {
    if (!win) return { photos: [], cut: false }
    const res = await dialog.showOpenDialog(win, { properties: ['openFile', 'openDirectory', 'multiSelections'],
      filters: [{ name: t('main.dialogs.photos'), extensions: DEVELOP_EXT }] })
    if (res.canceled) return { photos: [], cut: false }
    const { photos, cut } = await grantPhotos(res.filePaths, fileAccess)
    return { photos, cut }
  })
  // dropped files and folders, read like the dialog; only paths that were really dropped, and only the photo files are granted, never a folder
  handleFrom('develop:expand', async (_event, paths: unknown) => {
    const { photos, cut } = await grantPhotos(onlyDropped(paths, dropped), fileAccess)
    return { photos, cut }
  })
  // finished preview files of the page; DevelopHelper.forget only deletes inside its own preview folder
  handleFrom('develop:forget', (_event, paths: unknown) => {
    if (!Array.isArray(paths) || paths.length > 1000 || !paths.every((p) => typeof p === 'string')) throw new Error('develop:forget: expected at most 1000 paths')
    return developer().forget(paths)
  })
  handle('develop:info', (path: unknown) => developer().info(developFile(path)))
  handle('develop:auto', (path: unknown) => developer().auto(developFile(path)))
  handle('develop:preview', async (path: unknown, settings: unknown) => {
    // no grant: the data folder is a fileAccess root, and a grant per slider move would flood granted-files.json
    return (await developer().preview(developFile(path), cleanSettings(settings), 2000)).out
  })
  // the visible part of a zoomed preview, decoded larger (the crop in the settings); same trust as the preview
  handle('develop:detail', async (path: unknown, settings: unknown, maxSide: unknown) => {
    return (await developer().preview(developFile(path), cleanSettings(settings), detailSide(maxSide))).out
  })
  handle('develop:settings', (path: unknown) => loadSettings(dataDir(), developFile(path)))
  handle('develop:save', (path: unknown, settings: unknown) => saveSettings(dataDir(), developFile(path), cleanSettings(settings)))
  handle('develop:presets', () => loadPresets(dataDir()))
  const presetName = (name: unknown): string => {
    if (typeof name !== 'string' || !name.trim()) throw new Error(t('main.develop.presetName'))
    return name.trim().slice(0, 60)
  }
  handle('develop:savePreset', (name: unknown, settings: unknown) => savePreset(dataDir(), presetName(name), cleanSettings(settings)))
  handle('develop:removePreset', (name: unknown) => removePreset(dataDir(), presetName(name)))
  handle('develop:export', async (items: unknown, options: unknown) => {
    holdForUpdate()
    if (developing) throw new Error(t('main.develop.busy'))
    if (!Array.isArray(items) || !items.length) throw new Error(t('main.develop.choosePhoto'))
    const o = (options ?? {}) as { format?: unknown }
    const checked = items.map((it: { path?: unknown; settings?: unknown }) => {
      const settings = cleanSettings(it?.settings)
      try {
        return { path: developFile(it?.path), settings }
      } catch (e) {
        // a photo gone (moved, its disk unplugged) fails alone; exportPhotos counts it, the rest is exported
        return { path: String(it?.path ?? ''), settings, error: (e as Error).message }
      }
    })
    const run = { stopped: false }
    developing = run
    try {
      const results = await exportPhotos(developer(), checked, {
        dir: scanExportDir(),
        format: o.format === 'tiff16' ? 'tiff16' : 'jpeg',
        // pictures being generated need the machine more: the export waits for them
        busy: () => queue.snapshot().some((j) => j.state === 'waiting' || j.state === 'running'),
        onProgress: (done, total, waiting) => send('develop:progress', done, total, waiting),
        stopped: () => run.stopped,
      })
      fileAccess.grantFiles(results.flatMap((r) => (r.out ? [r.out] : [])))
      return results
    } finally {
      developing = undefined
    }
  })
  handle('develop:stop', () => {
    if (developing) developing.stopped = true
    developHelper?.stop()
  })
  // the page is left: end the helper, so the decoded photo and Core Image's caches go with it; never during an export
  handle('develop:close', () => {
    if (!developing) developHelper?.stop()
  })

  handle('splash:state', () => splashState())
  handle('splash:confirm', () => confirmSplash())
  handle('app:info', () => ({
    name: app.getName(), version: app.getVersion(), electron: process.versions.electron, platform: `${process.platform} ${process.arch}`,
    ramGb: Math.round(totalmem() / 1024 ** 3),
    // "MacBook Pro (13-inch, M2, 2022) · 24 GB", "Mac mini (2024) · Apple M4 · 16 GB"
    mac: describeMac(macModel()),
    os: process.platform === 'darwin' ? `macOS ${process.getSystemVersion()}` : `${process.platform} ${process.getSystemVersion()}`,
  }))
  handle('app:openExternal', (url: string) => {
    if (typeof url === 'string' && url.startsWith('https://')) return shell.openExternal(url)
    throw new Error('only https links are opened')
  })
  handle('app:logs', () => logLines())
  // the problem report: the kept sessions, one of them redacted (only names of the list are read), the issue page
  handle('logs:sessions', () => {
    const folder = logFolder()
    return folder ? listSessions(folder, currentSession()) : []
  })
  // what each page was shown last: saving and the issue take exactly that, never a report built anew and unseen
  const shownReports = new Map<number, { input: ReportRequest; parts: ReportParts }>()
  handleFrom('logs:report', async (event, raw: unknown) => {
    const input = reportInput(raw)
    const report = await problemReport(input)
    const id = event.sender.id
    if (!shownReports.has(id)) event.sender.once('destroyed', () => shownReports.delete(id))
    shownReports.set(id, { input, parts: report.parts })
    return report
  })
  const shown = (event: IpcMainInvokeEvent, raw: unknown): ReportParts => {
    const parts = shownParts(shownReports.get(event.sender.id), reportInput(raw))
    if (!parts) throw new Error(t('main.logs.reportNotShown'))
    return parts
  }
  // the file goes to Downloads under a name made here: a page sends only text and ids, never a path or a name
  handleFrom('logs:saveReport', (event, raw: unknown) => {
    const { path, name } = saveReport(app.getPath('downloads'), shown(event, raw), new Date())
    shell.showItemInFolder(path)
    return { name }
  })
  // the one page of GitHub this call opens, built here from the shown report: a page can not choose the address
  handleFrom('logs:openIssue', (event, raw: unknown) => shell.openExternal(reportIssueUrl(linkParts(shown(event, raw)))))
  handle('api:info', async () => {
    const a = await import('./api')
    return a.apiInfo()
  })
  handle('remote:info', async () => {
    const r = await import('./remote')
    return { running: r.remoteRunning(), addresses: r.remoteAddresses(), https: r.remoteHttps() }
  })
  onLog((line) => send('app:log', line))
}

/** The main window on a page (app menu, menu bar): the page goes there itself (App.vue). */
export function navigate(route: string): void {
  if (win && !win.isDestroyed()) win.webContents.send('nav:go', route)
}

/** What runs now, for the menu bar menu: the running job's model and progress, and how many wait. */
export function queueStatus(): { running?: { model: string; progress: number; eta?: number }; waiting: number } {
  const jobs = queue.snapshot()
  const run = jobs.find((j) => j.state === 'running')
  const model = run ? (run.job.modelDir.replace(/\/+$/, '').split('/').pop() ?? '') : ''
  return { ...(run ? { running: { model, progress: run.progress, eta: run.eta } } : {}), waiting: jobs.filter((j) => j.state === 'waiting').length }
}

export function bindWindow(w: BrowserWindow): void {
  win = w
  attachZoomKeys(w.webContents)
  // the viewer windows belong to the main window: back in it, they close
  w.on('closed', () => {
    // a closed window throws at every touch ("Object has been destroyed"): VulKara runs on without one (menu bar)
    if (win === w) win = undefined
    closeViewers()
  })
  w.on('focus', closeViewers)
}

export function shutdown(): void {
  // a waiting update must not start its download while the app quits
  clearInterval(updateWaiting)
  updateWaiting = undefined
  exporting?.kill()
  developHelper?.stop()
  heicRenders?.clear()
  monitor.stop()
  trainer.stop()
  imports.cancelAll()
  stopEngines()
  selector.stop()
}
