import { describe, expect, it } from 'vitest'
import { IC_74LS158 } from '../src/ics/74LS158'
import { verifyICDefinition } from './icContract.helper'

describe('74LS158 Quad 2-to-1 Inverted Mux', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS158)
  })

  it('routes inverted A when S=0 and inverted B when S=1', () => {
    const base = { 2: 'W1', 3: '0', 5: '0', 6: 'W1', 11: '1', 10: '1', 14: '0', 13: '0', 15: '0' } as const
    const selA = IC_74LS158.evaluate({ ...base, 1: '0' }, undefined, { timeNs: 0 }).outputs
    expect([selA[4], selA[7], selA[9], selA[12]]).toEqual(['0', '1', '0', '1'])

    const selB = IC_74LS158.evaluate({ ...base, 1: '1' }, undefined, { timeNs: 0 }).outputs
    expect([selB[4], selB[7], selB[9], selB[12]]).toEqual(['1', '0', '0', '1'])
  })

  it('forces all outputs HIGH when G̅=1 and propagates X on floating strobe/select/data', () => {
    const dis = IC_74LS158.evaluate({ 1: 'Z', 15: '1', 2: 'X', 3: '0', 5: '0', 6: '0', 11: '0', 10: '0', 14: '0', 13: '0' }, undefined, { timeNs: 0 }).outputs
    expect([dis[4], dis[7], dis[9], dis[12]]).toEqual(['1', '1', '1', '1'])

    const bad = IC_74LS158.evaluate({ 1: '0', 15: '0', 2: 'Z', 3: '0', 5: '0', 6: '0', 11: '0', 10: '0', 14: '0', 13: '0' }, undefined, { timeNs: 0 }).outputs
    expect(bad[4]).toBe('X')
    expect(bad[7]).toBe('1')
  })
})
