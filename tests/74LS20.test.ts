import { describe, expect, it } from 'vitest'
import { IC_74LS20 } from '../src/ics/74LS20'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

describe('74LS20 Dual 4-Input NAND Gate', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS20)
  })

  it('evaluates full 4-input NAND truth table on both gates', () => {
    const g1 = [1, 2, 4, 5]
    const g2 = [9, 10, 12, 13]
    for (let i = 0; i < 16; i++) {
      const inputs: Record<number, LogicLevel> = { 3: 'Z', 11: 'X' }
      g1.forEach((p, b) => {
        inputs[p] = i & (1 << b) ? '1' : '0'
      })
      g2.forEach((p, b) => {
        inputs[p] = i & (1 << b) ? 'W1' : 'W0'
      })
      const { outputs } = IC_74LS20.evaluate(inputs, undefined, { timeNs: 0 })
      const expected = i === 15 ? '0' : '1'
      expect(outputs[6]).toBe(expected)
      expect(outputs[8]).toBe(expected)
    }
  })

  it('handles controlling LOW with Z/X and propagates X otherwise', () => {
    const { outputs } = IC_74LS20.evaluate(
      { 1: '1', 2: '0', 4: 'Z', 5: 'X', 9: '1', 10: '1', 12: 'W1', 13: 'Z' },
      undefined,
      { timeNs: 0 },
    )
    expect(outputs[6]).toBe('1')
    expect(outputs[8]).toBe('X')
  })
})
