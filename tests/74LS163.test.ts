import { describe, expect, it } from 'vitest'
import { IC_74LS163, type State74LS163 } from '../src/ics/74LS163'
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

function pulseClk(state: State74LS163, base: Record<number, LogicLevel>) {
  const low = IC_74LS163.evaluate({ ...base, 2: '0' }, state, { timeNs: 0 })
  return IC_74LS163.evaluate({ ...base, 2: '1' }, low.nextState!, { timeNs: 10 })
}

describe('74LS163 4-Bit Synchronous Binary Counter (Sync Clear)', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS163)
  })

  it('counts 0..15 and wraps to 0 with RCO asserted only at 15 when ENT=1', () => {
    let state = IC_74LS163.createState!()
    const base: Record<number, LogicLevel> = { 1: '1', 3: '0', 4: '0', 5: '0', 6: '0', 7: '1', 9: '1', 10: '1' }

    for (let expected = 1; expected <= 15; expected++) {
      const res = pulseClk(state, base)
      state = res.nextState!
      expect(readCount(res.outputs)).toBe(expected)
      expect(res.outputs[15]).toBe(expected === 15 ? '1' : '0')
    }

    const wrapped = pulseClk(state, base)
    expect(readCount(wrapped.outputs)).toBe(0)
    expect(wrapped.outputs[15]).toBe('0')
  })

  it('clears synchronously (only on positive CLK edge) and overrides LOAD̅', () => {
    let state = IC_74LS163.createState!()
    const loaded = pulseClk(state, { 1: '1', 3: 'W1', 4: 'W0', 5: 'W1', 6: 'W1', 7: '0', 9: '0', 10: '0' })
    expect(readCount(loaded.outputs)).toBe(13)

    const noEdge = IC_74LS163.evaluate({ 1: '0', 2: '1', 3: '1', 4: '1', 5: '1', 6: '1', 7: '1', 9: '0', 10: '1' }, loaded.nextState!, { timeNs: 20 })
    expect(readCount(noEdge.outputs)).toBe(13)

    const cleared = pulseClk(noEdge.nextState!, { 1: '0', 3: '1', 4: '1', 5: '1', 6: '1', 7: '1', 9: '0', 10: '1' })
    expect(readCount(cleared.outputs)).toBe(0)
    expect(cleared.outputs[15]).toBe('0')

    const bad = pulseClk(cleared.nextState!, { 1: 'X', 3: '0', 4: '0', 5: '0', 6: '0', 7: '1', 9: '1', 10: '1' })
    expect(bad.outputs[14]).toBe('X')
    expect(bad.outputs[15]).toBe('X')
  })
})
