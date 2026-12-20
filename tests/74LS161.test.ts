import { describe, expect, it } from 'vitest'
import { IC_74LS161, type State74LS161 } from '../src/ics/74LS161'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

function readCount(outputs: Readonly<Record<number, LogicLevel>>): number {
  return (
    (outputs[14] === '1' ? 1 : 0) |
    (outputs[13] === '1' ? 2 : 0) |
    (outputs[12] === '1' ? 4 : 0) |
    (outputs[11] === '1' ? 8 : 0)
  )
}

function pulseClk(state: State74LS161, base: Record<number, LogicLevel>) {
  const low = IC_74LS161.evaluate({ ...base, 2: '0' }, state, { timeNs: 0 })
  return IC_74LS161.evaluate({ ...base, 2: '1' }, low.nextState!, { timeNs: 10 })
}

describe('74LS161 4-Bit Synchronous Binary Counter', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS161)
  })

  it('counts 0..15 and wraps around with RCO asserted only at 15 when ENT=1', () => {
    let state = IC_74LS161.createState!()
    const base: Record<number, LogicLevel> = {
      1: '1', // CLR̅ inactive
      3: '0', 4: '0', 5: '0', 6: '0',
      7: '1', // ENP
      9: '1', // LOAD̅ inactive
      10: '1', // ENT
    }

    for (let expected = 1; expected <= 15; expected++) {
      const res = pulseClk(state, base)
      state = res.nextState!
      expect(readCount(res.outputs)).toBe(expected)
      expect(res.outputs[15]).toBe(expected === 15 ? '1' : '0')
    }

    // Disabling ENT while at 15 immediately drops RCO LOW.
    const entLow = IC_74LS161.evaluate({ ...base, 2: '1', 10: '0' }, state, { timeNs: 20 })
    expect(readCount(entLow.outputs)).toBe(15)
    expect(entLow.outputs[15]).toBe('0')

    // Wrap around from 15 to 0.
    const wrapped = pulseClk(state, base)
    expect(readCount(wrapped.outputs)).toBe(0)
    expect(wrapped.outputs[15]).toBe('0')
  })

  it('supports synchronous parallel load and async active-LOW clear', () => {
    let state = IC_74LS161.createState!()
    const loadInputs: Record<number, LogicLevel> = {
      1: '1',
      3: 'W1', 4: 'W0', 5: 'W1', 6: 'W1', // 1101 = 13
      7: '0', // load overrides ENP/ENT
      9: 'W0',
      10: '0',
    }
    const loaded = pulseClk(state, loadInputs)
    state = loaded.nextState!
    expect(readCount(loaded.outputs)).toBe(13)

    // Hold when ENP or ENT is LOW.
    const held = pulseClk(state, { ...loadInputs, 9: '1', 7: '1', 10: '0' })
    state = held.nextState!
    expect(readCount(held.outputs)).toBe(13)

    // Async clear forces 0 immediately without a clock edge.
    const cleared = IC_74LS161.evaluate(
      { ...loadInputs, 1: '0', 2: '1', 9: 'Z' },
      state,
      { timeNs: 30 },
    )
    expect(readCount(cleared.outputs)).toBe(0)
    expect(cleared.outputs[15]).toBe('0')
  })

  it('propagates X on floating/contended control or load data inputs', () => {
    let state = IC_74LS161.createState!()
    const res = pulseClk(state, {
      1: '1', 3: 'Z', 4: '0', 5: '0', 6: '0', 7: '1', 9: '0', 10: '1',
    })
    expect(res.outputs[14]).toBe('X')
    expect(res.outputs[11]).toBe('X')
    expect(res.outputs[15]).toBe('X')

    // ENT=0 still forces RCO=0 even when count is unknown.
    const rcoGated = IC_74LS161.evaluate(
      { 1: '1', 2: '1', 3: '0', 4: '0', 5: '0', 6: '0', 7: '1', 9: '1', 10: '0' },
      res.nextState!,
      { timeNs: 40 },
    )
    expect(rcoGated.outputs[15]).toBe('0')
  })
})
