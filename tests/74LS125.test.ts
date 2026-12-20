import { describe, expect, it } from 'vitest'
import { IC_74LS125 } from '../src/ics/74LS125'
import { verifyICDefinition } from './icContract.helper'

describe('74LS125 Quad Bus Buffer (Active-LOW Tri-State)', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS125)
  })

  it('buffers A -> Y when OE̅=0, tri-states when OE̅=1, and handles weak/Z/X', () => {
    const { outputs } = IC_74LS125.evaluate(
      {
        1: 'W0', 2: 'W1',
        4: '0', 5: '0',
        10: '1', 9: 'X',
        13: 'Z', 12: '1',
      },
      undefined,
      { timeNs: 0 },
    )
    expect(outputs[3]).toBe('1')
    expect(outputs[6]).toBe('0')
    expect(outputs[8]).toBe('Z')
    expect(outputs[11]).toBe('X')
  })
})
