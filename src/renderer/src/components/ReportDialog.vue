<!-- SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0 · Copyright (C) 2026 Oliver Schmidt -->
<script setup lang="ts">
// Report a problem: the user describes it (and the steps), picks the session log and, when opened for a failed job,
// keeps that job in the report. The main process gathers and redacts everything (report_context.ts, log_redact.ts);
// the dialog shows every line, then saves it to Downloads, copies it or opens a prefilled GitHub issue. The app sends
// nothing. Opened from anywhere through util/report_open.ts.
import { computed, onMounted, ref } from 'vue'
import { ArrowLeft, Check, Copy, Download, ExternalLink, TriangleAlert, X } from '@lucide/vue'
import HintBadge from './HintBadge.vue'
import { cleanError } from '../stores/runtimes'
import { useAssetsStore } from '../stores/assets'
import { useQueueStore } from '../stores/queue'
import { jobLabel } from '../util/labels'
import { jobFacts, pageName } from '../util/format'
import { pickSession, plainRequest } from '../util/report_open'
import { dateTime, t, todayOrDate } from '../i18n'
import { issueLog, reportBody, reportFile } from '@shared/report'
import type { LogReport, LogSession, ReportRequest } from '@shared/api'

const props = defineProps<{ jobId?: string }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const descriptionBox = ref<HTMLTextAreaElement>()
const sessions = ref<LogSession[]>()
const chosen = ref('')
const description = ref('')
const steps = ref('')
// the failed job it was opened for; gone from the queue meanwhile: no job block
const job = useQueueStore().jobs.find((q) => q.job.id === props.jobId)
const withJob = ref(true)
const assets = useAssetsStore()
const report = ref<LogReport>()
// exactly what the shown report was made from: main saves and opens only that
const shownFor = ref<ReportRequest>()
// what was hidden, in the app's language (the report itself stays English for the issue)
const CATEGORIES = ['paths', 'files', 'names', 'prompts', 'tokens', 'links', 'emails', 'addresses', 'ids'] as const
const summaryText = computed(() => {
  const counts = report.value?.counts ?? {}
  const parts = CATEGORIES.filter((c) => (counts[c] ?? 0) > 0).map((c) => t(`app.report.counts.${c}`, { n: counts[c] }))
  return parts.length ? t('app.report.hidden', { list: parts.join(', ') }) : t('app.report.nothingFound')
})
const loading = ref(false)
// a save, copy or GitHub action running: the footer waits (a double click would open two tabs or save twice)
const busy = ref(false)
const error = ref('')
const done = ref<'' | 'copied' | 'issue' | 'saved'>('')
const savedName = ref('')

const two = (n: number): string => String(n).padStart(2, '0')
const day = (ts: number): string => dateTime(ts, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const clock = (ts: number): string => { const d = new Date(ts); return `${two(d.getHours())}:${two(d.getMinutes())}` }
function span(s: LogSession): string {
  if (!s.end || s.end - s.start < 60_000) return clock(s.start)
  const min = Math.round((s.end - s.start) / 60_000)
  const length = min < 60 ? t('app.report.minutes', { min }) : t('app.report.hoursMinutes', { h: Math.floor(min / 60), min: two(min % 60) })
  return t('app.report.span', { start: clock(s.start), end: clock(s.end), length })
}

// Copy: the whole report, for anywhere; Open on GitHub: only the log, the issue page holds the rest
const forCopy = computed(() => (report.value ? reportBody(report.value.parts) : undefined))
const forIssue = computed(() => (report.value ? issueLog(report.value.parts) : undefined))
const dropped = computed(() => Math.max(forCopy.value?.dropped ?? 0, forIssue.value?.dropped ?? 0))
const fullText = computed(() => (report.value ? reportFile(report.value.parts) : ''))

onMounted(async () => {
  dialog.value?.showModal()
  descriptionBox.value?.focus()
  try {
    sessions.value = await window.vk.report.sessions()
    chosen.value = pickSession(sessions.value, job ? job.startedAt ?? job.addedAt : undefined)
  } catch (err) {
    error.value = cleanError(err)
  }
})

async function show(): Promise<void> {
  if (!chosen.value) return
  loading.value = true
  error.value = ''
  const input: ReportRequest = { session: chosen.value, description: description.value, steps: steps.value }
  if (job && withJob.value) input.jobId = job.job.id
  try {
    report.value = await window.vk.report.session(plainRequest(input))
    shownFor.value = input
  } catch (err) {
    error.value = cleanError(err)
  } finally {
    loading.value = false
  }
}

/** One footer action at a time; a stale error goes once it worked, a refusal (clipboard, main) shows. */
async function act(what: 'saved' | 'copied' | 'issue', run: (input: ReportRequest) => Promise<void>): Promise<void> {
  if (busy.value || !shownFor.value || !report.value) return
  busy.value = true
  try {
    await run(plainRequest(shownFor.value))
    done.value = what
    error.value = ''
  } catch (err) {
    error.value = cleanError(err)
  } finally {
    busy.value = false
  }
}
const save = (): Promise<void> => act('saved', async (input) => { savedName.value = (await window.vk.report.save(input)).name })
const copy = (): Promise<void> => act('copied', () => navigator.clipboard.writeText(forCopy.value?.text ?? ''))
// copied first: the issue opens with the log on the clipboard
const openIssue = (): Promise<void> => act('issue', async (input) => {
  await navigator.clipboard.writeText(forIssue.value?.text ?? '')
  await window.vk.report.openIssue(input)
})

// back to the description: what changes there needs "Show report" again before it is saved or sent
function back(): void {
  report.value = undefined
  shownFor.value = undefined
  done.value = ''
  error.value = ''
}

const close = (): void => emit('close')
</script>

<template>
  <!-- @close: Escape may close a modal dialog without a cancel event -->
  <dialog ref="dialog" class="report" :aria-label="t('app.report.title')" @cancel.prevent="close" @close="close">
    <div class="inner">
      <header>
        <h2 class="grow">{{ t('app.report.title') }}</h2>
        <button class="btn small ghost" :aria-label="t('common.close')" @click="close"><X :size="14" /></button>
      </header>

      <template v-if="!report">
        <p class="dim">{{ t('app.report.intro') }}</p>
        <label class="field">
          <span>{{ t('app.report.description') }}</span>
          <textarea ref="descriptionBox" v-model="description" class="entry text" rows="4" />
        </label>
        <label class="field">
          <span>{{ t('app.report.steps') }} <i class="dim">{{ t('app.report.optional') }}</i></span>
          <textarea v-model="steps" class="entry text" rows="3" />
        </label>

        <template v-if="job">
          <h3>{{ t('app.report.job') }}</h3>
          <label class="job" :class="{ on: withJob }">
            <input v-model="withJob" type="checkbox" :aria-label="t('app.report.includeJob')" />
            <span class="when">
              <span>
                <b>{{ job.job.label ? jobLabel(job.job.label) : pageName(job.job.page) }} · {{ assets.titleOf(job.job.modelDir) }}</b>
                <template v-if="job.finishedAt"> · {{ t('app.report.failedAt', { time: todayOrDate(job.finishedAt) }) }}</template>
              </span>
              <span class="dim cut">{{ jobFacts(job) }}<template v-if="job.error"> · {{ t('app.report.jobError', { error: job.error }) }}</template></span>
            </span>
          </label>
        </template>

        <h3>
          {{ t('app.report.log') }}
          <HintBadge start :text="t('app.report.choose')" :more="t('app.report.chooseHint')" />
        </h3>
        <p v-if="sessions && !sessions.length" class="dim">{{ t('app.report.noSessions') }}</p>
        <div v-else-if="sessions" class="list" role="radiogroup" :aria-label="t('app.report.session')">
          <label v-for="s in sessions" :key="s.id" class="session" :class="{ on: chosen === s.id }">
            <input v-model="chosen" type="radio" name="session" :value="s.id" />
            <span class="when">
              <b>{{ day(s.start) }}</b>
              <span class="dim">{{ span(s) }} · {{ t('app.report.lines', { n: s.lines }) }}</span>
            </span>
            <span v-if="s.current" class="tag">{{ t('app.report.thisSession') }}</span>
            <span v-if="s.errors" class="tag warn"><TriangleAlert :size="12" /> {{ t('app.report.errorLines', { n: s.errors }) }}</span>
          </label>
        </div>
        <p class="dim small">{{ t('app.report.always') }}</p>
        <p v-if="error" class="error selectable">{{ error }}</p>
        <footer>
          <button class="btn" @click="close">{{ t('common.cancel') }}</button>
          <button class="btn primary" :disabled="!chosen || loading" @click="show">{{ loading ? t('app.report.preparing') : t('app.report.showReport') }}</button>
        </footer>
      </template>

      <template v-else>
        <p class="summary">
          <b>{{ summaryText }}</b>
          <HintBadge start :text="t('app.report.hiddenHint')" />
          <span class="dim">{{ t('app.report.readFirst') }}</span>
        </p>
        <textarea class="entry log" readonly spellcheck="false" :value="fullText" :aria-label="t('app.report.reportLabel')" />
        <p v-if="dropped" class="dim">
          {{ t('app.report.dropped', { n: dropped }) }}
        </p>
        <p v-if="done === 'saved'" class="ok selectable"><Check :size="13" /> {{ t('app.report.savedDone', { name: savedName }) }}</p>
        <p v-else-if="done === 'copied'" class="ok"><Check :size="13" /> {{ t('app.report.copiedDone') }}</p>
        <p v-else-if="done === 'issue'" class="ok"><Check :size="13" /> {{ t('app.report.issueDone') }}</p>
        <p v-if="error" class="error selectable">{{ error }}</p>
        <footer>
          <button class="btn ghost" :disabled="busy" @click="back"><ArrowLeft :size="14" /> {{ t('app.report.back') }}</button>
          <span class="grow" />
          <button class="btn" :disabled="busy" @click="save"><Download :size="14" /> {{ t('app.report.save') }}</button>
          <button class="btn" :disabled="busy" @click="copy"><Copy :size="14" /> {{ t('app.report.copy') }}</button>
          <button class="btn primary" :disabled="busy" @click="openIssue"><ExternalLink :size="14" /> {{ t('app.report.openIssue') }}</button>
        </footer>
        <p class="dim small">{{ t('app.report.explain') }}</p>
      </template>
    </div>
  </dialog>
</template>

<style scoped>
.report {
  width: min(820px, calc(100vw - 80px));
  padding: 0;
  border: 1px solid var(--line);
  border-radius: var(--radius-l);
  background: var(--bg);
  color: var(--text);
  box-shadow: var(--shadow);
}

.report::backdrop {
  background: rgba(0, 0, 0, 0.45);
}

.inner {
  display: grid;
  gap: 12px;
  padding: 18px 20px;
}

header,
footer {
  display: flex;
  align-items: center;
  gap: 10px;
}

footer {
  justify-content: flex-end;
}

h2 {
  margin: 0;
  font-size: 16px;
}

p {
  margin: 0;
}

.grow {
  flex: 1;
  min-width: 0;
}

.list {
  display: grid;
  gap: 4px;
  max-height: min(220px, 28vh);
  overflow: auto;
}

.session {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-s);
  background: var(--surface);
  cursor: pointer;
}

.session.on {
  border-color: var(--accent);
}

.session input {
  accent-color: var(--accent);
}

.when {
  display: grid;
  flex: 1;
  min-width: 0;
}

.when .dim {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
  padding: 2px 7px;
  border-radius: 10px;
  background: var(--surface-3);
  font-size: 11.5px;
}

.tag.warn {
  color: var(--danger);
}

.summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

h3 {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: 13px;
}

.text {
  height: auto;
  padding: 6px 8px;
  resize: vertical;
}

.small {
  font-size: 12px;
}

.job {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-s);
  background: var(--surface);
  font-size: 12px;
  cursor: pointer;
}

.job.on {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.job input {
  accent-color: var(--accent);
}

.cut {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.log {
  height: min(440px, 52vh);
  padding: 8px 10px;
  resize: none;
  font: 11.5px/1.5 var(--mono);
  white-space: pre;
  overflow: auto;
  user-select: text;
}

.ok {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--accent);
}
</style>
