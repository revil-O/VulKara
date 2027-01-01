import { describe, expect, it } from 'vitest'
import { stepIndex } from './viewer_step'

describe('stepIndex', () => {
  it('moves by one inside the list', () => {
    expect(stepIndex(1, 1, 3)).toBe(2)
    expect(stepIndex(1, -1, 3)).toBe(0)
  })
  it('stays put at the ends (no picture change, so no zoom reset)', () => {
    expect(stepIndex(0, -1, 3)).toBeUndefined()
    expect(stepIndex(2, 1, 3)).toBeUndefined()
    expect(stepIndex(0, 1, 0)).toBeUndefined()
  })
})
