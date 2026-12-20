import { describe, expect, it } from 'vitest'
import { IC_74LS688 } from '../src/ics/74LS688'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const P_PINS = [2, 4, 6, 8, 11, 13, 15, 17]
const Q_PINS = [3, 5, 7, 9, 12, 14, 16, 18]

function makeInputs(pVal: number, qVal: number, gBar: LogicLevel = '0'): Record<number, LogicLevel> {
  const inputs: Record<number, LogicLevel> = { 1: gBar }
  P_PINS.forEach((pin, i) => { inputs[pin] = pVal & (1 << i) ? '1' : '0' })
  Q_PINS.forEach((pin, i) => { inputs[pin] = qVal & (1 << i) ? '1' : '0' })
  return inputs
}

describe('74LS688 8-Bit Identity Comparator', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS688)
  })

  it('asserts P=Q̅ LOW only when enabled and all 8 bits match', () => {
    expect(IC_74LS688.evaluate(makeInputs(0xa5, 0xa5, 'W0'), undefined, { timeNs: 0 }).outputs[19]).toBe('0')
    expect(IC_74LS688.evaluate(makeInputs(0xa5, 0xa5, '1'), undefined, { timeNs: 0 }).outputs[19]).toBe('1')

    for (let bit = 0; bit < 8; bit++) {
      expect(IC_74LS688.evaluate(makeInputs(0xa5, 0xa5 ^ (1 << bit), '0'), undefined, { timeNs: 0 }).outputs[19]).toBe('1')
    }
  })

  it('allows definite mismatch to dominate Z/X bits and propagates X otherwise', () => {
    const mismatch = { ...makeInputs(0x00, 0x80, '0'), 2: 'Z' as LogicLevel }
    expect(IC_74LS688.evaluate(mismatch, undefined, { timeNs: 0 }).outputs[19]).toBe('1')

    const unknown = { ...makeInputs(0x55, 0x55, '0'), 17: 'X' as LogicLevel }
    expect(IC_74LS688.evaluate(unknown, undefined, { timeNs: 0 }).outputs[19]).toBe('X')

    expect(IC_74LS688.evaluate(makeInputs(0x00, 0x00, 'Z'), undefined, { timeNs: 0 }).outputs[19]).toBe('X')
  })
})
