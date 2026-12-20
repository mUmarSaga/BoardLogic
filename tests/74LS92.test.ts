import { describe, expect, it } from 'vitest'
import { IC_74LS92, type State74LS92 } from '../src/ics/74LS92'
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

function stepDiv12(state: State74LS92): { state: State74LS92; value: number } {
  const base = { 6: '0', 7: '0' } as const
  const hi = IC_74LS92.evaluate({ ...base, 14: '1', 1: state.mod2 === 1 ? '1' : '0' }, state, { timeNs: 0 })
  const lo = IC_74LS92.evaluate({ ...base, 14: '0', 1: hi.outputs[12] }, hi.nextState!, { timeNs: 10 })
  const syncB = IC_74LS92.evaluate({ ...base, 14: '0', 1: lo.outputs[12] }, lo.nextState!, { timeNs: 20 })
  return { state: syncB.nextState!, value: readVal(syncB.outputs) }
}

describe('74LS92 Divide-by-12 Ripple Counter', () => {
  it('passes the standard ICDef contract check and uses non-standard VCC=5, GND=10', () => {
    verifyICDefinition(IC_74LS92)
    expect(IC_74LS92.pins.find((p) => p.pin === 5)?.role).toBe('VCC')
    expect(IC_74LS92.pins.find((p) => p.pin === 10)?.role).toBe('GND')
  })

  it('follows the authentic TI divide-by-12 sequence and wraps to 0', () => {
    let state = IC_74LS92.createState!()
    const expected = [1, 2, 3, 4, 5, 8, 9, 10, 11, 12, 13, 0]
    for (const val of expected) {
      const next = stepDiv12(state)
      state = next.state
      expect(next.value).toBe(val)
    }
  })

  it('resets asynchronously when both R0(1) and R0(2) are HIGH and propagates X', () => {
    let state = IC_74LS92.createState!()
    state = stepDiv12(state).state
    state = stepDiv12(state).state
    const clr = IC_74LS92.evaluate({ 1: '0', 14: '0', 6: 'W1', 7: '1' }, state, { timeNs: 30 })
    expect(readVal(clr.outputs)).toBe(0)

    const bad = IC_74LS92.evaluate({ 1: '0', 14: '0', 6: 'Z', 7: '1' }, clr.nextState!, { timeNs: 40 })
    expect(bad.outputs[12]).toBe('X')
    expect(bad.outputs[11]).toBe('X')
  })
})
