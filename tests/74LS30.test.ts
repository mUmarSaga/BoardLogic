import { describe, expect, it } from 'vitest'
import { IC_74LS30 } from '../src/ics/74LS30'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const INPUT_PINS = [1, 2, 3, 4, 5, 6, 11, 12]

function allHigh(): Record<number, LogicLevel> {
  const inputs: Record<number, LogicLevel> = { 9: 'Z', 10: 'X', 13: 'Z' }
  for (const p of INPUT_PINS) inputs[p] = '1'
  return inputs
}

describe('74LS30 Single 8-Input NAND Gate', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS30)
  })

  it('outputs LOW only when all 8 inputs are HIGH (including weak HIGH)', () => {
    const high = allHigh()
    high[11] = 'W1'
    expect(IC_74LS30.evaluate(high, undefined, { timeNs: 0 }).outputs[8]).toBe('0')

    for (const p of INPUT_PINS) {
      const inputs = { ...allHigh(), [p]: '0' as LogicLevel }
      expect(IC_74LS30.evaluate(inputs, undefined, { timeNs: 0 }).outputs[8]).toBe('1')
    }
  })

  it('handles controlling LOW with Z/X and propagates X otherwise', () => {
    expect(IC_74LS30.evaluate({ ...allHigh(), 1: '0', 12: 'Z' }, undefined, { timeNs: 0 }).outputs[8]).toBe('1')
    expect(IC_74LS30.evaluate({ ...allHigh(), 12: 'Z' }, undefined, { timeNs: 0 }).outputs[8]).toBe('X')
    expect(IC_74LS30.evaluate({ ...allHigh(), 5: 'X' }, undefined, { timeNs: 0 }).outputs[8]).toBe('X')
  })
})
