import { describe, expect, it } from 'vitest'
import { IC_74LS190, type State74LS190 } from '../src/ics/74LS190'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

function readCount(outputs: Readonly<Record<number, LogicLevel>>): number {
  return (
    (outputs[3] === '1' ? 1 : 0) |
    (outputs[2] === '1' ? 2 : 0) |
    (outputs[6] === '1' ? 4 : 0) |
    (outputs[7] === '1' ? 8 : 0)
  )
}

function pulse(state: State74LS190, downUp: LogicLevel, ctenBar: LogicLevel = '0') {
  const base: Record<number, LogicLevel> = { 1: '0', 4: ctenBar, 5: downUp, 9: '0', 10: '0', 11: '1', 15: '0' }
  const lo = IC_74LS190.evaluate({ ...base, 14: '0' }, state, { timeNs: 0 })
  return IC_74LS190.evaluate({ ...base, 14: '1' }, lo.nextState!, { timeNs: 10 })
}

describe('74LS190 Synchronous Up/Down BCD Decade Counter', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS190)
  })

  it('counts up 0..9->0 and down 9..0->9 with MAX/MIN and RCO̅', () => {
    let state = IC_74LS190.createState!()
    for (let expected = 1; expected <= 9; expected++) {
      const res = pulse(state, '0')
      state = res.nextState!
      expect(readCount(res.outputs)).toBe(expected)
      expect(res.outputs[12]).toBe(expected === 9 ? '1' : '0')
    }
    // Check RCO̅ goes LOW when CLK=0 at MAX/MIN=1 & CTEN̅=0
    const clkLo = IC_74LS190.evaluate({ 1: '0', 4: '0', 5: '0', 9: '0', 10: '0', 11: '1', 14: '0', 15: '0' }, state, { timeNs: 15 })
    expect(clkLo.outputs[13]).toBe('0')

    // Wrap up 9 -> 0
    const wrapUp = pulse(state, '0')
    expect(readCount(wrapUp.outputs)).toBe(0)

    // Count down 0 -> 9 -> 8
    const wrapDown = pulse(wrapUp.nextState!, '1')
    expect(readCount(wrapDown.outputs)).toBe(9)
    expect(readCount(pulse(wrapDown.nextState!, '1').outputs)).toBe(8)
  })

  it('loads asynchronously, inhibits when CTEN̅=1, and propagates X', () => {
    const state = IC_74LS190.createState!()
    const loaded = IC_74LS190.evaluate({ 1: '0', 4: '1', 5: '0', 9: '0', 10: 'W1', 11: '0', 14: '0', 15: 'W1' }, state, { timeNs: 0 })
    expect(readCount(loaded.outputs)).toBe(5)

    const held = pulse(loaded.nextState!, '0', '1')
    expect(readCount(held.outputs)).toBe(5)

    const bad = IC_74LS190.evaluate({ 1: '0', 4: '0', 5: '0', 9: '0', 10: '0', 11: 'Z', 14: '0', 15: '0' }, held.nextState!, { timeNs: 20 })
    expect(bad.outputs[3]).toBe('X')
    expect(bad.outputs[12]).toBe('X')
  })
})
