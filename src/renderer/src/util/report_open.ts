// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
// The report dialog, one for the whole app (App.vue shows it): the header button, a failed job, Logs and About open it.

import { shallowRef } from 'vue'
import type { LogSession, ReportRequest } from '@shared/api'

/** Open with the job it is for (if any), undefined while closed. */
export const reportOpen = shallowRef<{ jobId?: string }>()
export const openReport = (jobId?: string): void => { reportOpen.value = { jobId } }
export const closeReport = (): void => { reportOpen.value = undefined }

/** The session to preselect: for a job the newest one that started at or before it; else the newest with errors
 *  before this session (a problem made you restart), else the newest. */
export function pickSession(sessions: LogSession[], jobStart?: number): string {
  const before = jobStart === undefined ? [] : sessions.filter((s) => s.start <= jobStart)
  const forJob = before.reduce<LogSession | undefined>((a, s) => (!a || s.start > a.start ? s : a), undefined)
  return (forJob ?? sessions.find((s) => !s.current && s.errors) ?? sessions[0])?.id ?? ''
}

/** The request as a plain object: IPC cannot clone a Vue proxy (a request kept in a ref is one). */
export const plainRequest = (r: ReportRequest): ReportRequest =>
  ({ session: r.session, description: r.description, steps: r.steps, ...(r.jobId ? { jobId: r.jobId } : {}) })
