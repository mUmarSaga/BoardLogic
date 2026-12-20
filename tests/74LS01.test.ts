import { describe, expect, it } from 'vitest'
import { IC_74LS01 } from '../src/ics/74LS01'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

describe('74LS01 Quad 2-Input NAND (Open-Collector)', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS01)
  })

  it('evaluates open-collector NAND truth table on pins 1, 4, 10, 13', () => {
    const res = IC_74LS01.evaluate(
      {
        2: '0', 3: '0',
        5: '0', 6: '1',
        8: 'W1', 9: 'W0',
        11: 'W1', 12: '1',
      },
      undefined,
      { timeNs: 0 },
    )
    expect(res.outputs[1]).toBe('Z')
    expect(res.outputs[4]).toBe('Z')
    expect(res.outputs[10]).toBe('Z')
    expect(res.outputs[13]).toBe('0')
  })

  it('handles controlling LOW with Z/X and propagates X otherwise', () => {
    const inputs: Record<number, LogicLevel> = {
      2: '0', 3: 'Z',
      5: '1', 6: 'X',
      8: 'Z', 9: '1',
      11: 'Z', 12: 'Z',
    }
    const res = IC_74LS01.evaluate(inputs, undefined, { timeNs: 0 })
    expect(res.outputs[1]).toBe('Z')
    expect(res.outputs[4]).toBe('X')
    expect(res.outputs[10]).toBe('X')
    expect(res.outputs[13]).toBe('X')
  })
})
