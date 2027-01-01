<!-- SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0 · Copyright (C) 2026 Oliver Schmidt -->
<script setup lang="ts">
// Develop: RAW and HEIC photos developed without touching them. The native helper (native/develop.swift) holds the
// photo shown and makes small previews; the settings of each photo live in the data folder (src/main/develop_store.ts),
// saved a moment after the last change. Exports go into the export folder of the settings, one after another, and
// wait while pictures are being generated.
import { computed, onActivated, onBeforeUnmount, onDeactivated, nextTick, onMounted, ref, watch } from 'vue'
import { Aperture, Check, Columns2, Crop as CropIcon, FolderOpen, Images, Plus, RotateCcw, RotateCw, Sparkles, Square, Trash2, Undo2, WandSparkles } from '@lucide/vue'
import PageFrame from '../components/PageFrame.vue'
import HintBadge from '../components/HintBadge.vue'
import CompareSlider from '../components/CompareSlider.vue'
import ZoomPan from '../components/ZoomPan.vue'
import DevelopControls from '../components/DevelopControls.vue'
import { useSettingsStore } from '../stores/settings'
import { cleanError } from '../stores/runtimes'
import { useRouter } from 'vue-router'
import { useHandoffStore } from '../stores/handoff'
import { viewerOverlay } from '../viewer_overlay'
import { num, t } from '../i18n'
import { DEFAULT_SETTINGS, DEVELOP_PHOTO, applyTo, detailCrop, type DevelopSettings } from '@shared/develop'
import { FULL, RATIOS, cropForRatio, dragCrop, dragShares, exportSummary, handoffFor, isFull, keptExport, leftOver, listFocusable, listKey, listRow, rowAfterRemove, rowLabel, nudgeCrop, partsRatio, type Can, type Crop, type DevelopNote, type Ratio } from '../util/develop_ui'

interface Info {
  raw: boolean
  supported: boolean
  reason?: string
  camera?: string
  lens?: string
  width: number
  height: number
  defaults: Record<string, unknown>
  can: Can
}

interface Photo {
  path: string
  settings: DevelopSettings
  marked: boolean
  info?: Info
  error?: string
  /** the last preview, as the photo's picture in the list (RAW and HEIC can not be shown directly) */
  thumb?: string
  thumbFile?: string
}

const MAX_PHOTOS = 500
const settingsStore = useSettingsStore()
const handoff = useHandoffStore()
const router = useRouter()
const photos = ref<Photo[]>([])
const chosen = ref(0)
const over = ref(false)
const previewUrl = ref('')
const beforeUrl = ref('')
// the files behind previewUrl and beforeUrl, to delete them when replaced
let previewFile = ''
let beforeFile = ''
const comparing = ref(false)
const cropping = ref(false)
const frame = ref<Crop>({ ...FULL })
const ratio = ref<Ratio>('free')
const natural = ref<[number, number]>([0, 0])
const presets = ref<Record<string, DevelopSettings>>({})
const presetChoice = ref('')
const newPreset = ref('')
const withGeometry = ref(false)
const format = ref<'jpeg' | 'tiff16'>('jpeg')
const exporting = ref(false)
const progress = ref({ done: 0, total: 0, waiting: false })
const exported = ref<string[]>([])
const note = ref<DevelopNote | null>(null)
// one step back after removing a photo (Backspace removes at once): its place, tick and settings come back with it
const removed = ref<{ photo: Photo; index: number } | null>(null)
const error = ref('')
// the last export: how many were saved and which failed (preview and other errors stay in error)
const exportError = ref<{ saved: number; failed: { name: string; error: string }[]; stopped?: boolean } | null>(null)

const current = computed<Photo | undefined>(() => photos.value[chosen.value])
const marked = computed(() => photos.value.filter((p) => p.marked))
// applying and exporting work on the ticked photos, or on all when none is ticked
const targets = computed(() => (marked.value.length ? marked.value : photos.value))
const folder = computed(() => settingsStore.values.scanExportDir || '~/VulKara/scans')
const name = (p: string): string => p.split('/').pop() ?? p
const url = (p: string): string => window.vk.files.url(p)
/** Deletes the old preview files nothing shows any more (list pictures, the open picture, "Before"). */
function sweep(old: (string | undefined)[]): void {
  const gone = leftOver(old, photos.value, previewFile, beforeFile)
  if (gone.length) void window.vk.develop.forget(gone).catch(() => {})
}
// Vue's proxies do not pass through IPC; this also drops unset optional fields
const plain = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** Adds photos (no doubles), by name, with the settings saved for each before. */
async function add(paths: string[]): Promise<boolean> {
  const known = new Set(photos.value.map((p) => p.path))
  const all = [...new Set(paths)].filter((p) => DEVELOP_PHOTO.test(p) && !known.has(p))
    .sort((a, b) => name(a).localeCompare(name(b), undefined, { numeric: true }))
  const fresh = all.slice(0, MAX_PHOTOS - photos.value.length)
  const first = !photos.value.length
  for (const path of fresh) {
    const saved = await window.vk.develop.settings(path).catch(() => undefined)
    photos.value.push({ path, settings: saved ?? { ...DEFAULT_SETTINGS }, marked: false })
  }
  if (first && photos.value.length) await select(0)
  return fresh.length < all.length
}

// say so when nothing usable came or the list was cut
async function addFound({ photos: found, cut }: { photos: string[]; cut: boolean }): Promise<void> {
  const cutHere = await add(found)
  note.value = !found.length ? { key: 'develop.noPhotos' } : cut || cutHere ? { key: 'develop.cut', args: { n: MAX_PHOTOS } } : null
}

async function choose(): Promise<void> {
  await addFound(await window.vk.develop.choose())
}

// dropped folders are read like "Choose"
async function drop(event: DragEvent): Promise<void> {
  over.value = false
  const paths = [...(event.dataTransfer?.files ?? [])].map((f) => window.vk.files.pathOf(f)).filter(Boolean)
  if (!paths.length) return
  try {
    await addFound(await window.vk.develop.expand(paths))
  } catch (err) {
    error.value = cleanError(err)
  }
}

async function select(i: number): Promise<void> {
  if (cropping.value) finishCrop()
  flushSave()
  chosen.value = i
  void nextTick(() => document.getElementById(`develop-photo-${i}`)?.scrollIntoView({ block: 'nearest' }))
  const p = current.value
  if (!p) return
  const old = [previewFile, beforeFile]
  previewUrl.value = p.thumb ?? ''
  previewFile = p.thumbFile ?? ''
  beforeUrl.value = ''
  beforeFile = ''
  beforeKey = ''
  sweep(old)
  if (!p.info) {
    try {
      p.info = (await window.vk.develop.info(p.path)) as Info
      p.error = undefined
    } catch (err) {
      p.error = cleanError(err)
    }
  }
  if (current.value === p && p.info?.supported) void runPreview()
}

function removePhoto(i: number): void {
  if (i === chosen.value) cropping.value = false
  flushSave()
  const inList = document.activeElement === document.body || !!document.activeElement?.closest('.list')
  const [gone] = photos.value.splice(i, 1)
  removed.value = { photo: gone, index: i }
  exportError.value = keptExport(exportError.value, photos.value.length)
  exported.value = keptExport(exported.value, photos.value.length) ?? []
  note.value = { key: 'develop.removed', args: { name: name(gone.path) } }
  if (!photos.value.length) {
    const old = [gone.thumbFile, previewFile, beforeFile]
    previewUrl.value = ''
    previewFile = beforeFile = ''
    // an old preview error would stay on the empty start card
    error.value = ''
    sweep(old)
    void window.vk.develop.close()
    return
  }
  if (i < chosen.value) chosen.value--
  else if (i === chosen.value) void select(Math.min(i, photos.value.length - 1))
  sweep([gone.thumbFile])
  // the focused button is gone: focus must not fall into nothing
  const next = rowAfterRemove(i, photos.value.length + 1)
  if (inList && next !== null) void focusPick(next)
}

async function undoRemove(): Promise<void> {
  const r = removed.value
  removed.value = null
  note.value = null
  // added again by hand meanwhile, or the list is full: nothing to put back
  if (!r || photos.value.length >= MAX_PHOTOS || photos.value.some((p) => p.path === r.photo.path)) return
  if (cropping.value) finishCrop()
  flushSave()
  // its small preview was deleted on removal: select() makes a new one
  r.photo.thumb = r.photo.thumbFile = undefined
  const at = Math.min(r.index, photos.value.length)
  photos.value.splice(at, 0, r.photo)
  await select(at)
}

// ---- previews: 120 ms after the last change, one at a time, the newest settings win
let previewTimer: ReturnType<typeof setTimeout> | undefined
let previewBusy = false
let previewAgain = false
let beforeKey = ''
// false while the page is left (KeepAlive keeps it): no preview may start the helper again
let shown = true

function schedulePreview(): void {
  clearTimeout(previewTimer)
  previewTimer = setTimeout(() => void runPreview(), 120)
}

async function runPreview(): Promise<void> {
  if (previewBusy) {
    previewAgain = true
    return
  }
  const p = current.value
  if (!shown || !p?.info?.supported) return
  previewBusy = true
  try {
    // while cropping, the helper shows the whole picture and the frame is drawn over it
    const whole = cropping.value
    const s = plain(whole ? { ...p.settings, crop: undefined } : p.settings)
    const out = await window.vk.develop.preview(p.path, s)
    // the photo keeps its picture in the list even when another one was opened meanwhile
    const old = [previewFile, p.thumbFile]
    if (!whole) { p.thumb = url(out); p.thumbFile = out }
    if (current.value === p) { previewUrl.value = url(out); previewFile = out }
    // out too: kept nowhere when the photo was switched or removed meanwhile
    sweep([...old, out])
    if (comparing.value && !cropping.value && current.value === p) await runBefore(p)
    error.value = ''
  } catch (err) {
    error.value = cleanError(err)
  } finally {
    previewBusy = false
    if (previewAgain) {
      previewAgain = false
      void runPreview()
    }
  }
}

/** "Before": the camera's own values with the same crop and turn, so both pictures line up; made again only when those change. */
async function runBefore(p: Photo): Promise<void> {
  const geometry = { crop: p.settings.crop, rotate: p.settings.rotate, straighten: p.settings.straighten }
  const key = JSON.stringify([p.path, geometry])
  if (key === beforeKey && beforeUrl.value) return
  const out = await window.vk.develop.preview(p.path, plain({ ...DEFAULT_SETTINGS, ...geometry }))
  if (current.value === p) {
    const old = [beforeFile]
    beforeUrl.value = url(out)
    beforeFile = out
    beforeKey = key
    sweep(old)
  } else sweep([out])
}

function toggleCompare(): void {
  comparing.value = !comparing.value
  if (comparing.value) schedulePreview()
}

// ---- saving: 500 ms after the last change; switching photos or leaving the page saves at once
let saveTimer: ReturnType<typeof setTimeout> | undefined
let pendingSave: Photo | undefined

function scheduleSave(p: Photo): void {
  if (pendingSave && pendingSave !== p) flushSave()
  pendingSave = p
  clearTimeout(saveTimer)
  saveTimer = setTimeout(flushSave, 500)
}

function flushSave(): void {
  clearTimeout(saveTimer)
  const p = pendingSave
  pendingSave = undefined
  if (p) window.vk.develop.save(p.path, plain(p.settings)).catch((err) => (error.value = cleanError(err)))
}

watch(
  () => [current.value?.path, JSON.stringify(current.value?.settings)] as const,
  ([path], [old]) => {
    // a new photo was chosen: select() makes its preview, nothing changed to save
    if (!path || path !== old || !current.value) return
    scheduleSave(current.value)
    schedulePreview()
  },
)

// ---- tools of the photo
function reset(): void {
  if (current.value) current.value.settings = { ...DEFAULT_SETTINGS }
  frame.value = { ...FULL }
}

async function auto(): Promise<void> {
  const p = current.value
  if (!p) return
  try {
    const r = await window.vk.develop.auto(p.path)
    p.settings = { ...p.settings, ...(r.settings as Partial<DevelopSettings>), preset: undefined }
    scheduleSave(p)  // the watch misses it when another photo was opened meanwhile
  } catch (err) {
    error.value = cleanError(err)
  }
}

function startCrop(): void {
  const p = current.value
  if (!p) return
  comparing.value = false
  frame.value = { ...(p.settings.crop ?? FULL) }
  ratio.value = 'free'
  cropping.value = true
  schedulePreview()
}

function finishCrop(): void {
  const p = current.value
  cropping.value = false
  if (!p) return
  p.settings.crop = isFull(frame.value) ? undefined : { ...frame.value }
  scheduleSave(p)
  schedulePreview()
}

function turn(): void {
  const p = current.value
  if (!p) return
  // the frame belongs to the picture before the turn
  p.settings.rotate = ((p.settings.rotate + 90) % 360) as DevelopSettings['rotate']
  p.settings.crop = undefined
  frame.value = { ...FULL }
  ratio.value = 'free'
}

function pickRatio(): void {
  frame.value = cropForRatio(ratio.value, ...natural.value)
}

function loaded(event: Event): void {
  const img = event.target as HTMLImageElement
  natural.value = [img.naturalWidth, img.naturalHeight]
}

// dragging the frame or a corner; the pointer is held by the picture so it can leave the frame
const picture = ref<HTMLElement>()
type View = { x: number; y: number; w: number; h: number }
const zoom = ref<{ fit: () => void; visible: () => View | undefined; view: { scale: number; x: number; y: number } }>()
// another photo opens fitted, not cut off at the last one's zoom
watch(() => current.value?.path, () => zoom.value?.fit())

// ---- detail: zoomed in, the preview (2000 px) only gets bigger; once the view rests, the visible part is decoded again sharp
const detailUrl = ref('')
let detailFile = ''
let detailTimer: ReturnType<typeof setTimeout> | undefined
let detailSeq = 0

function dropDetail(): void {
  detailSeq++
  clearTimeout(detailTimer)
  const old = detailFile
  detailUrl.value = detailFile = ''
  if (old) sweep([old])
}

async function runDetail(): Promise<void> {
  const p = current.value
  const v = zoom.value?.visible()
  const box = picture.value
  // not while exporting: the helper works one command at a time, and a detail waiting behind long renders could run
  // into its time limit, which restarts the helper and ends the export with it
  if (!shown || !p?.info?.supported || !v || !box || cropping.value || comparing.value || exporting.value) return
  const ratio = window.devicePixelRatio || 1
  const longest = Math.max(box.clientWidth, box.clientHeight) * ratio
  // enlarged preview already shows as much as it has: nothing sharper to gain
  if (longest / v.w <= 2000) return
  const seq = ++detailSeq
  try {
    const out = await window.vk.develop.detail(p.path, plain({ ...p.settings, crop: detailCrop(p.settings.crop, v) }), Math.max(256, Math.min(4096, Math.round(longest))))
    if (seq !== detailSeq || current.value !== p) return sweep([out])
    const old = detailFile
    detailFile = out
    detailUrl.value = url(out)
    if (old) sweep([old])
  } catch {
    // the enlarged preview stays; nothing to tell the user
  }
}

// any zoom, move, setting or photo change hides the sharp layer at once; it comes back after the view has rested
watch(
  () => [zoom.value?.view.scale, zoom.value?.view.x, zoom.value?.view.y, current.value?.path, JSON.stringify(current.value?.settings), previewUrl.value, cropping.value, comparing.value, exporting.value],
  () => {
    dropDetail()
    if (zoom.value?.visible()) detailTimer = setTimeout(() => void runDetail(), 350)
  },
)
let drag: { handle: 'move' | 'nw' | 'ne' | 'sw' | 'se'; x: number; y: number; start: Crop } | undefined
const HANDLES = ['nw', 'ne', 'sw', 'se'] as const

function down(event: PointerEvent, handle: 'move' | 'nw' | 'ne' | 'sw' | 'se'): void {
  if (event.button !== 0 || !picture.value) return
  picture.value.setPointerCapture(event.pointerId)
  drag = { handle, x: event.clientX, y: event.clientY, start: { ...frame.value } }
}

function move(event: PointerEvent): void {
  const r = picture.value?.getBoundingClientRect()
  const d = r && drag && dragShares(event.clientX - drag.x, event.clientY - drag.y, r)
  if (!drag || !d) return
  frame.value = dragCrop(drag.start, drag.handle, d.dx, d.dy, partsRatio(ratio.value, ...natural.value))
}

const endDrag = (): void => {
  drag = undefined
}

const frameStyle = computed(() => ({
  left: `${frame.value.x * 100}%`, top: `${frame.value.y * 100}%`, width: `${frame.value.w * 100}%`, height: `${frame.value.h * 100}%`,
}))

// ---- presets and the other photos
async function loadPresets(): Promise<void> {
  presets.value = await window.vk.develop.presets().catch(() => ({}))
}

function applyPreset(): void {
  const p = current.value, preset = presets.value[presetChoice.value]
  if (p && preset) p.settings = { ...applyTo(preset, p.settings, false), preset: presetChoice.value }
}

async function savePreset(): Promise<void> {
  const p = current.value, label = newPreset.value.trim()
  if (!p || !label) return
  try {
    await window.vk.develop.savePreset(label, plain({ ...p.settings, preset: label }))
    await loadPresets()
    presetChoice.value = label
    newPreset.value = ''
    p.settings.preset = label
    scheduleSave(p)
  } catch (err) {
    error.value = cleanError(err)
  }
}

async function removePreset(): Promise<void> {
  if (!presetChoice.value) return
  try {
    await window.vk.develop.removePreset(presetChoice.value)
    presetChoice.value = ''
    await loadPresets()
  } catch (err) {
    error.value = cleanError(err)
  }
}

const others = computed(() => targets.value.filter((p) => p !== current.value))

async function applyToOthers(): Promise<void> {
  const src = current.value
  if (!src) return
  const list = others.value
  try {
    for (const p of list) {
      p.settings = applyTo(plain(src.settings), p.settings, withGeometry.value)
      await window.vk.develop.save(p.path, plain(p.settings))
    }
    note.value = { key: 'develop.applied', args: { n: list.length } }
  } catch (err) {
    error.value = cleanError(err)
  }
}

// ---- export into the export folder
const exportable = computed(() => targets.value.filter((p) => p.info?.supported !== false))

async function exportPhotos(): Promise<ReturnType<typeof exportSummary> | null> {
  if (exporting.value || !exportable.value.length) return null
  if (cropping.value) finishCrop()
  flushSave()
  const list = exportable.value
  exporting.value = true
  progress.value = { done: 0, total: list.length, waiting: false }
  error.value = ''
  note.value = null
  exportError.value = null
  exported.value = []
  let summary: ReturnType<typeof exportSummary> | null = null
  try {
    const results = await window.vk.develop.export(list.map((p) => ({ path: p.path, settings: plain(p.settings) })), { format: format.value })
    summary = exportSummary(results, list.map((p) => p.path))
    exported.value = summary.saved
    // a stop: the photos without a result are listed too, as not exported, never as failed
    const notExported = [...summary.failed, ...summary.left.map((n) => ({ name: n, error: t('develop.stoppedPhoto') }))]
    if (notExported.length) exportError.value = { saved: summary.saved.length, failed: notExported, stopped: summary.left.length > 0 }
  } catch (err) {
    exportError.value = { saved: 0, failed: [{ name: '', error: cleanError(err) }] }
  } finally {
    exporting.value = false
  }
  return summary
}

/** Export first (it waits for running pictures), then hand exactly the saved photos on; none saved: stay and show why. */
async function goOn(page: 'restore' | 'enhance'): Promise<void> {
  const sum = await exportPhotos()
  if (!sum?.canGoOn) return
  const yes = t(page === 'restore' ? 'develop.toRestore' : 'develop.toEnhance')
  if (sum.askFirst && !(await window.vk.dialog.ask(t('develop.confirmGoOn', { failed: sum.failed.length + sum.left.length, saved: sum.saved.length }), yes, t('common.cancel')))) return
  handoff.send(page, handoffFor(page, [...sum.saved]))
  void router.push({ path: `/${page}`, query: { t: Date.now() } })
}

// ---- keyboard: the list of photos (window listener while the page is shown) and the crop frame
// the list keys count only when the list itself or nothing in particular has focus (not the preview, slider, summary, badge ...)
const notListFocus = (el: EventTarget | null): boolean => !listFocusable(el === document.body, !!(el as HTMLElement | null)?.classList?.contains('pick'))

/** Put the keyboard focus on a row's select button (after the list changed). */
const focusPick = (i: number): Promise<void> => nextTick(() => document.getElementById(`develop-photo-${i}`)?.focus())

function listKeys(event: KeyboardEvent): void {
  // the remote web UI's viewer overlay lies over the page: its keys are not the list's
  if (cropping.value || event.defaultPrevented || exporting.value || viewerOverlay.value) return
  const a = listKey(event.key, { meta: event.metaKey, ctrl: event.ctrlKey, alt: event.altKey, repeat: event.repeat }, listRow((event.target as HTMLElement | null)?.id, chosen.value), photos.value.length, notListFocus(event.target))
  if (!a) return
  event.preventDefault()
  if (a.select !== undefined) {
    void select(a.select)
    // the focus moves with the selection when it was on a row
    if ((event.target as HTMLElement | null)?.classList?.contains('pick')) void focusPick(a.select)
  } else if (a.remove !== undefined) removePhoto(a.remove)
  else if (a.toggle !== undefined) photos.value[a.toggle].marked = !photos.value[a.toggle].marked
}

function frameKey(event: KeyboardEvent): void {
  const next = nudgeCrop(frame.value, event.key, { shift: event.shiftKey, alt: event.altKey }, partsRatio(ratio.value, ...natural.value) ?? null)
  if (!next) return
  event.preventDefault()
  frame.value = next
}

// a note is kept as a key so it re-translates when the language changes
const canUndo = computed(() => !!removed.value && note.value?.key === 'develop.removed')
const noteText = (n: DevelopNote): string => (t as (key: string, args?: DevelopNote['args']) => string)(n.key, n.args)

const stop = (): Promise<void> => window.vk.develop.stop()
const openFolder = (): Promise<void> => window.vk.scans.openFolder()

let offProgress: (() => void) | undefined
onMounted(() => {
  void settingsStore.load()
  void loadPresets()
  offProgress = window.vk.develop.onProgress((done, total, waiting) => (progress.value = { done, total, waiting }))
})

// KeepAlive keeps the page when it is left: deactivated (also on unmount) ends the helper and its memory,
// activated (also on the first mount) shows the photo again
onDeactivated(() => {
  shown = false
  window.removeEventListener('keydown', listKeys)
  if (cropping.value) finishCrop()
  flushSave()
  clearTimeout(previewTimer)
  dropDetail()
  void window.vk.develop.close()
})

onActivated(() => {
  shown = true
  window.addEventListener('keydown', listKeys)
  if (current.value?.info?.supported) schedulePreview()
})

onBeforeUnmount(() => {
  offProgress?.()
  window.removeEventListener('keydown', listKeys)
})
</script>

<template>
  <PageFrame :title="t('develop.title')" :subtitle="t('develop.subtitle')">
    <div class="page-grid">
      <div
        v-if="!photos.length" class="empty card" :class="{ over }"
        @dragover.prevent="over = true" @dragleave="over = false" @drop.prevent="drop"
      >
        <Aperture :size="28" />
        <p>{{ t('develop.empty') }}</p>
        <p v-if="error" class="error selectable">{{ error }}</p>
        <p v-if="note" class="dim">{{ noteText(note) }} <button v-if="canUndo" class="btn small ghost" @click="undoRemove"><Undo2 :size="12" /> {{ t('develop.undo') }}</button></p>
        <button class="btn primary" @click="choose"><Images :size="14" /> {{ t('develop.load') }}</button>
      </div>

      <div v-else class="work" @dragover.prevent @drop.prevent="drop">
        <ul class="list card" :aria-label="t('develop.list')">
          <li v-for="(p, i) in photos" :key="p.path" :class="{ on: i === chosen }">
            <!-- own label first, then the file name: "Markieren IMG_1" instead of N times the same name -->
            <input :id="`develop-mark-${i}`" v-model="p.marked" type="checkbox" :aria-label="t('develop.mark')" :aria-labelledby="rowLabel('mark', i)" />
            <!-- aria-current: the open photo is the current one of the list, the button itself is no toggle -->
            <button :id="`develop-photo-${i}`" class="pick" :aria-current="i === chosen ? 'true' : undefined" @click="select(i)">
              <img v-if="p.thumb" :src="p.thumb" alt="" />
              <span v-else class="thumb"><Aperture :size="16" /></span>
              <span :id="`develop-file-${i}`" class="file">{{ name(p.path) }}</span>
            </button>
            <button :id="`develop-remove-${i}`" class="btn small ghost" :aria-label="t('develop.remove')" :aria-labelledby="rowLabel('remove', i)" :disabled="exporting" @click="removePhoto(i)"><Trash2 :size="12" /></button>
          </li>
          <li class="more"><button class="btn small" @click="choose"><Plus :size="12" /> {{ t('develop.more') }}</button></li>
        </ul>

        <div v-if="current" class="view">
          <p v-if="current.error" class="error selectable">{{ t('develop.failed') }}: {{ current.error }}</p>
          <p v-else-if="!current.info" class="dim">{{ t('develop.loading') }}</p>
          <div v-else-if="!current.info.supported" class="card unsupported">
            <b>{{ t('develop.unsupported') }}</b>
            <small class="dim selectable">{{ current.info.reason }}</small>
          </div>
          <template v-else>
            <div class="tools">
              <template v-if="!cropping">
                <button class="btn small" @click="startCrop"><CropIcon :size="12" /> {{ t('develop.crop') }}</button>
                <button class="btn small" :class="{ on: comparing }" @click="toggleCompare"><Columns2 :size="12" /> {{ t('develop.compare') }}</button>
                <span class="dim selectable info">
                  {{ [current.info.camera, current.info.lens, t('develop.photoSize', { w: current.info.width, h: current.info.height })].filter(Boolean).join(' · ') }}
                </span>
              </template>
              <template v-else>
                <label class="inline">
                  {{ t('develop.ratio') }}
                  <select v-model="ratio" class="entry" @change="pickRatio">
                    <option v-for="r in RATIOS" :key="r" :value="r">{{ r === 'free' ? t('develop.ratioFree') : r }}</option>
                  </select>
                </label>
                <button class="btn small" :aria-label="t('develop.turn')" @click="turn"><RotateCw :size="12" /></button>
                <label class="inline">
                  {{ t('develop.straighten') }}
                  <input v-model.number="current.settings.straighten" type="range" min="-45" max="45" step="0.1" />
                  <b>{{ num(current.settings.straighten, 1) }}°</b>
                </label>
                <HintBadge :text="t('develop.cropHint')" />
                <span class="grow" />
                <button class="btn small primary" @click="finishCrop"><Check :size="12" /> {{ t('develop.cropDone') }}</button>
              </template>
            </div>
            <div class="stage" tabindex="-1">
              <CompareSlider
                v-if="comparing && !cropping && beforeUrl && previewUrl" class="shown" :before="beforeUrl" :after="previewUrl"
                :before-label="t('develop.before')" :after-label="t('develop.after')"
              />
              <ZoomPan v-else-if="previewUrl" ref="zoom" :drag="!cropping">
              <div ref="picture" class="picture" :class="{ cropping }" @pointermove="move" @pointerup="endDrag" @pointercancel="endDrag">
                <img :src="previewUrl" alt="" draggable="false" @load="loaded" />
                <div
                  v-if="cropping" class="frame" role="group" tabindex="0" :aria-label="t('develop.frameLabel')" :style="frameStyle"
                  @pointerdown="down($event, 'move')" @keydown="frameKey"
                >
                  <span v-for="h in HANDLES" :key="h" class="handle" :class="h" @pointerdown.stop="down($event, h)" />
                </div>
              </div>
              <template #overlay><img v-if="detailUrl" class="detail" :src="detailUrl" alt="" draggable="false" /></template>
              </ZoomPan>
              <p v-else class="dim">{{ t('develop.loading') }}</p>
            </div>
          </template>
        </div>
      </div>

      <p v-if="photos.length && note && !exporting" class="dim">{{ noteText(note) }} <button v-if="canUndo" class="btn small ghost" @click="undoRemove"><Undo2 :size="12" /> {{ t('develop.undo') }}</button></p>
      <div v-if="photos.length" class="send">
        <template v-if="exporting">
          <span class="dim">{{ progress.waiting ? t('develop.waiting') : t('develop.exporting', { done: progress.done, total: progress.total }) }}</span>
          <span class="grow" />
          <button class="btn" @click="stop"><Square :size="11" /> {{ t('develop.stop') }}</button>
        </template>
        <template v-else>
          <span v-if="error" class="error selectable">{{ error }}</span>
          <details v-if="exportError" class="failures selectable">
            <summary class="error">{{ exportError.saved || exportError.failed[0]?.name ? t(exportError.stopped ? 'develop.exportStopped' : 'develop.exportPartial', { saved: exportError.saved, failed: exportError.failed.length }) : exportError.failed[0]?.error }}</summary>
            <ul v-if="exportError.saved || exportError.failed[0]?.name"><li v-for="f in exportError.failed" :key="f.name + f.error">{{ f.name ? `${f.name}: ` : '' }}{{ f.error }}</li></ul>
          </details>
          <span v-else-if="exported.length" class="dim">{{ t('develop.done', { n: exported.length }) }}</span>
          <span v-else-if="!error" class="dim">{{ t('develop.ready', { n: exportable.length }) }}</span>
          <span class="grow" />
          <button v-if="exported.length" class="btn" @click="openFolder"><FolderOpen :size="14" /> {{ t('scans.openFolder') }}</button>
          <button class="btn primary" :disabled="!exportable.length" @click="exportPhotos">
            <Aperture :size="14" /> {{ marked.length ? t('develop.exportMarked', { n: exportable.length }) : t('develop.exportAll', { n: exportable.length }) }}
          </button>
          <button class="btn" :disabled="!exportable.length" @click="goOn('restore')"><WandSparkles :size="14" /> {{ t('develop.toRestore') }}</button>
          <button class="btn" :disabled="!exportable.length" @click="goOn('enhance')"><Sparkles :size="14" /> {{ t('develop.toEnhance') }}</button>
        </template>
      </div>
    </div>

    <template #panel>
      <div class="fields">
        <template v-if="current?.info?.supported">
          <div class="buttons">
            <button class="btn small" @click="auto"><Sparkles :size="12" /> {{ t('develop.auto') }}</button>
            <HintBadge :text="t('develop.autoHint')" />
            <button class="btn small" @click="reset"><RotateCcw :size="12" /> {{ t('develop.reset') }}</button>
            <HintBadge :text="t('develop.resetHint')" />
          </div>

          <DevelopControls v-model="current.settings" :can="current.info.can" :defaults="current.info.defaults" />

          <div class="field">
            <span>{{ t('develop.presets') }} <HintBadge :text="t('develop.presetsHint')" /></span>
            <div class="row">
              <select v-model="presetChoice" class="entry" :aria-label="t('develop.presetNone')">
                <option value="">{{ t('develop.presetNone') }}</option>
                <option v-for="n in Object.keys(presets)" :key="n" :value="n">{{ n }}</option>
              </select>
              <button class="btn small" :disabled="!presetChoice" @click="applyPreset">{{ t('develop.presetApply') }}</button>
              <button class="btn small ghost" :aria-label="t('develop.presetRemove')" :disabled="!presetChoice" @click="removePreset"><Trash2 :size="12" /></button>
            </div>
            <div class="row">
              <input v-model="newPreset" class="entry" type="text" maxlength="60" spellcheck="false" :placeholder="t('develop.presetName')" :aria-label="t('develop.presetName')" @keyup.enter="savePreset" />
              <button class="btn small" :disabled="!newPreset.trim()" @click="savePreset">{{ t('develop.presetSave') }}</button>
            </div>
          </div>

          <div v-if="photos.length > 1" class="field">
            <span>{{ t('develop.apply') }} <HintBadge :text="t('develop.applyHint')" /></span>
            <label class="check"><input v-model="withGeometry" type="checkbox" /> {{ t('develop.withGeometry') }}</label>
            <button class="btn small" :disabled="!others.length || exporting" @click="applyToOthers">
              {{ marked.length ? t('develop.applyMarked', { n: others.length }) : t('develop.applyAll', { n: others.length }) }}
            </button>
          </div>
        </template>

        <div v-if="photos.length" class="field">
          <span>{{ t('develop.exportTitle') }}</span>
          <label class="check"><input v-model="format" type="radio" value="jpeg" /> {{ t('develop.jpeg') }}</label>
          <label class="check"><input v-model="format" type="radio" value="tiff16" /> {{ t('develop.tiff16') }}</label>
        </div>

        <div class="field">
          <span>{{ t('develop.folder') }} <HintBadge :text="t('develop.folderHint')" /></span>
          <code class="selectable">{{ folder }}</code>
          <RouterLink to="/settings" class="dim">{{ t('scans.changeFolder') }}</RouterLink>
        </div>
      </div>
    </template>
  </PageFrame>
</template>

<style scoped>
.empty {
  display: grid;
  place-items: center;
  gap: 10px;
  min-height: 320px;
  border: 2px dashed var(--line);
  text-align: center;
}

.empty.over {
  border-color: var(--accent);
}

.work {
  display: grid;
  grid-template-columns: 220px 1fr;
  gap: 12px;
  min-height: 0;
}

.list {
  display: grid;
  align-content: start;
  gap: 4px;
  max-height: 70vh;
  margin: 0;
  padding: 6px;
  overflow: auto;
  list-style: none;
}

.list li {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 8px;
  align-items: center;
  padding: 4px;
  border-radius: var(--radius-s);
}

.list .pick {
  display: grid;
  grid-template-columns: 40px 1fr;
  gap: 8px;
  align-items: center;
  min-width: 0;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.list .pick:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.list li.on {
  background: var(--accent-soft);
}

.list li.more {
  display: block;
}

.list img,
.thumb {
  width: 40px;
  height: 40px;
  border-radius: 4px;
  object-fit: cover;
}

.thumb {
  display: grid;
  place-items: center;
  background: var(--bg);
  color: var(--text-dim);
}

.file {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.view {
  display: grid;
  gap: 8px;
  align-content: start;
  min-width: 0;
}

.tools {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  min-height: 30px;
}

.inline {
  display: flex;
  gap: 6px;
  align-items: center;
}

.inline b {
  min-width: 42px;
  font-weight: 500;
  color: var(--text-dim);
}

.info {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.btn.on {
  border-color: var(--accent);
  color: var(--accent);
}

.unsupported {
  display: grid;
  gap: 6px;
}

.stage {
  display: grid;
  outline: none; /* tabindex -1: a click takes the focus off the page, so the list keys leave the picture alone */
  place-items: center;
  padding: 18px;
  border-radius: var(--radius-m);
  background: var(--bg);
}

.shown {
  width: 100%;
  max-width: 100%;
}

.picture {
  position: relative;
  line-height: 0;
  user-select: none;
  touch-action: none;
}

.detail {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.picture.cropping {
  overflow: hidden;
}

.picture img {
  max-width: 100%;
  max-height: 68vh;
  user-select: none;
}

.frame:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.failures ul {
  margin: 4px 0 0;
  padding-left: 18px;
}

/* the frame darkens everything around it with its shadow; the picture box cuts the shadow off at its edges */
.frame {
  position: absolute;
  border: 1px solid #fff;
  box-shadow: 0 0 0 9999px rgb(0 0 0 / 50%);
  cursor: move;
}

.handle {
  position: absolute;
  width: 14px;
  height: 14px;
  border: 2px solid #fff;
  border-radius: 2px;
  background: rgb(0 0 0 / 45%);
}

.handle.nw {
  top: 0;
  left: 0;
  cursor: nwse-resize;
}

.handle.ne {
  top: 0;
  right: 0;
  cursor: nesw-resize;
}

.handle.sw {
  bottom: 0;
  left: 0;
  cursor: nesw-resize;
}

.handle.se {
  right: 0;
  bottom: 0;
  cursor: nwse-resize;
}

.send {
  display: flex;
  gap: 8px;
  align-items: center;
}

.grow {
  flex: 1;
}

.fields,
.field {
  display: grid;
  gap: 8px;
}

.fields {
  gap: 20px;
}

.field > span {
  display: flex;
  align-items: center;
  gap: 6px;
}

.buttons,
.row {
  display: flex;
  gap: 6px;
  align-items: center;
}

.row {
  flex-wrap: wrap;
}

/* the preset list and name get a row of their own, so names and the placeholder show in full in every language */
.row .entry {
  flex: 1 1 100%;
  min-width: 10em;
}

.check {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}

code {
  overflow-wrap: anywhere;
}
</style>
