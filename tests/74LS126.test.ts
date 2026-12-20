import { describe, expect, it } from 'vitest'
import { IC_74LS126 } from '../src/ics/74LS126'
import { verifyICDefinition } from './icContract.helper'

describe('74LS126 Quad Bus Buffer (Active-HIGH Tri-State)', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS126)
  })

  it('buffers A -> Y when OE=1, tri-states when OE=0, and handles weak/Z/X', () => {
    const { outputs } = IC_74LS126.evaluate(
      {
        1: 'W1', 2: 'W1',
        4: '1', 5: '0',
        10: '0', 9: 'X',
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
