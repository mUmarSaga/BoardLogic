import { describe, expect, it } from 'vitest'
import { IC_74LS192, type State74LS192 } from '../src/ics/74LS192'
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

function pulseUp(state: State74LS192) {
  const base: Record<number, LogicLevel> = { 1: '0', 4: '1', 9: '0', 10: '0', 11: '1', 14: '0', 15: '0' }
  const lo = IC_74LS192.evaluate({ ...base, 5: '0' }, state, { timeNs: 0 })
  return IC_74LS192.evaluate({ ...base, 5: '1' }, lo.nextState!, { timeNs: 10 })
}

function pulseDown(state: State74LS192) {
  const base: Record<number, LogicLevel> = { 1: '0', 5: '1', 9: '0', 10: '0', 11: '1', 14: '0', 15: '0' }
  const lo = IC_74LS192.evaluate({ ...base, 4: '0' }, state, { timeNs: 0 })
  return IC_74LS192.evaluate({ ...base, 4: '1' }, lo.nextState!, { timeNs: 10 })
}

describe('74LS192 Synchronous Up/Down Dual-Clock BCD Counter', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS192)
  })

  it('counts up 0..9->0 and down 9..0->9 with CO̅ and BO̅', () => {
    let state = IC_74LS192.createState!()
    for (let expected = 1; expected <= 9; expected++) {
      const res = pulseUp(state)
      state = res.nextState!
      expect(readCount(res.outputs)).toBe(expected)
    }
    const carryLow = IC_74LS192.evaluate({ 1: '0', 4: '1', 5: '0', 9: '0', 10: '0', 11: '1', 14: '0', 15: '0' }, state, { timeNs: 15 })
    expect(carryLow.outputs[12]).toBe('0')

    const wrapUp = pulseUp(state)
    expect(readCount(wrapUp.outputs)).toBe(0)

    const borrowLow = IC_74LS192.evaluate({ 1: '0', 4: '0', 5: '1', 9: '0', 10: '0', 11: '1', 14: '0', 15: '0' }, wrapUp.nextState!, { timeNs: 20 })
    expect(borrowLow.outputs[13]).toBe('0')

    const wrapDown = pulseDown(wrapUp.nextState!)
    expect(readCount(wrapDown.outputs)).toBe(9)
    expect(readCount(pulseDown(wrapDown.nextState!).outputs)).toBe(8)
  })

  it('supports async LOAD̅, async CLR overriding LOAD̅, and Z/X handling', () => {
    const state = IC_74LS192.createState!()
    const loaded = IC_74LS192.evaluate({ 1: '1', 4: '1', 5: '1', 9: '0', 10: 'W1', 11: '0', 14: '0', 15: 'W1' }, state, { timeNs: 0 })
    expect(readCount(loaded.outputs)).toBe(7)

    const clr = IC_74LS192.evaluate({ 1: '1', 4: '1', 5: '1', 9: '1', 10: '1', 11: '0', 14: '1', 15: '1' }, loaded.nextState!, { timeNs: 10 })
    expect(readCount(clr.outputs)).toBe(0)

    const bad = IC_74LS192.evaluate({ 1: '0', 4: '1', 5: '1', 9: '0', 10: '0', 11: '1', 14: 'Z', 15: '0' }, clr.nextState!, { timeNs: 20 })
    expect(bad.outputs[3]).toBe('X')
  })
})
