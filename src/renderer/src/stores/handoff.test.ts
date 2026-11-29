// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Copyright (C) 2026 Oliver Schmidt
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useHandoffStore } from './handoff'
import { handoffFor } from '../util/develop_ui'

describe('what the Develop page hands on', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('Enhance takes the batch once and the handoff is empty afterwards', () => {
    const h = useHandoffStore()
    h.send('enhance', handoffFor('enhance', ['/a.jpg', '/b.jpg']))
    expect(h.take('enhance')).toEqual({ batch: ['/a.jpg', '/b.jpg'] })
    expect(h.take('enhance')).toBeUndefined()
  })

  it('Restore also exports its results, Enhance has no such option', () => {
    expect(handoffFor('restore', ['/a.jpg'])).toEqual({ batch: ['/a.jpg'], exportBatch: true })
    expect('exportBatch' in handoffFor('enhance', ['/a.jpg'])).toBe(false)
  })
})
