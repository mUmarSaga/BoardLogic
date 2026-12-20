import { describe, expect, it } from 'vitest'
import { IC_74LS160, type State74LS160 } from '../src/ics/74LS160'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

function readCount(outputs: Readonly<Record<number, LogicLevel>>): number {
  return (
    (outputs[14] === '1' ? 1 : 0) |
    (outputs[13] === '1' ? 2 : 0) |
    (outputs[12] === '1' ? 4 : 0) |
    (outputs[11] === '1' ? 8 : 0)
  )
}

function pulseClk(state: State74LS160, base: Record<number, LogicLevel>) {
  const low = IC_74LS160.evaluate({ ...base, 2: '0' }, state, { timeNs: 0 })
  return IC_74LS160.evaluate({ ...base, 2: '1' }, low.nextState!, { timeNs: 10 })
}

describe('74LS160 Synchronous Decade Counter (Async Clear)', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS160)
  })

  it('counts 0..9 and wraps to 0 with RCO asserted only at 9 when ENT=1', () => {
    let state = IC_74LS160.createState!()
    const base: Record<number, LogicLevel> = { 1: '1', 3: '0', 4: '0', 5: '0', 6: '0', 7: '1', 9: '1', 10: '1' }

    for (let expected = 1; expected <= 9; expected++) {
      const res = pulseClk(state, base)
      state = res.nextState!
      expect(readCount(res.outputs)).toBe(expected)
      expect(res.outputs[15]).toBe(expected === 9 ? '1' : '0')
    }

    const wrapped = pulseClk(state, base)
    expect(readCount(wrapped.outputs)).toBe(0)
    expect(wrapped.outputs[15]).toBe('0')
  })

  it('supports sync parallel load, async clear, and Z/X handling', () => {
    let state = IC_74LS160.createState!()
    const loaded = pulseClk(state, { 1: '1', 3: 'W1', 4: 'W0', 5: 'W0', 6: 'W1', 7: '0', 9: '0', 10: '0' })
    expect(readCount(loaded.outputs)).toBe(9)

    const clr = IC_74LS160.evaluate({ 1: '0', 2: '1', 3: 'Z', 4: '0', 5: '0', 6: '0', 7: '0', 9: 'Z', 10: '1' }, loaded.nextState!, { timeNs: 20 })
    expect(readCount(clr.outputs)).toBe(0)

    const bad = pulseClk(clr.nextState!, { 1: '1', 3: 'X', 4: '0', 5: '0', 6: '0', 7: '1', 9: '0', 10: '1' })
    expect(bad.outputs[14]).toBe('X')
    expect(bad.outputs[15]).toBe('X')
  })
})
