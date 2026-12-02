<!-- SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0 · Copyright (C) 2026 Oliver Schmidt -->
<script setup lang="ts">
// The Radar tab: newly published models the weekly look found, with the stage VulKara gives each one.
import { computed, onActivated, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, RefreshCw, Search } from '@lucide/vue'
import { useRouter } from 'vue-router'
import HintBadge from './HintBadge.vue'
import type { ImportInfo, RadarEntry, RadarModel, RadarStatus } from '@shared/api'
import { useAssetsStore } from '../stores/assets'
import { cleanError } from '../stores/runtimes'
import { plain, useSettingsStore } from '../stores/settings'
import { canCheck, canImport, checkable, findEntry, groupRadar, importEntry, radarInstalled, radarResult, factLine, stageBadge } from '../util/model_radar_ui'
import { dateTime, t } from '../i18n'

// an entry the info window asked to check: runs once the list is loaded, then the page is told
const props = defineProps<{ autoCheck?: string }>()
const emit = defineEmits<{ checked: [] }>()
const router = useRouter()
const assets = useAssetsStore()
const settings = useSettingsStore()
const status = ref<RadarStatus>()
const busy = ref(false)
const checking = ref('')
const error = ref('')
/** a check that failed on the way (not a verdict): shown on its card */
const failed = ref<{ id: string; text: string }>()

const models = computed(() => groupRadar(status.value?.entries ?? []))
const STAGES = ['A', 'B', 'C', 'guess', 'D', 'E', 'unknown'] as const

async function load(): Promise<void> {
  await settings.load()
  status.value = await window.vk.radar.status()
}
onMounted(() => void load())
onActivated(() => void load())
const stop = window.vk.radar.onChanged((s) => { status.value = s })
onBeforeUnmount(stop)

async function run<T>(work: () => Promise<T>): Promise<T | undefined> {
  error.value = ''
  try {
    return await work()
  } catch (err) {
    error.value = cleanError(err)
    return undefined
  }
}

/** The user's import: the Add tab with the maker's repository filled in (ModelsPage reads `hf`). */
const openImport = (m: RadarModel): void => void router.push({ path: '/models', query: { hf: importEntry(m)!.ref! } })

const showInfo = (m: RadarModel): void => void window.vk.radar.info(plain(m))

async function enable(): Promise<void> {
  await settings.set('modelRadar', true)
  await refresh()
}

async function refresh(): Promise<void> {
  busy.value = true
  status.value = (await run(() => window.vk.radar.check(true))) ?? status.value
  busy.value = false
}

/** The user's check: a dry run of the import (a few small requests), kept as stage C or E. */
async function check(e: RadarEntry): Promise<void> {
  checking.value = e.id
  error.value = ''
  failed.value = undefined
  let outcome: ImportInfo | Error
  try {
    outcome = await window.vk.imports.inspect({ source: 'hf', ref: e.ref! })
  } catch (err) {
    outcome = err instanceof Error ? err : new Error(String(err))
  }
  const result = radarResult(outcome)
  if ('error' in result) failed.value = { id: e.id, text: t('models.radar.checkFailed', { error: result.error }) }
  else status.value = (await run(() => window.vk.radar.setResult(e.id, result))) ?? status.value
  checking.value = ''
}

watch(() => props.autoCheck, async (id) => {
  if (!id) return
  await load()
  if (!settings.values.modelRadar) return emit('checked') // radar off: no check, but the request is used up
  const e = status.value && findEntry(groupRadar(status.value.entries), id)
  if (e && canCheck(e)) await check(e)
  emit('checked')
}, { immediate: true })
</script>

<template>
  <div v-if="!settings.values.modelRadar" class="empty card">
    <strong>{{ t('models.radar.off') }}</strong>
    <p class="dim">{{ t('models.radar.offText') }}</p>
    <button class="btn primary" @click="enable"><Check :size="14" /> {{ t('models.radar.enable') }}</button>
  </div>
  <template v-else>
    <section class="card explain">
      <div class="top">
        <div class="lead">
          <strong>{{ t('models.radar.headline') }} <HintBadge start :text="t('models.radar.introHint')" /></strong>
          <span class="dim">{{ t('models.radar.explain') }}</span>
        </div>
        <div class="when">
          <span v-if="status?.checkedAt ?? status?.attemptedAt" class="dim">{{ t(status.checkedAt ? 'models.radar.lastChecked' : 'models.radar.lastAttempt', { date: dateTime((status.checkedAt ?? status.attemptedAt)!, { dateStyle: 'medium' }) }) }}</span>
          <button class="btn small" :disabled="busy" @click="refresh"><RefreshCw :size="12" /> {{ t('models.radar.refresh') }}</button>
        </div>
      </div>
      <ol class="steps">
        <li v-for="n in ([1, 2, 3] as const)" :key="n"><strong>{{ t(`models.radar.step${n}.title`) }}</strong><br><span class="dim">{{ t(`models.radar.step${n}.text`) }}</span></li>
      </ol>
      <div class="legend">
        <span v-for="s in STAGES" :key="s" class="radar-tag" :class="stageBadge(s).tone">{{ t(stageBadge(s).key) }}</span>
      </div>
    </section>
    <p v-if="status?.stopped === 'rate' || status?.stopped === 'offline'" class="dim">{{ t(`models.radar.stopped.${status.stopped}`) }}</p>
    <p v-if="error" class="error selectable">{{ error }}</p>
    <p v-if="status && !status.entries.length" class="dim">{{ t('models.radar.empty') }}</p>
    <div class="rows">
      <article v-for="m in models" :key="m.key" class="card radar-row">
        <div class="grow">
          <div class="name">
            <button class="link" @click="showInfo(m)"><strong>{{ m.name }}</strong></button>
            <span class="radar-tag" :class="stageBadge(m.stage).tone">{{ t(stageBadge(m.stage).key) }}</span>
            <span v-if="m.entries.some((e) => radarInstalled(e, assets.all))" class="installed"><Check :size="14" /> {{ t('models.radar.installed') }}</span>
          </div>
          <span>{{ t(`models.radar.info.meaning.${m.stage}`) }}</span>
          <span class="dim facts">{{ factLine(m, t) }}</span>
          <p v-if="failed && failed.id === checkable(m)?.id" class="error selectable">{{ failed.text }}</p>
        </div>
        <div class="actions">
          <button class="btn small" @click="showInfo(m)">{{ t('models.radar.infos') }}</button>
          <button v-if="checkable(m)" class="btn small" :disabled="!!checking" @click="check(checkable(m)!)">
            <Search :size="12" /> {{ checking === checkable(m)!.id ? t('models.radar.checking') : t('models.radar.check') }}
          </button>
          <button v-if="canImport(m)" class="btn small primary" @click="openImport(m)">{{ t('models.radar.info.importButton') }}</button>
        </div>
      </article>
    </div>
  </template>
</template>

<style scoped>
.empty {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: 16px;
}

.explain {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  margin-bottom: 12px;
}

.top {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-start;
  justify-content: space-between;
}

.lead {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 640px;
}

.when {
  display: flex;
  gap: 10px;
  align-items: center;
}

.steps {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 10px;
}

.steps li {
  background: var(--surface-2);
  border-radius: 10px;
  padding: 10px 12px;
}

.legend,
.rows {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.rows {
  flex-direction: column;
  gap: 10px;
}

.radar-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 16px;
  padding: 14px 16px;
}

.grow {
  flex: 999 1 420px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.facts {
  font-size: 13px;
}

.link {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
  text-align: left;
}
.link:hover {
  text-decoration: underline;
}
.name {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.radar-tag {
  padding: 2px 9px;
  border-radius: 9px;
}

.installed {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--ok);
  font-size: 13px;
  white-space: nowrap;
}
</style>
