import { describe, expect, it } from 'vitest'
import { IC_74LS76, type State74LS76 } from '../src/ics/74LS76'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

function negEdge1(state: State74LS76, j: LogicLevel, k: LogicLevel) {
  const base: Record<number, LogicLevel> = { 2: '1', 3: '1', 4: j, 16: k, 6: '0', 7: '1', 8: '1', 9: '0', 12: '0' }
  const hi = IC_74LS76.evaluate({ ...base, 1: '1' }, state, { timeNs: 0 })
  return IC_74LS76.evaluate({ ...base, 1: '0' }, hi.nextState!, { timeNs: 10 })
}

describe('74LS76 Dual JK Flip-Flop with Preset & Clear', () => {
  it('passes the standard ICDef contract check and uses non-standard VCC=5, GND=13', () => {
    verifyICDefinition(IC_74LS76)
    expect(IC_74LS76.pins.find((p) => p.pin === 5)?.role).toBe('VCC')
    expect(IC_74LS76.pins.find((p) => p.pin === 13)?.role).toBe('GND')
  })

  it('supports JK Set, Hold, Toggle, Reset on negative edge', () => {
    let state = IC_74LS76.createState!()
    let res = negEdge1(state, 'W1', 'W0')
    expect(res.outputs[15]).toBe('1')
    expect(res.outputs[14]).toBe('0')

    res = negEdge1(res.nextState!, '0', '0')
    expect(res.outputs[15]).toBe('1')

    res = negEdge1(res.nextState!, '1', '1')
    expect(res.outputs[15]).toBe('0')
    expect(res.outputs[14]).toBe('1')

    res = negEdge1(res.nextState!, '1', '0')
    expect(res.outputs[15]).toBe('1')

    res = negEdge1(res.nextState!, '0', '1')
    expect(res.outputs[15]).toBe('0')
  })

  it('handles async PRE̅, CLR̅, both-LOW (Q=Q̅=1), and Z/X inputs', () => {
    const state = IC_74LS76.createState!()
    const res = IC_74LS76.evaluate(
      { 1: '0', 2: '0', 3: '1', 4: 'Z', 16: 'Z', 6: '0', 7: '0', 8: '0', 9: 'Z', 12: 'X' },
      state,
      { timeNs: 0 },
    )
    expect(res.outputs[15]).toBe('1')
    expect(res.outputs[14]).toBe('0')
    expect(res.outputs[11]).toBe('1')
    expect(res.outputs[10]).toBe('1')

    const clr = IC_74LS76.evaluate(
      { 1: '0', 2: '1', 3: '0', 4: '0', 16: '0', 6: '0', 7: 'Z', 8: '1', 9: '0', 12: '0' },
      res.nextState!,
      { timeNs: 10 },
    )
    expect(clr.outputs[15]).toBe('0')
    expect(clr.outputs[14]).toBe('1')
    expect(clr.outputs[11]).toBe('X')
    expect(clr.outputs[10]).toBe('X')
  })
})
