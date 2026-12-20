import { describe, expect, it } from 'vitest'
import { IC_74LS174 } from '../src/ics/74LS174'
import { verifyICDefinition } from './icContract.helper'

describe('74LS174 Hex D-Type Flip-Flop with Clear', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS174)
  })

  it('latches all 6 bits on positive edge, holds otherwise, and clears asynchronously', () => {
    let state = IC_74LS174.createState!()
    const base = { 1: '1', 3: 'W1', 4: '0', 6: '1', 11: 'W0', 13: '1', 14: '0' } as const
    const lo = IC_74LS174.evaluate({ ...base, 9: '0' }, state, { timeNs: 0 })
    const hi = IC_74LS174.evaluate({ ...base, 9: '1' }, lo.nextState!, { timeNs: 10 })
    expect(hi.outputs[2]).toBe('1')
    expect(hi.outputs[5]).toBe('0')
    expect(hi.outputs[7]).toBe('1')
    expect(hi.outputs[10]).toBe('0')
    expect(hi.outputs[12]).toBe('1')
    expect(hi.outputs[15]).toBe('0')

    // Holds when CLK stays HIGH even if D changes
    const hold = IC_74LS174.evaluate(
      { 1: '1', 9: '1', 3: '0', 4: '1', 6: '0', 11: '1', 13: '0', 14: '1' },
      hi.nextState!,
      { timeNs: 20 },
    )
    expect(hold.outputs[2]).toBe('1')
    expect(hold.outputs[5]).toBe('0')

    // Async clear overrides everything
    const clr = IC_74LS174.evaluate(
      { 1: '0', 9: '1', 3: 'Z', 4: 'X', 6: '1', 11: '1', 13: '1', 14: '1' },
      hold.nextState!,
      { timeNs: 30 },
    )
    for (const q of [2, 5, 7, 10, 12, 15]) expect(clr.outputs[q]).toBe('0')
  })

  it('propagates X on floating D at clock edge or floating CLR̅', () => {
    const state = IC_74LS174.createState!()
    const lo = IC_74LS174.evaluate({ 1: '1', 9: '0', 3: 'Z', 4: '1', 6: '0', 11: '0', 13: '0', 14: '0' }, state, { timeNs: 0 })
    const hi = IC_74LS174.evaluate({ 1: '1', 9: '1', 3: 'Z', 4: '1', 6: '0', 11: '0', 13: '0', 14: '0' }, lo.nextState!, { timeNs: 10 })
    expect(hi.outputs[2]).toBe('X')
    expect(hi.outputs[5]).toBe('1')

    const badClr = IC_74LS174.evaluate({ 1: 'X', 9: '1', 3: '0', 4: '0', 6: '0', 11: '0', 13: '0', 14: '0' }, hi.nextState!, { timeNs: 20 })
    for (const q of [2, 5, 7, 10, 12, 15]) expect(badClr.outputs[q]).toBe('X')
  })
})
