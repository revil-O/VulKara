<!-- SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0 · Copyright (C) 2026 Oliver Schmidt -->
<script setup lang="ts">
// The Updates tab: installed models with a newer version at their source; the new one is installed beside the old.
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'
import { Download, EyeOff, RefreshCw } from '@lucide/vue'
import type { ModelUpdateItem, ModelUpdatesStatus } from '@shared/api'
import { useAssetsStore } from '../stores/assets'
import { useImportsStore } from '../stores/imports'
import { cleanError } from '../stores/runtimes'
import { useSettingsStore } from '../stores/settings'
import { freeName, groupUpdates, isUpdating, showUpdatesHint } from '../util/model_radar_ui'
import { dateTime, t } from '../i18n'

const emit = defineEmits<{ settings: [] }>()
const assets = useAssetsStore()
const imports = useImportsStore()
const settings = useSettingsStore()
const status = ref<ModelUpdatesStatus>()
const busy = ref('')
const error = ref('')

const groups = computed(() => groupUpdates(status.value?.items ?? [], status.value?.dismissed ?? []))

async function load(): Promise<void> {
  await settings.load()
  status.value = await window.vk.modelUpdates.status()
}
onMounted(() => void load())
onActivated(() => void load())
const stop = window.vk.modelUpdates.onChanged((s) => { status.value = s })
onBeforeUnmount(stop)

async function run(key: string, work: () => Promise<void>): Promise<void> {
  busy.value = key
  error.value = ''
  try {
    await work()
  } catch (err) {
    error.value = cleanError(err)
  }
  busy.value = ''
}

const checkNow = (): Promise<void> => run('*', async () => { status.value = await window.vk.modelUpdates.check() })
const dismiss = (i: ModelUpdateItem): Promise<void> =>
  run(i.asset, async () => { status.value = await window.vk.modelUpdates.dismiss(i.asset, i.newer!.ref) })

/** Installs the newer version beside the old one; afterwards the old one may be removed. */
function update(i: ModelUpdateItem): Promise<void> {
  return run(i.asset, async () => {
    await imports.start()
    const name = freeName(i.name, i.newer!.date, assets.all.map((a) => a.title))
    imports.updates[await imports.add({ ...i.request!, name }, name)] = { asset: i.asset, ref: i.newer!.ref }
  })
}

// finished updates wait in the imports store: the removal is offered only while this tab is shown (the kept-alive
// Models page keeps it mounted on other pages), else the next time it is
let shown = true
function takeRemovals(): void {
  if (shown) for (const folder of imports.removals.splice(0)) void offerRemoval(folder)
}
watch(() => imports.removals.length, takeRemovals, { immediate: true })
onDeactivated(() => { shown = false })
onActivated(() => { shown = true; takeRemovals() })

async function offerRemoval(folder: string): Promise<void> {
  await assets.refresh()
  const old = assets.all.find((a) => a.folder === folder)
  if (!old || !(await window.vk.dialog.ask(t('models.updates.removeOld', { name: old.title }), t('common.remove'), t('common.cancel')))) return
  await run(folder, async () => { await window.vk.assets.remove(old.id); await assets.refresh() })
}
</script>

<template>
  <div v-if="showUpdatesHint(settings.values.modelUpdatesHintSeen)" class="hint card">
    <strong>{{ t('models.updates.hintTitle') }}</strong>
    <p class="dim">{{ t('models.updates.hint') }}</p>
    <div class="actions">
      <a href="#" @click.prevent="emit('settings')">{{ t('models.updates.hintSetting') }}</a>
      <button class="btn small" @click="settings.set('modelUpdatesHintSeen', true)">{{ t('models.updates.hintOk') }}</button>
    </div>
  </div>
  <p class="intro-line">
    <button class="btn small ghost" :disabled="!!busy" @click="checkNow">
      <RefreshCw :size="12" /> {{ busy === '*' ? t('models.updates.checking') : t('models.updates.checkNow') }}
    </button>
  </p>
  <p v-if="status?.checkedAt" class="dim">{{ t('models.updates.lastChecked', { date: dateTime(status.checkedAt, { dateStyle: 'medium' }) }) }}</p>
  <p v-if="status?.error" class="error selectable">{{ status.error }}</p>
  <p v-if="error" class="error selectable">{{ error }}</p>
  <p v-if="status && !groups.open.length" class="dim">{{ t('models.updates.empty') }}</p>
  <div v-if="groups.open.length" class="list card">
    <div v-for="i in groups.open" :key="i.asset" class="update-row">
      <div class="grow">
        <strong>{{ i.name }}</strong>
        <p class="dim">{{ t('models.updates.newer', { name: i.newer!.name, date: i.newer!.date }) }}</p>
      </div>
      <button class="btn small primary" :disabled="!!busy || isUpdating(imports.updates, i.asset)" @click="update(i)">
        <Download :size="12" /> {{ busy === i.asset || isUpdating(imports.updates, i.asset) ? t('models.updates.updating') : t('models.updates.update') }}
      </button>
      <button class="btn small ghost" :disabled="!!busy" @click="dismiss(i)"><EyeOff :size="12" /> {{ t('models.updates.dismiss') }}</button>
    </div>
  </div>
  <details v-if="groups.unchecked.length" class="unchecked">
    <summary>{{ t('models.updates.notChecked', { count: groups.unchecked.length }) }}</summary>
    <p class="dim">{{ t('models.updates.notCheckedHint') }}</p>
    <ul>
      <li v-for="i in groups.unchecked" :key="i.asset">{{ i.name }}</li>
    </ul>
  </details>
</template>

<style scoped>
.hint {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 16px;
  margin-bottom: 12px;
}

.actions {
  display: flex;
  align-items: center;
  gap: 16px;
}

.update-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px 10px 16px;
  border-top: 1px solid var(--line);
}

.update-row:first-child {
  border-top: 0;
}

.grow {
  flex: 1;
  min-width: 0;
}

.unchecked {
  margin-top: 12px;
}
</style>
