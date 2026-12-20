import { describe, expect, it } from 'vitest'
import { IC_74LS273, type State74LS273 } from '../src/ics/74LS273'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const D_PINS = [3, 4, 7, 8, 13, 14, 17, 18]
const Q_PINS = [2, 5, 6, 9, 12, 15, 16, 19]

function makeInputs(data: LogicLevel[], clrBar: LogicLevel, clk: LogicLevel): Record<number, LogicLevel> {
  const inputs: Record<number, LogicLevel> = { 1: clrBar, 11: clk }
  D_PINS.forEach((p, i) => {
    inputs[p] = data[i]
  })
  return inputs
}

function pulseClk(state: State74LS273, data: LogicLevel[], clrBar: LogicLevel = '1') {
  const low = IC_74LS273.evaluate(makeInputs(data, clrBar, '0'), state, { timeNs: 0 })
  return IC_74LS273.evaluate(makeInputs(data, clrBar, '1'), low.nextState!, { timeNs: 10 })
}

describe('74LS273 Octal D Flip-Flop', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS273)
  })

  it('latches all 8 bits on rising edge of CLK and holds when inputs change', () => {
    let state = IC_74LS273.createState!()
    const pattern: LogicLevel[] = ['1', '0', 'W1', 'W0', '1', '1', '0', 'W1']
    const res = pulseClk(state, pattern)
    state = res.nextState!
    expect(Q_PINS.map((p) => res.outputs[p])).toEqual(['1', '0', '1', '0', '1', '1', '0', '1'])

    // Changing D while CLK stays HIGH must not affect outputs.
    const unchanged = IC_74LS273.evaluate(
      makeInputs(['0', '1', '0', '1', '0', '0', '1', '0'], '1', '1'),
      state,
      { timeNs: 20 },
    )
    expect(Q_PINS.map((p) => unchanged.outputs[p])).toEqual(['1', '0', '1', '0', '1', '1', '0', '1'])

    // Falling edge must not latch.
    const falling = IC_74LS273.evaluate(
      makeInputs(['0', '1', '0', '1', '0', '0', '1', '0'], '1', '0'),
      unchanged.nextState!,
      { timeNs: 30 },
    )
    expect(Q_PINS.map((p) => falling.outputs[p])).toEqual(['1', '0', '1', '0', '1', '1', '0', '1'])
  })

  it('clears all outputs asynchronously on active-LOW CLR̅', () => {
    let state = IC_74LS273.createState!()
    state = pulseClk(state, ['1', '1', '1', '1', '1', '1', '1', '1']).nextState!

    const cleared = IC_74LS273.evaluate(
      makeInputs(['1', '1', 'Z', 'X', '1', '1', '1', '1'], '0', '1'),
      state,
      { timeNs: 40 },
    )
    expect(Q_PINS.map((p) => cleared.outputs[p])).toEqual(['0', '0', '0', '0', '0', '0', '0', '0'])
  })

  it('outputs X on floating/contended data or CLR̅ inputs', () => {
    let state = IC_74LS273.createState!()
    const badData = pulseClk(state, ['1', 'Z', '0', 'X', '1', '0', '1', '0'])
    expect(Q_PINS.map((p) => badData.outputs[p])).toEqual(['1', 'X', '0', 'X', '1', '0', '1', '0'])

    const badClr = IC_74LS273.evaluate(
      makeInputs(['1', '1', '1', '1', '1', '1', '1', '1'], 'Z', '1'),
      badData.nextState!,
      { timeNs: 50 },
    )
    expect(Q_PINS.map((p) => badClr.outputs[p])).toEqual(['X', 'X', 'X', 'X', 'X', 'X', 'X', 'X'])
  })

  it('deep-copies bits array in cloneState', () => {
    const initial = IC_74LS273.createState!()
    const cloned = IC_74LS273.cloneState!(initial)
    expect(cloned).toEqual(initial)
    expect(cloned.bits).not.toBe(initial.bits)
  })
})
