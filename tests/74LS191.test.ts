import { describe, expect, it } from 'vitest'
import { IC_74LS191, type State74LS191 } from '../src/ics/74LS191'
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

function pulse(state: State74LS191, downUp: LogicLevel, ctenBar: LogicLevel = '0') {
  const base: Record<number, LogicLevel> = { 1: '0', 4: ctenBar, 5: downUp, 9: '0', 10: '0', 11: '1', 15: '0' }
  const lo = IC_74LS191.evaluate({ ...base, 14: '0' }, state, { timeNs: 0 })
  return IC_74LS191.evaluate({ ...base, 14: '1' }, lo.nextState!, { timeNs: 10 })
}

describe('74LS191 Synchronous Up/Down 4-Bit Binary Counter', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS191)
  })

  it('counts up 0..15->0 and down 15..0->15 with MAX/MIN and RCO̅', () => {
    let state = IC_74LS191.createState!()
    for (let expected = 1; expected <= 15; expected++) {
      const res = pulse(state, '0')
      state = res.nextState!
      expect(readCount(res.outputs)).toBe(expected)
      expect(res.outputs[12]).toBe(expected === 15 ? '1' : '0')
    }
    const clkLo = IC_74LS191.evaluate({ 1: '0', 4: '0', 5: '0', 9: '0', 10: '0', 11: '1', 14: '0', 15: '0' }, state, { timeNs: 15 })
    expect(clkLo.outputs[13]).toBe('0')

    const wrapUp = pulse(state, '0')
    expect(readCount(wrapUp.outputs)).toBe(0)

    const wrapDown = pulse(wrapUp.nextState!, '1')
    expect(readCount(wrapDown.outputs)).toBe(15)
    expect(readCount(pulse(wrapDown.nextState!, '1').outputs)).toBe(14)
  })

  it('loads asynchronously, inhibits when CTEN̅=1, and propagates X', () => {
    const state = IC_74LS191.createState!()
    const loaded = IC_74LS191.evaluate({ 1: '1', 4: '1', 5: '0', 9: 'W1', 10: '0', 11: '0', 14: '0', 15: 'W1' }, state, { timeNs: 0 })
    expect(readCount(loaded.outputs)).toBe(11)

    const held = pulse(loaded.nextState!, '0', '1')
    expect(readCount(held.outputs)).toBe(11)

    const bad = IC_74LS191.evaluate({ 1: '0', 4: '0', 5: '0', 9: '0', 10: '0', 11: 'X', 14: '0', 15: '0' }, held.nextState!, { timeNs: 20 })
    expect(bad.outputs[3]).toBe('X')
    expect(bad.outputs[12]).toBe('X')
  })
})
