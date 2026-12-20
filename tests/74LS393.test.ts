import { describe, expect, it } from 'vitest'
import { IC_74LS393, type State74LS393 } from '../src/ics/74LS393'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

function read1(o: Readonly<Record<number, LogicLevel>>): number {
  return (o[3] === '1' ? 1 : 0) | (o[4] === '1' ? 2 : 0) | (o[5] === '1' ? 4 : 0) | (o[6] === '1' ? 8 : 0)
}
function read2(o: Readonly<Record<number, LogicLevel>>): number {
  return (o[11] === '1' ? 1 : 0) | (o[10] === '1' ? 2 : 0) | (o[9] === '1' ? 4 : 0) | (o[8] === '1' ? 8 : 0)
}

function pulse1(state: State74LS393) {
  const hi = IC_74LS393.evaluate({ 1: '1', 2: '0', 12: '0', 13: '0' }, state, { timeNs: 0 })
  return IC_74LS393.evaluate({ 1: '0', 2: '0', 12: '0', 13: '0' }, hi.nextState!, { timeNs: 10 })
}

describe('74LS393 Dual 4-Bit Binary Ripple Counter', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS393)
  })

  it('increments independently on negative clock edges and wraps 15 -> 0', () => {
    let state = IC_74LS393.createState!()
    for (let expected = 1; expected <= 15; expected++) {
      const res = pulse1(state)
      state = res.nextState!
      expect(read1(res.outputs)).toBe(expected)
      expect(read2(res.outputs)).toBe(0)
    }
    const wrapped = pulse1(state)
    expect(read1(wrapped.outputs)).toBe(0)

    const hi2 = IC_74LS393.evaluate({ 1: '0', 2: '0', 12: '0', 13: 'W1' }, wrapped.nextState!, { timeNs: 20 })
    const lo2 = IC_74LS393.evaluate({ 1: '0', 2: '0', 12: '0', 13: 'W0' }, hi2.nextState!, { timeNs: 30 })
    expect(read2(lo2.outputs)).toBe(1)

    const clr2 = IC_74LS393.evaluate({ 1: '0', 2: '0', 12: '1', 13: '0' }, lo2.nextState!, { timeNs: 40 })
    expect(read2(clr2.outputs)).toBe(0)
  })

  it('propagates X on floating CLR', () => {
    const res = IC_74LS393.evaluate({ 1: '0', 2: 'Z', 12: '0', 13: '0' }, IC_74LS393.createState!(), { timeNs: 0 })
    expect(res.outputs[3]).toBe('X')
    expect(res.outputs[11]).toBe('0')
  })
})
