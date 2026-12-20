import { describe, expect, it } from 'vitest'
import { IC_74LS90, type State74LS90 } from '../src/ics/74LS90'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

function readBCD(outputs: Readonly<Record<number, LogicLevel>>): number {
  return (
    (outputs[12] === '1' ? 1 : 0) |
    (outputs[9] === '1' ? 2 : 0) |
    (outputs[8] === '1' ? 4 : 0) |
    (outputs[11] === '1' ? 8 : 0)
  )
}

function stepBCD(state: State74LS90): { state: State74LS90; value: number } {
  // Simulate QA connected to CLKB (standard BCD wiring)
  const base = { 2: '0', 3: '0', 6: '0', 7: '0' } as const
  const hi = IC_74LS90.evaluate({ ...base, 14: '1', 1: state.mod2 === 1 ? '1' : '0' }, state, { timeNs: 0 })
  const lo = IC_74LS90.evaluate({ ...base, 14: '0', 1: hi.outputs[12] }, hi.nextState!, { timeNs: 10 })
  const syncB = IC_74LS90.evaluate({ ...base, 14: '0', 1: lo.outputs[12] }, lo.nextState!, { timeNs: 20 })
  return { state: syncB.nextState!, value: readBCD(syncB.outputs) }
}

describe('74LS90 Decade (BCD) Ripple Counter', () => {
  it('passes the standard ICDef contract check and uses non-standard VCC=5, GND=10', () => {
    verifyICDefinition(IC_74LS90)
    expect(IC_74LS90.pins.find((p) => p.pin === 5)?.role).toBe('VCC')
    expect(IC_74LS90.pins.find((p) => p.pin === 10)?.role).toBe('GND')
  })

  it('counts BCD 0..9 and wraps to 0 when QA drives CLKB', () => {
    let state = IC_74LS90.createState!()
    for (let expected = 1; expected <= 9; expected++) {
      const next = stepBCD(state)
      state = next.state
      expect(next.value).toBe(expected)
    }
    const wrapped = stepBCD(state)
    expect(wrapped.value).toBe(0)
  })

  it('supports async set-to-9 (R9 overrides R0) and reset-to-0', () => {
    let state = IC_74LS90.createState!()
    const set9 = IC_74LS90.evaluate({ 1: '0', 14: '0', 2: '1', 3: '1', 6: 'W1', 7: '1' }, state, { timeNs: 0 })
    expect(readBCD(set9.outputs)).toBe(9)

    const clr0 = IC_74LS90.evaluate({ 1: '0', 14: '0', 2: 'W1', 3: '1', 6: '0', 7: '1' }, set9.nextState!, { timeNs: 10 })
    expect(readBCD(clr0.outputs)).toBe(0)

    const bad = IC_74LS90.evaluate({ 1: '0', 14: '0', 2: '0', 3: '0', 6: 'Z', 7: '1' }, clr0.nextState!, { timeNs: 20 })
    expect(bad.outputs[12]).toBe('X')
    expect(bad.outputs[11]).toBe('X')
  })
})
