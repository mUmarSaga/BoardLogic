import { describe, expect, it } from 'vitest'
import { IC_74LS194, type State74LS194 } from '../src/ics/74LS194'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

function readStr(outputs: Readonly<Record<number, LogicLevel>>): string {
  return `${outputs[15]}${outputs[14]}${outputs[13]}${outputs[12]}` // QA QB QC QD
}

function pulse(state: State74LS194, inputs: Record<number, LogicLevel>) {
  const lo = IC_74LS194.evaluate({ ...inputs, 11: '0' }, state, { timeNs: 0 })
  return IC_74LS194.evaluate({ ...inputs, 11: '1' }, lo.nextState!, { timeNs: 10 })
}

describe('74LS194 4-Bit Bidirectional Universal Shift Register', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS194)
  })

  it('supports Parallel Load, Hold, Shift Right, Shift Left, and Async Clear', () => {
    let state = IC_74LS194.createState!()
    const base: Record<number, LogicLevel> = { 1: '1', 2: '0', 3: 'W1', 4: '0', 5: '1', 6: 'W0', 7: '0', 9: '1', 10: '1' }

    let res = pulse(state, base) // Load 1010
    expect(readStr(res.outputs)).toBe('1010')
    state = res.nextState!

    res = pulse(state, { ...base, 9: '0', 10: '0', 3: '0' }) // Hold
    expect(readStr(res.outputs)).toBe('1010')
    state = res.nextState!

    res = pulse(state, { ...base, 9: '1', 10: '0', 2: '1' }) // Shift right with SR=1
    expect(readStr(res.outputs)).toBe('1101')
    state = res.nextState!

    res = pulse(state, { ...base, 9: '0', 10: '1', 7: '0' }) // Shift left with SL=0
    expect(readStr(res.outputs)).toBe('1010')
    state = res.nextState!

    const clr = IC_74LS194.evaluate({ ...base, 1: '0', 11: '1' }, state, { timeNs: 20 })
    expect(readStr(clr.outputs)).toBe('0000')
  })

  it('propagates X on floating mode select or CLR̅', () => {
    const state = IC_74LS194.createState!()
    const badMode = pulse(state, { 1: '1', 2: '0', 3: '0', 4: '0', 5: '0', 6: '0', 7: '0', 9: 'Z', 10: '1' })
    expect(readStr(badMode.outputs)).toBe('XXXX')

    const badClr = IC_74LS194.evaluate({ 1: 'X', 2: '0', 3: '0', 4: '0', 5: '0', 6: '0', 7: '0', 9: '0', 10: '0', 11: '0' }, state, { timeNs: 0 })
    expect(readStr(badClr.outputs)).toBe('XXXX')
  })
})
