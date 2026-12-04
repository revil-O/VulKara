<!-- SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0 · Copyright (C) 2026 Oliver Schmidt -->
<script setup lang="ts">
// A radar model's info, alone in its window (like the large view of History): what the stage means, what the model
// is, where it lies and what a check found, with the buttons to check or import it. Esc closes it.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { X } from '@lucide/vue'
import type { RadarAction, RadarModel } from '@shared/api'
import { canImport, checkResult, checkable, importEntry, infoFacts, licenceWord, refreshedModel, sourceKind, sourceNote, stageBadge } from '../util/model_radar_ui'
import { dateTime, t } from '../i18n'

const model = ref<RadarModel>()
const about = ref<string>()
const loading = ref(false)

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
// the description belongs to the model, not to its stage: read only when another model comes in
watch(() => model.value && (model.value.original ?? model.value.lead).id, () => {
  const m = model.value
  if (m) { document.title = m.name; void loadAbout(m) }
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
const factValue = (f: (typeof facts.value)[number]): string =>
  f.key === 'access' ? t(`models.radar.info.access.${f.value as 'gated' | 'free'}`)
    : f.key === 'found' ? dateTime(Date.parse(f.value), { dateStyle: 'medium' }) : f.key === 'licence' ? licenceWord(f.value, t) : f.value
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
          <span class="dim">{{ t(`models.radar.info.meaning.${model.stage}`) }}</span>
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
          </template>
        </dl>
        <section class="part">
          <strong>{{ t('models.radar.info.whereTitle') }}</strong>
          <div v-for="s in model.sources" :key="s.id" class="card source">
            <span><strong>{{ t(`models.radar.info.kind.${sourceKind(s, model.original)}`) }}</strong> · <span class="mono dim selectable">{{ s.ref ?? s.title }}</span></span>
            <span class="dim">{{ t(`models.radar.info.note.${sourceNote(s, model.original)}`) }}</span>
          </div>
          <span v-if="model.copies" class="dim">{{ t('models.radar.info.copies', { n: model.copies }) }}</span>
        </section>
        <section v-if="result.length" class="card box">
          <strong>{{ t('models.radar.info.resultTitle') }}</strong>
          <span v-for="(r, i) in result" :key="i" class="dim selectable">{{ 'gb' in r ? t('models.radar.info.download', { gb: r.gb }) : r.reason }}</span>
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

.buttons {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.radar-tag {
  padding: 3px 10px;
  border-radius: 999px;
  font-weight: 600;
}
</style>
