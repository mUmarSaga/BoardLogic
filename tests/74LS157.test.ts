import { describe, expect, it } from 'vitest'
import { IC_74LS157 } from '../src/ics/74LS157'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const Y_PINS = [4, 7, 9, 12]

describe('74LS157 Quad 2-to-1 Data Selector / Multiplexer', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS157)
  })

  it('selects A inputs when A̅/B is LOW and G̅ is LOW', () => {
    const inputs: Record<number, LogicLevel> = {
      1: '0',
      15: '0',
      2: '1', 3: '0',
      5: '0', 6: '1',
      11: 'W1', 10: 'W0',
      14: 'W0', 13: 'W1',
    }
    const { outputs } = IC_74LS157.evaluate(inputs, undefined, { timeNs: 0 })
    expect(outputs[4]).toBe('1')
    expect(outputs[7]).toBe('0')
    expect(outputs[9]).toBe('1')
    expect(outputs[12]).toBe('0')
  })

  it('selects B inputs when A̅/B is HIGH and G̅ is LOW', () => {
    const inputs: Record<number, LogicLevel> = {
      1: 'W1',
      15: 'W0',
      2: '1', 3: '0',
      5: '0', 6: '1',
      11: '0', 10: 'W1',
      14: '1', 13: 'Z',
    }
    const { outputs } = IC_74LS157.evaluate(inputs, undefined, { timeNs: 0 })
    expect(outputs[4]).toBe('0')
    expect(outputs[7]).toBe('1')
    expect(outputs[9]).toBe('1')
    expect(outputs[12]).toBe('X')
  })

  it('forces all outputs LOW when strobe G̅ is HIGH, even with floating inputs', () => {
    const { outputs } = IC_74LS157.evaluate(
      { 1: 'Z', 15: '1', 2: 'X', 3: '1', 5: 'Z', 6: 'X', 11: '1', 10: 'Z', 14: 'X', 13: '1' },
      undefined,
      { timeNs: 0 },
    )
    for (const p of Y_PINS) expect(outputs[p]).toBe('0')
  })

  it('outputs X when strobe or select is floating/contended', () => {
    const resStrobe = IC_74LS157.evaluate({ 1: '0', 15: 'Z' }, undefined, { timeNs: 0 })
    for (const p of Y_PINS) expect(resStrobe.outputs[p]).toBe('X')

    const resSel = IC_74LS157.evaluate(
      { 1: 'X', 15: '0', 2: '1', 3: '0', 5: '0', 6: '1', 11: '1', 10: '1', 14: '0', 13: '0' },
      undefined,
      { timeNs: 0 },
    )
    for (const p of Y_PINS) expect(resSel.outputs[p]).toBe('X')
  })
})
