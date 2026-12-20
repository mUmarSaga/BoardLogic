import { describe, expect, it } from 'vitest'
import { IC_74LS73, type State74LS73 } from '../src/ics/74LS73'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

function negEdge1(state: State74LS73, j: LogicLevel, k: LogicLevel, clrBar: LogicLevel = '1') {
  const base: Record<number, LogicLevel> = { 14: j, 3: k, 2: clrBar, 5: '0', 6: '1', 7: '0', 10: '0' }
  const hi = IC_74LS73.evaluate({ ...base, 1: '1' }, state, { timeNs: 0 })
  return IC_74LS73.evaluate({ ...base, 1: '0' }, hi.nextState!, { timeNs: 10 })
}

describe('74LS73 Dual JK Flip-Flop with Clear', () => {
  it('passes the standard ICDef contract check and uses non-standard VCC=4, GND=11', () => {
    verifyICDefinition(IC_74LS73)
    expect(IC_74LS73.pins.find((p) => p.pin === 4)?.role).toBe('VCC')
    expect(IC_74LS73.pins.find((p) => p.pin === 11)?.role).toBe('GND')
  })

  it('supports Set, Hold, Toggle, Reset on negative edge and async Clear', () => {
    let state = IC_74LS73.createState!()
    let res = negEdge1(state, 'W1', 'W0') // Set
    expect(res.outputs[12]).toBe('1')
    expect(res.outputs[13]).toBe('0')
    state = res.nextState!

    res = negEdge1(state, '0', '0') // Hold
    expect(res.outputs[12]).toBe('1')
    state = res.nextState!

    res = negEdge1(state, '1', '1') // Toggle -> 0
    expect(res.outputs[12]).toBe('0')
    expect(res.outputs[13]).toBe('1')
    state = res.nextState!

    res = negEdge1(state, '1', '1') // Toggle -> 1
    expect(res.outputs[12]).toBe('1')
    state = res.nextState!

    res = negEdge1(state, '0', '1') // Reset
    expect(res.outputs[12]).toBe('0')
    state = res.nextState!

    // FF2 independent operation + async clear
    let hi2 = IC_74LS73.evaluate({ 5: '1', 6: '1', 7: '1', 10: '0', 1: '0', 2: '1', 14: '0', 3: '0' }, state, { timeNs: 20 })
    let lo2 = IC_74LS73.evaluate({ 5: '0', 6: '1', 7: '1', 10: '0', 1: '0', 2: '1', 14: '0', 3: '0' }, hi2.nextState!, { timeNs: 30 })
    expect(lo2.outputs[9]).toBe('1')
    expect(lo2.outputs[8]).toBe('0')

    const clr = IC_74LS73.evaluate({ 5: '1', 6: '0', 7: 'Z', 10: 'X', 1: '0', 2: '1', 14: '0', 3: '0' }, lo2.nextState!, { timeNs: 40 })
    expect(clr.outputs[9]).toBe('0')
    expect(clr.outputs[8]).toBe('1')
  })

  it('propagates X on floating J/K at clock edge or floating CLR̅', () => {
    const state = IC_74LS73.createState!()
    const badJK = negEdge1(state, 'Z', '0')
    expect(badJK.outputs[12]).toBe('X')
    expect(badJK.outputs[13]).toBe('X')

    const badClr = IC_74LS73.evaluate({ 1: '0', 2: 'X', 3: '0', 14: '0', 5: '0', 6: '1', 7: '0', 10: '0' }, state, { timeNs: 0 })
    expect(badClr.outputs[12]).toBe('X')
  })
})
