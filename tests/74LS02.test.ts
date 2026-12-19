import { describe, expect, it } from 'vitest'
import { IC_74LS02 } from '../src/ics/74LS02'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

describe('74LS02 Quad 2-Input NOR Gate', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS02)
  })

  it('evaluates full NOR truth table across all 4 gates (outputs on pins 1, 4, 10, 13)', () => {
    const inputs: Record<number, LogicLevel> = {
      2: '0', 3: '0',   // Gate 1 (out pin 1)  -> 1
      5: '0', 6: '1',   // Gate 2 (out pin 4)  -> 0
      8: '1', 9: '0',   // Gate 3 (out pin 10) -> 0
      11: '1', 12: '1', // Gate 4 (out pin 13) -> 0
    }

    const { outputs } = IC_74LS02.evaluate(inputs, undefined, { timeNs: 0 })

    expect(outputs[1]).toBe('1')
    expect(outputs[4]).toBe('0')
    expect(outputs[10]).toBe('0')
    expect(outputs[13]).toBe('0')
  })

  it('handles weak signals, controlling HIGH, and floating/contended inputs', () => {
    const inputs: Record<number, LogicLevel> = {
      2: 'W0', 3: 'W0', // Gate 1: W0 NOR W0 -> 1
      5: '1', 6: 'Z',   // Gate 2: controlling 1 dominates Z -> 0
      8: '0', 9: 'Z',   // Gate 3: 0 NOR Z -> X
      11: 'X', 12: '0', // Gate 4: X NOR 0 -> X
    }

    const { outputs } = IC_74LS02.evaluate(inputs, undefined, { timeNs: 0 })

    expect(outputs[1]).toBe('1')
    expect(outputs[4]).toBe('0')
    expect(outputs[10]).toBe('X')
    expect(outputs[13]).toBe('X')
  })
})