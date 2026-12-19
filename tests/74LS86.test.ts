import { describe, expect, it } from 'vitest'
import { IC_74LS86 } from '../src/ics/74LS86'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

describe('74LS86 Quad 2-Input XOR Gate', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS86)
  })

  it('evaluates full XOR truth table across all 4 gates', () => {
    const inputs: Record<number, LogicLevel> = {
      1: '0', 2: '0',   // Gate 1 -> 0
      4: '0', 5: '1',   // Gate 2 -> 1
      9: '1', 10: '0',  // Gate 3 -> 1
      12: '1', 13: '1', // Gate 4 -> 0
    }

    const { outputs } = IC_74LS86.evaluate(inputs, undefined, { timeNs: 0 })

    expect(outputs[3]).toBe('0')
    expect(outputs[6]).toBe('1')
    expect(outputs[8]).toBe('1')
    expect(outputs[11]).toBe('0')
  })

  it('handles weak signals and propagates X on floating/contended inputs', () => {
    const inputs: Record<number, LogicLevel> = {
      1: 'W0', 2: 'W1', // Gate 1: W0 XOR W1 -> 1
      4: 'W1', 5: '1',  // Gate 2: W1 XOR 1  -> 0
      9: '0', 10: 'Z',  // Gate 3: 0 XOR Z   -> X
      12: '1', 13: 'X', // Gate 4: 1 XOR X   -> X
    }

    const { outputs } = IC_74LS86.evaluate(inputs, undefined, { timeNs: 0 })

    expect(outputs[3]).toBe('1')
    expect(outputs[6]).toBe('0')
    expect(outputs[8]).toBe('X')
    expect(outputs[11]).toBe('X')
  })
})