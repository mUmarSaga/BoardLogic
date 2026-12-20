import { describe, expect, it } from 'vitest'
import { IC_74LS14 } from '../src/ics/74LS14'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

describe('74LS14 Hex Schmitt-Trigger Inverter', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS14)
  })

  it('inverts all 6 Schmitt-trigger channels for 0, 1, weak, Z, and X inputs', () => {
    const inputs: Record<number, LogicLevel> = {
      1: '0',
      3: '1',
      5: 'W0',
      9: 'W1',
      11: 'Z',
      13: 'X',
    }
    const { outputs } = IC_74LS14.evaluate(inputs, undefined, { timeNs: 0 })
    expect(outputs[2]).toBe('1')
    expect(outputs[4]).toBe('0')
    expect(outputs[6]).toBe('1')
    expect(outputs[8]).toBe('0')
    expect(outputs[10]).toBe('X')
    expect(outputs[12]).toBe('X')
  })
})
