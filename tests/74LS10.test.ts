import { describe, expect, it } from 'vitest'
import { IC_74LS10 } from '../src/ics/74LS10'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

describe('74LS10 Triple 3-Input NAND Gate', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS10)
  })

  it('evaluates full 3-input NAND truth table on all 3 gates', () => {
    const gates: [number, number, number, number][] = [
      [1, 2, 13, 12],
      [3, 4, 5, 6],
      [9, 10, 11, 8],
    ]
    for (let i = 0; i < 8; i++) {
      const a: LogicLevel = i & 1 ? '1' : '0'
      const b: LogicLevel = i & 2 ? 'W1' : 'W0'
      const c: LogicLevel = i & 4 ? '1' : '0'
      const inputs: Record<number, LogicLevel> = {}
      for (const [ap, bp, cp] of gates) {
        inputs[ap] = a
        inputs[bp] = b
        inputs[cp] = c
      }
      const { outputs } = IC_74LS10.evaluate(inputs, undefined, { timeNs: 0 })
      const expected = i === 7 ? '0' : '1'
      for (const [, , , yp] of gates) {
        expect(outputs[yp]).toBe(expected)
      }
    }
  })

  it('handles controlling LOW with Z/X and propagates X otherwise', () => {
    const { outputs } = IC_74LS10.evaluate(
      { 1: '0', 2: 'Z', 13: 'X', 3: '1', 4: '1', 5: 'Z', 9: 'W1', 10: 'X', 11: '1' },
      undefined,
      { timeNs: 0 },
    )
    expect(outputs[12]).toBe('1')
    expect(outputs[6]).toBe('X')
    expect(outputs[8]).toBe('X')
  })
})
