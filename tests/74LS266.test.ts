import { describe, expect, it } from 'vitest'
import { IC_74LS266 } from '../src/ics/74LS266'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

describe('74LS266 Quad 2-Input XNOR Gate', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS266)
  })

  it('evaluates XNOR truth table on all 4 gates including weak levels', () => {
    const res = IC_74LS266.evaluate(
      {
        1: '0', 2: '0',
        5: '0', 6: '1',
        8: 'W1', 9: 'W0',
        12: 'W1', 13: '1',
      },
      undefined,
      { timeNs: 0 },
    )
    expect(res.outputs[3]).toBe('1')
    expect(res.outputs[4]).toBe('0')
    expect(res.outputs[10]).toBe('0')
    expect(res.outputs[11]).toBe('1')
  })

  it('propagates X on any floating or contended input', () => {
    const inputs: Record<number, LogicLevel> = {
      1: '0', 2: 'Z',
      5: '1', 6: 'X',
      8: 'Z', 9: '0',
      12: 'X', 13: 'Z',
    }
    const res = IC_74LS266.evaluate(inputs, undefined, { timeNs: 0 })
    expect(res.outputs[3]).toBe('X')
    expect(res.outputs[4]).toBe('X')
    expect(res.outputs[10]).toBe('X')
    expect(res.outputs[11]).toBe('X')
  })
})
