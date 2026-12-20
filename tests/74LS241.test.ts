import { describe, expect, it } from 'vitest'
import { IC_74LS241 } from '../src/ics/74LS241'
import { verifyICDefinition } from './icContract.helper'

describe('74LS241 Octal Non-Inverting Buffer (1G̅ / 2G)', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS241)
  })

  it('uses active-LOW 1G̅ for bank 1 and active-HIGH 2G for bank 2', () => {
    const res1 = IC_74LS241.evaluate(
      {
        1: 'W0', 2: 'W1', 4: '0', 6: '1', 8: 'W0',
        19: '0', 11: '0', 13: '1', 15: 'X', 17: 'Z',
      },
      undefined,
      { timeNs: 0 },
    ).outputs
    expect([res1[18], res1[16], res1[14], res1[12]]).toEqual(['1', '0', '1', '0'])
    expect([res1[9], res1[7], res1[5], res1[3]]).toEqual(['Z', 'Z', 'Z', 'Z'])

    const res2 = IC_74LS241.evaluate(
      {
        1: '1', 2: '0', 4: '0', 6: '0', 8: '0',
        19: 'W1', 11: '0', 13: '1', 15: 'Z', 17: 'W1',
      },
      undefined,
      { timeNs: 10 },
    ).outputs
    expect([res2[18], res2[16], res2[14], res2[12]]).toEqual(['Z', 'Z', 'Z', 'Z'])
    expect([res2[9], res2[7], res2[5], res2[3]]).toEqual(['0', '1', 'X', '1'])

    const bad = IC_74LS241.evaluate(
      { 1: 'Z', 19: 'X', 2: '0', 4: '0', 6: '0', 8: '0', 11: '0', 13: '0', 15: '0', 17: '0' },
      undefined,
      { timeNs: 20 },
    ).outputs
    expect(bad[18]).toBe('X')
    expect(bad[9]).toBe('X')
  })
})
