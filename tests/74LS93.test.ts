import { describe, expect, it } from 'vitest'
import { IC_74LS93, type State74LS93 } from '../src/ics/74LS93'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

function readVal(outputs: Readonly<Record<number, LogicLevel>>): number {
  return (
    (outputs[12] === '1' ? 1 : 0) |
    (outputs[9] === '1' ? 2 : 0) |
    (outputs[8] === '1' ? 4 : 0) |
    (outputs[11] === '1' ? 8 : 0)
  )
}

function stepBin(state: State74LS93): { state: State74LS93; value: number } {
  const base = { 2: '0', 3: '0' } as const
  const hi = IC_74LS93.evaluate({ ...base, 14: '1', 1: state.mod2 === 1 ? '1' : '0' }, state, { timeNs: 0 })
  const lo = IC_74LS93.evaluate({ ...base, 14: '0', 1: hi.outputs[12] }, hi.nextState!, { timeNs: 10 })
  const syncB = IC_74LS93.evaluate({ ...base, 14: '0', 1: lo.outputs[12] }, lo.nextState!, { timeNs: 20 })
  return { state: syncB.nextState!, value: readVal(syncB.outputs) }
}

describe('74LS93 4-Bit Binary Ripple Counter', () => {
  it('passes the standard ICDef contract check and uses non-standard VCC=5, GND=10', () => {
    verifyICDefinition(IC_74LS93)
    expect(IC_74LS93.pins.find((p) => p.pin === 5)?.role).toBe('VCC')
    expect(IC_74LS93.pins.find((p) => p.pin === 10)?.role).toBe('GND')
  })

  it('counts binary 0..15 and wraps to 0 when QA drives CLKB', () => {
    let state = IC_74LS93.createState!()
    for (let expected = 1; expected <= 15; expected++) {
      const next = stepBin(state)
      state = next.state
      expect(next.value).toBe(expected)
    }
    expect(stepBin(state).value).toBe(0)
  })

  it('resets asynchronously when both R0(1) and R0(2) are HIGH and propagates X', () => {
    let state = IC_74LS93.createState!()
    state = stepBin(state).state
    state = stepBin(state).state
    const clr = IC_74LS93.evaluate({ 1: '0', 14: '0', 2: 'W1', 3: '1' }, state, { timeNs: 30 })
    expect(readVal(clr.outputs)).toBe(0)

    const bad = IC_74LS93.evaluate({ 1: '0', 14: '0', 2: 'X', 3: '1' }, clr.nextState!, { timeNs: 40 })
    expect(bad.outputs[12]).toBe('X')
    expect(bad.outputs[11]).toBe('X')
  })
})
