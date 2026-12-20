import { describe, expect, it } from 'vitest'
import { IC_74LS257 } from '../src/ics/74LS257'
import { verifyICDefinition } from './icContract.helper'

describe('74LS257 Quad 2-to-1 Multiplexer with Tri-State Outputs', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS257)
  })

  it('routes A when S=0 and B when S=1', () => {
    const base = { 2: 'W1', 3: '0', 5: '0', 6: 'W1', 11: '1', 10: '0', 14: '0', 13: '1', 15: '0' } as const
    const selA = IC_74LS257.evaluate({ ...base, 1: '0' }, undefined, { timeNs: 0 }).outputs
    expect([selA[4], selA[7], selA[9], selA[12]]).toEqual(['1', '0', '1', '0'])

    const selB = IC_74LS257.evaluate({ ...base, 1: '1' }, undefined, { timeNs: 0 }).outputs
    expect([selB[4], selB[7], selB[9], selB[12]]).toEqual(['0', '1', '0', '1'])
  })

  it('tri-states all outputs when G̅=1 and propagates X on floating strobe/select/data', () => {
    const hiZ = IC_74LS257.evaluate({ 1: 'Z', 15: '1', 2: 'X', 3: '0', 5: '0', 6: '0', 11: '0', 10: '0', 14: '0', 13: '0' }, undefined, { timeNs: 0 }).outputs
    expect([hiZ[4], hiZ[7], hiZ[9], hiZ[12]]).toEqual(['Z', 'Z', 'Z', 'Z'])

    const bad = IC_74LS257.evaluate({ 1: '0', 15: '0', 2: 'X', 3: '0', 5: '0', 6: '0', 11: '0', 10: '0', 14: '0', 13: '0' }, undefined, { timeNs: 0 }).outputs
    expect(bad[4]).toBe('X')
    expect(bad[7]).toBe('0')
  })
})
