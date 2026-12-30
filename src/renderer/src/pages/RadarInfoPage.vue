<!-- SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0 · Copyright (C) 2026 Oliver Schmidt -->
<script setup lang="ts">
// A radar model's info, alone in its window (like the large view of History): what the stage means, what the model
// is, where it lies and what a check found, with the buttons to check or import it. Esc closes it.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ExternalLink, X } from '@lucide/vue'
import type { RadarAction, RadarModel, RadarReportInput } from '@shared/api'
import { canImport, checkResult, checkable, formatWord, importEntry, infoFacts, licenceWord, meaningText, reportInput, refreshedModel, sourceKind, sourceLink, sourceNote, stageBadge } from '../util/model_radar_ui'
import { dateTime, num, t } from '../i18n'

const model = ref<RadarModel>()
const about = ref<string>()
const loading = ref(false)
const size = ref<{ bytes: number; kind: 'repo' | 'files' }>()

const close = (): void => window.close()
const act = async (type: RadarAction['type'], id: string): Promise<void> => {
  try {
    await window.vk.radar.act({ type, id })
    if (type === 'import') window.close() // the import runs in the main window
  } catch { /* the main window did not take it: the window stays open */ }
}
const onKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') close() }

// the description of the model card is fetched when the window opens (the main process keeps it)
const same = (m: RadarModel): boolean => !!model.value && (model.value.original ?? model.value.lead).id === (m.original ?? m.lead).id
async function loadAbout(m: RadarModel): Promise<void> {
  about.value = undefined
  loading.value = true
  try {
    const a = await window.vk.radar.about((m.original ?? m.lead).id)
    if (same(m)) about.value = a
  } catch { /* no description: the section stays away */ }
  if (same(m)) loading.value = false
}
// the size is fetched the same way; a failure shows no row
async function loadSize(m: RadarModel): Promise<void> {
  size.value = undefined
  try {
    const s = await window.vk.radar.size((m.original ?? m.lead).id)
    if (same(m)) size.value = s
  } catch { /* no size: the row stays away */ }
}
// the description belongs to the model, not to its stage: read only when another model comes in
watch(() => model.value && (model.value.original ?? model.value.lead).id, () => {
  const m = model.value
  if (m) { document.title = m.name; void loadAbout(m); void loadSize(m) }
}, { immediate: true })

// a check in the main window changes the stored entries: the window shows the new result (the main process keeps the
// description, so reading it again costs no download)
let stopChanged: (() => void) | undefined
onMounted(async () => {
  model.value = await window.vk.radar.infoPayload()
  window.addEventListener('keydown', onKey)
  stopChanged = window.vk.radar.onChanged((status) => {
    if (!model.value) return
    const next = refreshedModel(model.value, status.entries)
    // only a real change (a check's result) replaces it: another model's result leaves this window as it is
    if (JSON.stringify(next.entries) !== JSON.stringify(model.value.entries)) model.value = next
  })
})
onBeforeUnmount(() => { window.removeEventListener('keydown', onKey); stopChanged?.() })

const badge = computed(() => (model.value ? stageBadge(model.value.stage) : undefined))
const facts = computed(() => (model.value ? infoFacts(model.value) : []))
const result = computed(() => (model.value ? checkResult(model.value) : []))
const toCheck = computed(() => (model.value ? checkable(model.value) : undefined))
const toImport = computed(() => (model.value && canImport(model.value) ? importEntry(model.value) : undefined))
const mean = computed(() => (model.value ? meaningText(model.value, t) : ''))
const factValue = (f: (typeof facts.value)[number]): string =>
  f.key === 'family' && f.value === 'none' ? t('models.radar.info.familyNone')
    : f.key === 'format' ? formatText(f.value)
      : f.key === 'access' ? t(`models.radar.info.access.${f.value as 'gated' | 'free'}`)
        : f.key === 'found' ? dateTime(Date.parse(f.value), { dateStyle: 'medium' }) : f.key === 'licence' ? licenceWord(f.value, t) : f.value
// the word plus the raw library tag as the preview shows it ("Einzeldatei (diffusion-single-file)"); `other` shows only the tag
const formatText = (code: string): string => {
  const lib = model.value && (model.value.original ?? model.value.lead).library
  return code === 'other' ? (lib ?? formatWord(code, t)) : lib ? `${formatWord(code, t)} (${lib})` : formatWord(code, t)
}
// the size row follows the format row, or the family row when there is no format
const sizeAfter = computed(() => (facts.value.some((f) => f.key === 'format') ? 'format' : 'family'))
const sizeText = computed(() => (size.value ? t(`models.radar.info.size.${size.value.kind}`, { gb: num(size.value.bytes / 1e9, 1) }) : ''))

// "runs / does not run for me": the text shown is the one main builds; it opens the GitHub page only on the button
const RESULTS = ['runs', 'fails'] as const
const RUNNERS = [['vulkara', 'VulKara'], ['comfyui', 'ComfyUI'], ['mflux', 'mflux']] as const
const reporting = ref(false)
const pick = ref<{ result?: RadarReportInput['result']; runner?: RadarReportInput['runner'] }>({})
const secs = ref<number | string>('')
const note = ref('')
const issueText = ref<string>()
const ready = computed(() => !!pick.value.result && !!pick.value.runner)
// the form opens below the button: the focus goes to its first choice, and back to the button when it closes
const form = ref<HTMLElement>()
const reportButton = ref<HTMLButtonElement>()
watch(reporting, async (open) => {
  await nextTick()
  if (open) form.value?.querySelector<HTMLButtonElement>('.grid button')?.focus()
  else reportButton.value?.focus()
})
const input = computed((): RadarReportInput | undefined => {
  if (!model.value) return undefined
  return reportInput(model.value.lead.id, pick.value, secs.value, note.value)
})
watch([input, reporting], async ([i, open]) => {
  issueText.value = undefined
  if (!i || !open) return
  try {
    const text = await window.vk.radar.report(i, false)
    if (input.value === i) issueText.value = text
  } catch { /* no text: the button still tells main again */ }
}, { immediate: true })
const sendReport = async (): Promise<void> => {
  if (!input.value || !ready.value) return
  try { await window.vk.radar.report(input.value, true); reporting.value = false } catch { /* the page did not open: the form stays */ }
}
</script>

<template>
  <div class="info">
    <div class="drag" />
    <template v-if="model">
      <header class="head">
        <h2>{{ model.name }}</h2>
        <span class="radar-tag" :class="badge?.tone">{{ t(badge!.key) }}</span>
        <button class="btn close" @click="close"><X :size="14" /> {{ t('models.radar.info.close') }}</button>
      </header>
      <div class="body">
        <section class="card box">
          <strong>{{ t('models.radar.info.meaningTitle') }}</strong>
          <span class="dim">{{ mean }}</span>
        </section>
        <section v-if="about || loading" class="part">
          <strong>{{ t('models.radar.info.aboutTitle') }}</strong>
          <span v-if="about" class="dim selectable">{{ about }}</span>
          <span v-else class="dim">{{ t('models.radar.info.loading') }}</span>
        </section>
        <dl v-if="facts.length" class="facts">
          <template v-for="f in facts" :key="f.key">
            <dt class="dim">{{ t(`models.radar.info.facts.${f.key}`) }}</dt>
            <dd class="selectable">{{ factValue(f) }}</dd>
            <template v-if="size && f.key === sizeAfter">
              <dt class="dim">{{ t('models.radar.info.facts.size') }}</dt>
              <dd class="selectable">
                {{ sizeText }}
                <div v-if="size.kind === 'repo'" class="dim small">{{ t('models.radar.info.size.repoHint') }}</div>
              </dd>
            </template>
          </template>
        </dl>
        <section class="part">
          <strong>{{ t('models.radar.info.whereTitle') }}</strong>
          <div v-for="s in model.sources" :key="s.id" class="card source">
            <span><strong>{{ t(`models.radar.info.kind.${sourceKind(s, model.original)}`) }}</strong> · <span class="mono dim selectable">{{ s.ref ?? s.title }}</span></span>
            <span class="dim">{{ t(`models.radar.info.note.${sourceNote(s, model.original)}`) }}</span>
            <a v-if="sourceLink(s)" :href="sourceLink(s)!.url" target="_blank" rel="noopener" class="open">{{ t(`models.radar.info.link.${sourceLink(s)!.site}`) }} <ExternalLink :size="12" /></a>
          </div>
          <span v-if="model.copies" class="dim">{{ t('models.radar.info.copies', { n: model.copies }) }}</span>
        </section>
        <section v-if="result.length" class="card box">
          <strong>{{ t('models.radar.info.resultTitle') }}</strong>
          <span v-for="(r, i) in result" :key="i" class="dim selectable">{{ 'gb' in r ? t('models.radar.info.download', { gb: r.gb }) : r.reason }}</span>
        </section>
        <div class="buttons">
          <button ref="reportButton" class="btn" @click="reporting = true">{{ t('models.radar.info.report.button') }}</button>
        </div>
        <section v-if="reporting" ref="form" class="card form">
          <strong>{{ t('models.radar.info.report.title') }}</strong>
          <span class="dim small">{{ t('models.radar.info.report.explain') }}</span>
          <div class="grid">
            <span class="dim">{{ t('models.radar.info.report.result') }}</span>
            <div role="group" :aria-label="t('models.radar.info.report.result')" class="toggles">
              <button v-for="r in RESULTS" :key="r" class="btn" :class="{ primary: pick.result === r }" :aria-pressed="pick.result === r" @click="pick = { ...pick, result: r }">{{ t(`models.radar.info.report.${r}`) }}</button>
            </div>
            <span class="dim">{{ t('models.radar.info.report.runner') }}</span>
            <div role="group" :aria-label="t('models.radar.info.report.runner')" class="toggles">
              <button v-for="[id, label] in RUNNERS" :key="id" class="btn" :class="{ primary: pick.runner === id }" :aria-pressed="pick.runner === id" @click="pick = { ...pick, runner: id }">{{ label }}</button>
            </div>
            <label class="dim" for="rp-secs">{{ t('models.radar.info.report.seconds') }}</label>
            <div class="toggles">
              <input id="rp-secs" v-model="secs" class="secs" type="number" min="0">
              <span class="dim">{{ t('models.radar.info.report.secondsUnit') }}</span>
            </div>
            <label class="dim" for="rp-note">{{ t('models.radar.info.report.note') }}</label>
            <input id="rp-note" v-model="note" type="text" maxlength="300" :placeholder="t('models.radar.info.report.notePlaceholder')">
          </div>
          <template v-if="issueText">
            <span class="dim small">{{ t('models.radar.info.report.preview') }}</span>
            <pre class="issue selectable" aria-live="polite">{{ issueText }}</pre>
          </template>
          <div class="buttons">
            <button class="btn" @click="reporting = false">{{ t('models.radar.info.report.cancel') }}</button>
            <button class="btn primary" :aria-disabled="!ready" :aria-describedby="ready ? undefined : 'rp-need'" @click="void sendReport()">{{ t('models.radar.info.report.open') }}</button>
          </div>
          <span v-if="!ready" id="rp-need" class="dim small need">{{ t('models.radar.info.report.needChoice') }}</span>
        </section>
        <div v-if="toCheck || toImport" class="buttons">
          <button v-if="toCheck" class="btn" @click="void act('check', toCheck.id)">{{ t('models.radar.check') }}</button>
          <button v-if="toImport" class="btn primary" @click="void act('import', toImport.id)">{{ t('models.radar.info.importButton') }}</button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.info {
  position: relative;
  height: 100%;
  overflow-y: auto;
  background: var(--bg);
  color: var(--text);
}

/* the window is moved at its upper edge */
.drag {
  position: absolute;
  inset: 0 0 auto 0;
  height: 36px;
  -webkit-app-region: drag;
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 44px 22px 12px;
}

.head h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 650;
}

.close {
  margin-left: auto;
  -webkit-app-region: no-drag;
}

.body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 4px 22px 22px;
}

.part,
.box {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.box {
  padding: 12px 14px;
}

.source {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 12px;
  padding: 10px 12px;
}

.mono {
  font-family: var(--mono);
  font-size: 12px;
}

.facts {
  display: grid;
  grid-template-columns: 160px 1fr;
  gap: 6px 14px;
  margin: 0;
  font-size: 13px;
}

.facts dd {
  margin: 0;
}

.small {
  font-size: 12px;
}

.open {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: var(--accent);
}

.form {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
}

.form .grid {
  display: grid;
  grid-template-columns: 120px 1fr;
  gap: 10px 12px;
  align-items: center;
  font-size: 13px;
}

.toggles {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.secs {
  width: 90px;
}

.issue {
  margin: 0;
  padding: 10px 12px;
  background: var(--bg);
  border-radius: 6px;
  font-family: var(--mono);
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.need {
  text-align: right;
}

.radar-tag {
  padding: 3px 10px;
  border-radius: 999px;
  font-weight: 600;
}
</style>
