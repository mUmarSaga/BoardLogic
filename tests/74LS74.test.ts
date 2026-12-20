import { describe, expect, it } from 'vitest'
import { IC_74LS74 } from '../src/ics/74LS74'
import { verifyICDefinition } from './icContract.helper'

describe('74LS74 Dual D-Type Positive-Edge Flip-Flop', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS74)
  })

  it('captures D on positive clock edge independently for both flip-flops', () => {
    let state = IC_74LS74.createState!()
    const lo = IC_74LS74.evaluate(
      { 1: '1', 2: 'W1', 3: '0', 4: '1', 10: '1', 11: '1', 12: 'W1', 13: '1' },
      state,
      { timeNs: 0 },
    )
    const hi = IC_74LS74.evaluate(
      { 1: '1', 2: 'W1', 3: '1', 4: '1', 10: '1', 11: '0', 12: 'W1', 13: '1' },
      lo.nextState!,
      { timeNs: 10 },
    )
    expect(hi.outputs[5]).toBe('1')
    expect(hi.outputs[6]).toBe('0')
    expect(hi.outputs[9]).toBe('0')
    expect(hi.outputs[8]).toBe('1')

    const hi2 = IC_74LS74.evaluate(
      { 1: '1', 2: '0', 3: '1', 4: '1', 10: '1', 11: '1', 12: '1', 13: '1' },
      hi.nextState!,
      { timeNs: 20 },
    )
    expect(hi2.outputs[5]).toBe('1') // holds while CLK stays HIGH
    expect(hi2.outputs[9]).toBe('1')
    expect(hi2.outputs[8]).toBe('0')
  })

  it('handles async PRE̅, CLR̅, both-LOW (Q=Q̅=1), and Z/X inputs', () => {
    const state = IC_74LS74.createState!()
    const pre = IC_74LS74.evaluate(
      { 1: '1', 2: 'Z', 3: '0', 4: '0', 10: '0', 11: '0', 12: 'Z', 13: '0' },
      state,
      { timeNs: 0 },
    )
    expect(pre.outputs[5]).toBe('1')
    expect(pre.outputs[6]).toBe('0')
    expect(pre.outputs[9]).toBe('1')
    expect(pre.outputs[8]).toBe('1')

    const bad = IC_74LS74.evaluate(
      { 1: 'Z', 2: '0', 3: '0', 4: '1', 10: '1', 11: '0', 12: '0', 13: '1' },
      pre.nextState!,
      { timeNs: 10 },
    )
    expect(bad.outputs[5]).toBe('X')
    expect(bad.outputs[6]).toBe('X')

    const clr = IC_74LS74.evaluate(
      { 1: '0', 2: 'X', 3: '0', 4: '1', 10: '1', 11: '0', 12: '0', 13: '1' },
      bad.nextState!,
      { timeNs: 20 },
    )
    expect(clr.outputs[5]).toBe('0')
    expect(clr.outputs[6]).toBe('1')
  })
})
