// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useAssetsStore } from './assets'
import type { ImportJob, ImportRequest } from '@shared/api'
import { locale } from '../i18n'
import { settleUpdates } from '../util/model_radar_ui'

export const useImportsStore = defineStore('imports', () => {
  const jobs = ref<ImportJob[]>([])
  const open = computed(() => jobs.value.filter((j) => j.state === 'waiting' || j.state === 'running'))

  let started = false
  async function start(): Promise<void> {
    if (started) return
    started = true
    const assets = useAssetsStore()
    window.vk.imports.onChange((list) => { jobs.value = list })
    window.vk.assets.onChange(() => void assets.refresh())
    jobs.value = await window.vk.imports.list()
    // titles follow the app language (the main process words them on each read), but it sends no change for a language switch
    watch(locale, async () => { jobs.value = await window.vk.imports.list() })
  }

  const add = (request: ImportRequest, title: string): Promise<string> => window.vk.imports.add(request, title)
  const cancel = (id: string): Promise<void> => window.vk.imports.cancel(id)
  const clearFinished = (): Promise<void> => window.vk.imports.clearFinished()
  /** the newest import of this source, to show its state where it was started */
  const of = (request: ImportRequest): ImportJob | undefined =>
    jobs.value.findLast((j) => j.request.source === request.source && j.request.ref === request.ref && j.request.file === request.file)

  // model updates (Models page, Updates tab), kept here so that leaving the tab or page loses none: import id -> the
  // old model's folder and the version installed. Once an update finished, that version is turned down for the old
  // model, and the old model waits in `removals` until the Updates tab offers to remove it (never earlier).
  const updates = ref<Record<string, { asset: string; ref: string }>>({})
  const removals = ref<string[]>([])
  watch(jobs, (list) => {
    const { offer, over } = settleUpdates(updates.value, list)
    for (const id of over) delete updates.value[id]
    for (const { asset, ref: version } of offer) {
      void window.vk.modelUpdates.dismiss(asset, version)
      removals.value.push(asset)
    }
  })

  return { jobs, open, start, add, cancel, clearFinished, of, updates, removals }
})
