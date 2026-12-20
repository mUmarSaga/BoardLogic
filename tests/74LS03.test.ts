import { describe, expect, it } from 'vitest'
import { IC_74LS03 } from '../src/ics/74LS03'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

describe('74LS03 Quad 2-Input NAND (Open-Collector)', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS03)
  })

  it('evaluates open-collector NAND truth table on pins 3, 6, 8, 11', () => {
    const res = IC_74LS03.evaluate(
      {
        1: '0', 2: '0',
        4: '0', 5: '1',
        9: 'W1', 10: 'W0',
        12: 'W1', 13: '1',
      },
      undefined,
      { timeNs: 0 },
    )
    expect(res.outputs[3]).toBe('Z')
    expect(res.outputs[6]).toBe('Z')
    expect(res.outputs[8]).toBe('Z')
    expect(res.outputs[11]).toBe('0')
  })

  it('handles controlling LOW with Z/X and propagates X otherwise', () => {
    const inputs: Record<number, LogicLevel> = {
      1: '0', 2: 'Z',
      4: '1', 5: 'X',
      9: 'Z', 10: '1',
      12: 'Z', 13: 'Z',
    }
    const res = IC_74LS03.evaluate(inputs, undefined, { timeNs: 0 })
    expect(res.outputs[3]).toBe('Z')
    expect(res.outputs[6]).toBe('X')
    expect(res.outputs[8]).toBe('X')
    expect(res.outputs[11]).toBe('X')
  })
})
