// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import type { LangSetting } from './i18n'

/** A template of the Restore page: the steps and guard rails for one kind of old photo. */
export interface RestoreTemplate {
  name: string
  correct: boolean
  repair: boolean
  colorize: boolean
  colorStrength?: number
  sharpen?: boolean
  sharpness?: number
  lock: boolean
  maxChange: number
  checkFaces: boolean
  /** a note for the AI, e.g. what the photo shows */
  note: string
}

export interface Settings {
  /** '' = ~/VulKara/models */
  modelsDir: string
  /** '' = ~/VulKara/images */
  imagesDir: string
  /** '' = history/ in the app's data folder */
  historyDir: string
  /** '' = ~/VulKara/loras */
  lorasDir: string
  /** helper models (ControlNets, pose and depth detection, content filter); '' = ~/VulKara */
  helpersDir: string
  /** '' = runtimes/ in the app's data folder */
  runtimesDir: string
  defaultQuant: 'auto' | 'none' | 'q8' | 'q4'
  /** 0 = automatic (20 %, at least 4 GB) */
  memoryReserveGb: number
  ssdStreaming: 'auto' | 'always' | 'off'
  /** ComfyUI models in GGUF that do not fit into memory load piece by piece from their file (LOW_VRAM mode) */
  comfyStreaming: boolean
  /** where streamed models keep their blocks; '' = in each model's folder. A fast internal SSD speeds streaming up */
  streamCacheDir: string
  /** where the Scans page puts the photos cut out of scans (and a Restore batch its copies); '' = ~/VulKara/scans */
  scanExportDir: string
  runtime: 'auto' | 'diffusers' | 'mlx'
  /** steps that barely change are reused (engines/diffusers/step_cache.py): faster, pictures differ slightly */
  stepCache: 'off' | 'light' | 'strong'
  /** the engines free their models after this many minutes without a job; 0 = never */
  idleUnloadMinutes: number
  /** false = safe mode: no nudity in results, no explicit preview pictures */
  allowExplicit: boolean
  notifySound: boolean
  /** light or dark appearance; system follows macOS */
  theme: 'system' | 'light' | 'dark'
  /** the language of the app; system follows macOS (English if macOS uses none of the app's languages) */
  language: LangSetting
  /** the user's own guard rails for the AI restoration of old photos, added to the fixed ones */
  restoreRules: string[]
  /** the user's own templates of the Restore page */
  restoreTemplates: RestoreTemplate[]
  /** set once the first picture is finished; it stays when the history is emptied */
  firstPictureMade: boolean
  /** files without a known origin are looked up on Civitai by their checksum (trigger words, licence); off by default */
  hashLookups: boolean
  /** the runtimes' newer versions are looked up once a day (public PyPI and GitHub lists) */
  updateChecks: boolean
  /** installed models are checked once a day for a newer version at Hugging Face or Civitai (public lists) */
  modelUpdateChecks: boolean
  /** once a week the radar looks for newly published models (public Hugging Face, Civitai and mflux lists) */
  modelRadar: boolean
  /** the one-time note on the Updates tab (what is asked, where to switch it off) was read */
  modelUpdatesHintSeen: boolean
  /** serve the app to a browser on the local network (Generate + monitor), behind a token */
  remoteAccess: boolean
  /** the port the remote web UI listens on */
  remotePort: number
  /** the access token for the remote web UI; '' until it is switched on (then generated) */
  remoteToken: string
  /** the remote web UI over HTTPS, with a certificate of this Mac's own (phones offer sharing and the clipboard only on
   *  secure pages, and the token does not cross the network in the clear) */
  remoteHttps: boolean
  /** the image API for other apps (okAI-helper): OpenAI-compatible /v1 behind its own token */
  apiAccess: boolean
  /** the image API on every network interface instead of 127.0.0.1 only (plain HTTP) */
  apiLan: boolean
  /** the port the image API listens on */
  apiPort: number
  /** the image API's token; '' until it is switched on (then generated) */
  apiToken: string
}

/** The folder settings. A page can only reset them to the default; a folder is chosen in the main process's dialog. */
export const FOLDER_KEYS = ['modelsDir', 'imagesDir', 'historyDir', 'lorasDir', 'helpersDir', 'runtimesDir', 'streamCacheDir', 'scanExportDir'] as const
export type FolderKey = (typeof FOLDER_KEYS)[number]

export const DEFAULT_SETTINGS: Settings = {
  modelsDir: '',
  imagesDir: '',
  historyDir: '',
  lorasDir: '',
  helpersDir: '',
  runtimesDir: '',
  defaultQuant: 'auto',
  memoryReserveGb: 0,
  ssdStreaming: 'auto',
  comfyStreaming: true,
  streamCacheDir: '',
  scanExportDir: '',
  runtime: 'auto',
  stepCache: 'off',
  idleUnloadMinutes: 10,
  allowExplicit: false,
  notifySound: true,
  theme: 'system',
  language: 'system',
  restoreRules: [],
  restoreTemplates: [],
  firstPictureMade: false,
  hashLookups: false,
  updateChecks: true,
  modelUpdateChecks: true,
  modelRadar: false,
  modelUpdatesHintSeen: false,
  remoteAccess: false,
  remotePort: 8787,
  remoteToken: '',
  remoteHttps: true,
  apiAccess: false,
  apiLan: false,
  apiPort: 8788,
  apiToken: '',
}
