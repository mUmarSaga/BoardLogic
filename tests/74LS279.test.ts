import { describe, expect, it } from 'vitest'
import { IC_74LS279 } from '../src/ics/74LS279'
import { verifyICDefinition } from './icContract.helper'

describe('74LS279 Quad S̅-R̅ Latch', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS279)
  })

  it('supports Set (single and dual S̅), Reset, Hold, and both-LOW -> HIGH', () => {
    let state = IC_74LS279.createState!()
    const setRes = IC_74LS279.evaluate(
      { 1: '1', 2: '0', 3: '1', 5: '1', 6: 'W0', 10: '0', 11: '1', 12: '0', 14: '0', 15: '0' },
      state,
      { timeNs: 0 },
    )
    expect(setRes.outputs[4]).toBe('1')
    expect(setRes.outputs[7]).toBe('1')
    expect(setRes.outputs[9]).toBe('1') // both S̅=0 & R̅=0 -> Q=1
    expect(setRes.outputs[13]).toBe('1')

    const holdRes = IC_74LS279.evaluate(
      { 1: '1', 2: '1', 3: '1', 5: '1', 6: '1', 10: '1', 11: '1', 12: '1', 14: '1', 15: '1' },
      setRes.nextState!,
      { timeNs: 10 },
    )
    for (const q of [4, 7, 9, 13]) expect(holdRes.outputs[q]).toBe('1')

    const rstRes = IC_74LS279.evaluate(
      { 1: '0', 2: '1', 3: '1', 5: 'W0', 6: '1', 10: '0', 11: '1', 12: '1', 14: '0', 15: '1' },
      holdRes.nextState!,
      { timeNs: 20 },
    )
    for (const q of [4, 7, 9, 13]) expect(rstRes.outputs[q]).toBe('0')
  })

  it('handles Z/X inputs accurately', () => {
    const state = IC_74LS279.createState!()
    const res = IC_74LS279.evaluate(
      { 1: '1', 2: '0', 3: 'Z', 5: '1', 6: 'Z', 10: 'X', 11: '1', 12: '1', 14: 'X', 15: '0' },
      state,
      { timeNs: 0 },
    )
    expect(res.outputs[4]).toBe('1') // 1S1̅=0 dominates floating 1S2̅
    expect(res.outputs[7]).toBe('X')
    expect(res.outputs[9]).toBe('X')
    expect(res.outputs[13]).toBe('1') // 4S̅=0 dominates X 4R̅
  })
})
