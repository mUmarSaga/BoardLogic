import { describe, expect, it } from 'vitest'
import { IC_74LS112, type State74LS112 } from '../src/ics/74LS112'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

function negEdge1(state: State74LS112, j: LogicLevel, k: LogicLevel) {
  const base: Record<number, LogicLevel> = { 2: k, 3: j, 4: '1', 15: '1', 10: '1', 11: '0', 12: '0', 13: '0', 14: '1' }
  const hi = IC_74LS112.evaluate({ ...base, 1: '1' }, state, { timeNs: 0 })
  return IC_74LS112.evaluate({ ...base, 1: '0' }, hi.nextState!, { timeNs: 10 })
}

describe('74LS112 Dual JK Negative-Edge Flip-Flop', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS112)
  })

  it('supports JK Set, Hold, Toggle, Reset on negative edge', () => {
    let state = IC_74LS112.createState!()
    let res = negEdge1(state, 'W1', 'W0')
    expect(res.outputs[5]).toBe('1')
    expect(res.outputs[6]).toBe('0')

    res = negEdge1(res.nextState!, '0', '0')
    expect(res.outputs[5]).toBe('1')

    res = negEdge1(res.nextState!, '1', '1')
    expect(res.outputs[5]).toBe('0')
    expect(res.outputs[6]).toBe('1')

    res = negEdge1(res.nextState!, '1', '0')
    expect(res.outputs[5]).toBe('1')

    res = negEdge1(res.nextState!, '0', '1')
    expect(res.outputs[5]).toBe('0')
  })

  it('handles async PRE̅, CLR̅, both-LOW (Q=Q̅=1), and Z/X inputs', () => {
    const state = IC_74LS112.createState!()
    const res = IC_74LS112.evaluate(
      { 1: '0', 2: 'Z', 3: 'Z', 4: '0', 15: '1', 10: '0', 11: 'X', 12: 'Z', 13: '0', 14: '0' },
      state,
      { timeNs: 0 },
    )
    expect(res.outputs[5]).toBe('1')
    expect(res.outputs[6]).toBe('0')
    expect(res.outputs[9]).toBe('1')
    expect(res.outputs[7]).toBe('1')

    const clr = IC_74LS112.evaluate(
      { 1: '0', 2: '0', 3: '0', 4: '1', 15: '0', 10: '1', 11: '0', 12: '0', 13: '0', 14: 'Z' },
      res.nextState!,
      { timeNs: 10 },
    )
    expect(clr.outputs[5]).toBe('0')
    expect(clr.outputs[6]).toBe('1')
    expect(clr.outputs[9]).toBe('X')
    expect(clr.outputs[7]).toBe('X')
  })
})
