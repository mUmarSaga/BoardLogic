import { describe, expect, it } from 'vitest'
import { IC_74LS244 } from '../src/ics/74LS244'
import { verifyICDefinition } from './icContract.helper'

describe('74LS244 Octal Buffer / Line Driver', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS244)
  })

  it('buffers both independently enabled active-LOW banks and tri-states when disabled', () => {
    const res1 = IC_74LS244.evaluate(
      {
        1: 'W0', 2: 'W1', 4: '0', 6: '1', 8: 'W0',
        19: '1', 11: '0', 13: '1', 15: 'X', 17: 'Z',
      },
      undefined,
      { timeNs: 0 },
    ).outputs
    expect([res1[18], res1[16], res1[14], res1[12]]).toEqual(['1', '0', '1', '0'])
    expect([res1[9], res1[7], res1[5], res1[3]]).toEqual(['Z', 'Z', 'Z', 'Z'])

    const res2 = IC_74LS244.evaluate(
      {
        1: 'Z', 2: '0', 4: '0', 6: '0', 8: '0',
        19: '0', 11: '0', 13: '1', 15: 'Z', 17: 'W1',
      },
      undefined,
      { timeNs: 10 },
    ).outputs
    expect([res2[18], res2[16], res2[14], res2[12]]).toEqual(['X', 'X', 'X', 'X'])
    expect([res2[9], res2[7], res2[5], res2[3]]).toEqual(['0', '1', 'X', '1'])
  })
})
