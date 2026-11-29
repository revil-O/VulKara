<!-- SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0 · Copyright (C) 2026 Oliver Schmidt -->
<script setup lang="ts">
// The sliders of the Develop page, grouped (light, colour, noise and sharpness, lens). Only what the photo offers is
// shown (controlsFor); an optional value left unset shows the photo's own default (the camera's), so a slider that
// was never moved keeps following the camera.
import { computed } from 'vue'
import SliderRow from './SliderRow.vue'
import HintBadge from './HintBadge.vue'
import { num, t, type PlainKey } from '../i18n'
import { controlsFor, shown, type Can, type Control, type Group } from '../util/develop_ui'
import type { DevelopSettings } from '@shared/develop'

const settings = defineModel<DevelopSettings>({ required: true })
const props = defineProps<{ can: Can; defaults: Record<string, unknown> }>()

const GROUPS: { group: Group; title: PlainKey }[] = [
  { group: 'light', title: 'develop.light' },
  { group: 'colour', title: 'develop.colour' },
  { group: 'detail', title: 'develop.detail' },
  { group: 'lens', title: 'develop.lens' },
]
// the setting "detail" would clash with the group's key, so its text is detailAmount
const LABEL: Record<Control['key'], PlainKey> = {
  exposure: 'develop.exposure', contrast: 'develop.contrast', highlights: 'develop.highlights', shadows: 'develop.shadows',
  highlightRecovery: 'develop.highlightRecovery', temperature: 'develop.temperature', tint: 'develop.tint',
  vibrance: 'develop.vibrance', saturation: 'develop.saturation', noiseLuminance: 'develop.noiseLuminance',
  noiseColor: 'develop.noiseColor', sharpness: 'develop.sharpness', detail: 'develop.detailAmount', moire: 'develop.moire',
  lensCorrection: 'develop.lensCorrection',
}
const HINT: Partial<Record<Control['key'], PlainKey>> = {
  temperature: 'develop.temperatureHint', highlightRecovery: 'develop.highlightRecoveryHint', lensCorrection: 'develop.lensCorrectionHint',
}

const groups = computed(() => {
  const list = controlsFor(props.can, props.defaults)
  return GROUPS.map((g) => ({ ...g, controls: list.filter((c) => c.group === g.group) })).filter((g) => g.controls.length)
})

const fallback = (key: string): number | undefined => (typeof props.defaults[key] === 'number' ? (props.defaults[key] as number) : undefined)
const checked = (key: string): boolean => (settings.value as unknown as Record<string, unknown>)[key] as boolean | undefined ?? props.defaults[key] === true
function toggle(key: 'lensCorrection' | 'highlightRecovery', on: boolean): void {
  settings.value[key] = on
}
</script>

<template>
  <div v-for="g in groups" :key="g.group" class="field">
    <span>{{ t(g.title) }}</span>
    <template v-for="c in g.controls" :key="c.key">
      <SliderRow
        v-if="c.kind === 'slider'" v-model="settings[c.key]" :label="t(LABEL[c.key])" :min="c.min" :max="c.max" :step="c.step"
        :format="(v) => shown(c.key, v, num)" :fallback="fallback(c.key) ?? 0" :hint="HINT[c.key] ? t(HINT[c.key]!) : undefined"
      />
      <label v-else class="check">
        <input type="checkbox" :checked="checked(c.key)" @change="toggle(c.key, ($event.target as HTMLInputElement).checked)" />
        {{ t(LABEL[c.key]) }}
        <HintBadge v-if="HINT[c.key]" :text="t(HINT[c.key]!)" />
      </label>
    </template>
  </div>
</template>

<style scoped>
.field {
  display: grid;
  gap: 8px;
}

.check {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}
</style>
