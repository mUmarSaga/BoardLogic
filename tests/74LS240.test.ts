import { describe, expect, it } from 'vitest'
import { IC_74LS240 } from '../src/ics/74LS240'
import { verifyICDefinition } from './icContract.helper'

describe('74LS240 Octal Inverting Buffer / Line Driver', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS240)
  })

  it('inverts both independently enabled 4-bit banks and tri-states when disabled', () => {
    const { outputs } = IC_74LS240.evaluate(
      {
        1: 'W0', 2: 'W1', 4: '0', 6: '1', 8: 'W0',
        19: '1', 11: '0', 13: '1', 15: 'X', 17: 'Z',
      },
      undefined,
      { timeNs: 0 },
    )
    expect([outputs[18], outputs[16], outputs[14], outputs[12]]).toEqual(['0', '1', '0', '1'])
    expect([outputs[9], outputs[7], outputs[5], outputs[3]]).toEqual(['Z', 'Z', 'Z', 'Z'])

    const b2 = IC_74LS240.evaluate(
      {
        1: 'Z', 2: '0', 4: '0', 6: '0', 8: '0',
        19: '0', 11: '0', 13: '1', 15: 'Z', 17: 'W1',
      },
      undefined,
      { timeNs: 10 },
    ).outputs
    expect([b2[18], b2[16], b2[14], b2[12]]).toEqual(['X', 'X', 'X', 'X'])
    expect([b2[9], b2[7], b2[5], b2[3]]).toEqual(['1', '0', 'X', '0'])
  })
})
