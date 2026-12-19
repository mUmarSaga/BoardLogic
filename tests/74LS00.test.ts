import { describe, expect, it } from 'vitest'
import { IC_74LS00 } from '../src/ics/74LS00'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

describe('74LS00 Quad 2-Input NAND Gate', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS00)
  })

  it('evaluates full NAND truth table across all 4 gates', () => {
    const inputs: Record<number, LogicLevel> = {
      1: '0', 2: '0',   // Gate 1 -> 1
      4: '0', 5: '1',   // Gate 2 -> 1
      9: '1', 10: '0',  // Gate 3 -> 1
      12: '1', 13: '1', // Gate 4 -> 0
    }

    const { outputs } = IC_74LS00.evaluate(inputs, undefined, { timeNs: 0 })

    expect(outputs[3]).toBe('1')
    expect(outputs[6]).toBe('1')
    expect(outputs[8]).toBe('1')
    expect(outputs[11]).toBe('0')
  })

  it('handles weak signals, controlling LOW, and floating/contended inputs', () => {
    const inputs: Record<number, LogicLevel> = {
      1: 'W1', 2: 'W1', // Gate 1: W1 NAND W1 -> 0
      4: '0', 5: 'Z',   // Gate 2: controlling 0 dominates Z -> 1
      9: '1', 10: 'Z',  // Gate 3: 1 NAND Z -> X
      12: 'X', 13: '1', // Gate 4: X NAND 1 -> X
    }

    const { outputs } = IC_74LS00.evaluate(inputs, undefined, { timeNs: 0 })

    expect(outputs[3]).toBe('0')
    expect(outputs[6]).toBe('1')
    expect(outputs[8]).toBe('X')
    expect(outputs[11]).toBe('X')
  })
})