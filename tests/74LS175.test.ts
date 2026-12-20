import { describe, expect, it } from 'vitest'
import { IC_74LS175 } from '../src/ics/74LS175'
import { verifyICDefinition } from './icContract.helper'

describe('74LS175 Quad D-Type Flip-Flop with Complementary Outputs', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS175)
  })

  it('latches 4 bits with Q and Q̅ on positive edge and clears asynchronously', () => {
    let state = IC_74LS175.createState!()
    const base = { 1: '1', 4: 'W1', 5: '0', 12: '1', 13: 'W0' } as const
    const lo = IC_74LS175.evaluate({ ...base, 9: '0' }, state, { timeNs: 0 })
    const hi = IC_74LS175.evaluate({ ...base, 9: '1' }, lo.nextState!, { timeNs: 10 })
    expect(hi.outputs[2]).toBe('1')
    expect(hi.outputs[3]).toBe('0')
    expect(hi.outputs[7]).toBe('0')
    expect(hi.outputs[6]).toBe('1')
    expect(hi.outputs[10]).toBe('1')
    expect(hi.outputs[11]).toBe('0')
    expect(hi.outputs[15]).toBe('0')
    expect(hi.outputs[14]).toBe('1')

    const clr = IC_74LS175.evaluate({ 1: '0', 9: '1', 4: 'Z', 5: 'X', 12: '1', 13: '1' }, hi.nextState!, { timeNs: 20 })
    for (const q of [2, 7, 10, 15]) expect(clr.outputs[q]).toBe('0')
    for (const qb of [3, 6, 11, 14]) expect(clr.outputs[qb]).toBe('1')
  })

  it('propagates X on floating D at edge or floating CLR̅', () => {
    const state = IC_74LS175.createState!()
    const lo = IC_74LS175.evaluate({ 1: '1', 9: '0', 4: 'Z', 5: '1', 12: '0', 13: '0' }, state, { timeNs: 0 })
    const hi = IC_74LS175.evaluate({ 1: '1', 9: '1', 4: 'Z', 5: '1', 12: '0', 13: '0' }, lo.nextState!, { timeNs: 10 })
    expect(hi.outputs[2]).toBe('X')
    expect(hi.outputs[3]).toBe('X')
    expect(hi.outputs[7]).toBe('1')
    expect(hi.outputs[6]).toBe('0')
  })
})
