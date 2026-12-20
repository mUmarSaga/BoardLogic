import { describe, expect, it } from 'vitest'
import { IC_74LS107, type State74LS107 } from '../src/ics/74LS107'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

function step(state: State74LS107, inputs: Record<number, LogicLevel>) {
  return IC_74LS107.evaluate(inputs, state, { timeNs: 0 })
}

describe('74LS107 Dual JK Flip-Flop', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS107)
  })

  it('implements Hold, Set, Reset, and Toggle on negative clock edge only', () => {
    let state = IC_74LS107.createState!()
    const base = {
      1: '1' as LogicLevel, 4: '0' as LogicLevel, 12: '1' as LogicLevel, 13: '1' as LogicLevel, // FF1: Set
      8: '0' as LogicLevel, 11: '0' as LogicLevel, 9: '1' as LogicLevel, 10: '1' as LogicLevel, // FF2: Hold
    }

    // Rising/initial HIGH edge must not change Q.
    let res = step(state, base)
    state = res.nextState!
    expect(res.outputs[3]).toBe('0')
    expect(res.outputs[2]).toBe('1')

    // Negative edge: FF1 sets (J=1, K=0), FF2 holds (J=0, K=0).
    res = step(state, { ...base, 12: '0', 9: '0' })
    state = res.nextState!
    expect(res.outputs[3]).toBe('1')
    expect(res.outputs[2]).toBe('0')
    expect(res.outputs[5]).toBe('0')
    expect(res.outputs[6]).toBe('1')

    // Rising edge back to HIGH: FF1 must stay 1.
    res = step(state, { ...base, 1: '0', 4: '1', 12: '1', 8: '1', 11: '1', 9: '1' })
    state = res.nextState!
    expect(res.outputs[3]).toBe('1')
    expect(res.outputs[5]).toBe('0')

    // Negative edge: FF1 resets (J=0, K=1), FF2 toggles (J=1, K=1 -> 1).
    res = step(state, { ...base, 1: '0', 4: '1', 12: '0', 8: '1', 11: '1', 9: '0' })
    state = res.nextState!
    expect(res.outputs[3]).toBe('0')
    expect(res.outputs[2]).toBe('1')
    expect(res.outputs[5]).toBe('1')
    expect(res.outputs[6]).toBe('0')

    // Toggle FF2 again using weak levels.
    res = step(state, { ...base, 1: 'W0', 4: 'W0', 12: 'W1', 8: 'W1', 11: 'W1', 9: 'W1' })
    state = res.nextState!
    res = step(state, { ...base, 1: 'W0', 4: 'W0', 12: 'W0', 8: 'W1', 11: 'W1', 9: 'W0' })
    state = res.nextState!
    expect(res.outputs[3]).toBe('0')
    expect(res.outputs[5]).toBe('0')
    expect(res.outputs[6]).toBe('1')
  })

  it('clears asynchronously on active-LOW CLR̅ without a clock edge', () => {
    let state = IC_74LS107.createState!()
    // Set FF1=1, FF2=1
    state = step(state, { 1: '1', 4: '0', 12: '1', 13: '1', 8: '1', 11: '0', 9: '1', 10: '1' }).nextState!
    const setRes = step(state, { 1: '1', 4: '0', 12: '0', 13: '1', 8: '1', 11: '0', 9: '0', 10: '1' })
    state = setRes.nextState!
    expect(setRes.outputs[3]).toBe('1')
    expect(setRes.outputs[5]).toBe('1')

    // Pull 1CLR̅ LOW only; FF1 clears immediately, FF2 stays HIGH.
    const clrRes = step(state, { 1: 'Z', 4: 'X', 12: '0', 13: '0', 8: '0', 11: '0', 9: '0', 10: '1' })
    expect(clrRes.outputs[3]).toBe('0')
    expect(clrRes.outputs[2]).toBe('1')
    expect(clrRes.outputs[5]).toBe('1')
    expect(clrRes.outputs[6]).toBe('0')
  })

  it('outputs X when J/K or CLR̅ is floating/contended', () => {
    let state = IC_74LS107.createState!()
    state = step(state, { 1: 'Z', 4: '0', 12: '1', 13: '1', 8: '0', 11: '0', 9: '0', 10: 'X' }).nextState!
    const res = step(state, { 1: 'Z', 4: '0', 12: '0', 13: '1', 8: '0', 11: '0', 9: '0', 10: 'X' })
    expect(res.outputs[3]).toBe('X')
    expect(res.outputs[2]).toBe('X')
    expect(res.outputs[5]).toBe('X')
    expect(res.outputs[6]).toBe('X')
  })

  it('keeps state immutable and cloneState produces an independent copy', () => {
    const initial = IC_74LS107.createState!()
    const cloned = IC_74LS107.cloneState!(initial)
    expect(cloned).toEqual(initial)
    expect(cloned).not.toBe(initial)
    expect(cloned.ff1).not.toBe(initial.ff1)
    expect(cloned.ff2).not.toBe(initial.ff2)
  })
})
