import { describe, expect, it } from 'vitest'
import { IC_74LS85 } from '../src/ics/74LS85'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const A_PINS = [10, 12, 13, 15]
const B_PINS = [9, 11, 14, 1]

function cmp(a: number, b: number, iGt: LogicLevel = '0', iEq: LogicLevel = '1', iLt: LogicLevel = '0') {
  const inputs: Record<number, LogicLevel> = { 4: iGt, 3: iEq, 2: iLt }
  A_PINS.forEach((p, i) => { inputs[p] = a & (1 << i) ? '1' : '0' })
  B_PINS.forEach((p, i) => { inputs[p] = b & (1 << i) ? '1' : '0' })
  const o = IC_74LS85.evaluate(inputs, undefined, { timeNs: 0 }).outputs
  return [o[5], o[6], o[7]]
}

describe('74LS85 4-Bit Magnitude Comparator', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS85)
  })

  it('compares all 256 pairs of 4-bit unsigned numbers accurately', () => {
    for (let a = 0; a < 16; a++) {
      for (let b = 0; b < 16; b++) {
        const expected = a > b ? ['1', '0', '0'] : a < b ? ['0', '0', '1'] : ['0', '1', '0']
        expect(cmp(a, b)).toEqual(expected)
      }
    }
  })

  it('implements all TI SN74LS85 cascade states when A === B', () => {
    expect(cmp(7, 7, '1', '0', '0')).toEqual(['1', '0', '0'])
    expect(cmp(7, 7, '0', '0', '1')).toEqual(['0', '0', '1'])
    expect(cmp(7, 7, '1', '1', '1')).toEqual(['0', '1', '0'])
    expect(cmp(7, 7, '1', '0', '1')).toEqual(['0', '0', '0'])
    expect(cmp(7, 7, '0', '0', '0')).toEqual(['1', '0', '1'])
  })

  it('allows MSB inequality to dominate lower Z/X bits and propagates X otherwise', () => {
    const inputs: Record<number, LogicLevel> = { 15: 'W1', 1: 'W0', 10: 'Z', 9: 'X', 12: '0', 11: '0', 13: '0', 14: '0', 4: '0', 3: '1', 2: '0' }
    const o = IC_74LS85.evaluate(inputs, undefined, { timeNs: 0 }).outputs
    expect([o[5], o[6], o[7]]).toEqual(['1', '0', '0'])

    const bad = IC_74LS85.evaluate({ ...inputs, 1: 'Z' }, undefined, { timeNs: 0 }).outputs
    expect([bad[5], bad[6], bad[7]]).toEqual(['X', 'X', 'X'])
  })
})
