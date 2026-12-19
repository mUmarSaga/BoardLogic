import { describe, expect, it } from 'vitest'
import { IC_74LS32 } from '../src/ics/74LS32'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

describe('74LS32 Quad 2-Input OR Gate', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS32)
  })

  it('evaluates full OR truth table across all 4 gates', () => {
    const inputs: Record<number, LogicLevel> = {
      1: '0', 2: '0',   // Gate 1 -> 0
      4: '0', 5: '1',   // Gate 2 -> 1
      9: '1', 10: '0',  // Gate 3 -> 1
      12: '1', 13: '1', // Gate 4 -> 1
    }

    const { outputs } = IC_74LS32.evaluate(inputs, undefined, { timeNs: 0 })

    expect(outputs[3]).toBe('0')
    expect(outputs[6]).toBe('1')
    expect(outputs[8]).toBe('1')
    expect(outputs[11]).toBe('1')
  })

  it('handles weak signals, controlling HIGH, and floating/contended inputs', () => {
    const inputs: Record<number, LogicLevel> = {
      1: 'W0', 2: 'W1', // Gate 1: W0 OR W1 -> 1
      4: '1', 5: 'Z',   // Gate 2: controlling 1 dominates Z -> 1
      9: '0', 10: 'Z',  // Gate 3: 0 OR Z -> X
      12: 'X', 13: '0', // Gate 4: X OR 0 -> X
    }

    const { outputs } = IC_74LS32.evaluate(inputs, undefined, { timeNs: 0 })

    expect(outputs[3]).toBe('1')
    expect(outputs[6]).toBe('1')
    expect(outputs[8]).toBe('X')
    expect(outputs[11]).toBe('X')
  })
})