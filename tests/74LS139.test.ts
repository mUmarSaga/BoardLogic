import { describe, expect, it } from 'vitest'
import { IC_74LS139 } from '../src/ics/74LS139'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const Y1 = [4, 5, 6, 7] // 1Y0̅..1Y3̅
const Y2 = [12, 11, 10, 9] // 2Y0̅..2Y3̅

describe('74LS139 Dual 2-to-4 Line Decoder', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS139)
  })

  it('decodes all 4 addresses independently on both halves when enabled', () => {
    for (let addr1 = 0; addr1 < 4; addr1++) {
      const addr2 = 3 - addr1
      const inputs: Record<number, LogicLevel> = {
        1: '0',
        2: addr1 & 1 ? '1' : '0',
        3: addr1 & 2 ? '1' : '0',
        15: 'W0',
        14: addr2 & 1 ? 'W1' : 'W0',
        13: addr2 & 2 ? 'W1' : 'W0',
      }
      const { outputs } = IC_74LS139.evaluate(inputs, undefined, { timeNs: 0 })
      for (let i = 0; i < 4; i++) {
        expect(outputs[Y1[i]]).toBe(i === addr1 ? '0' : '1')
        expect(outputs[Y2[i]]).toBe(i === addr2 ? '0' : '1')
      }
    }
  })

  it('forces only the disabled half HIGH and dominates floating selects', () => {
    const { outputs } = IC_74LS139.evaluate(
      {
        1: '1', // half 1 disabled
        2: 'Z',
        3: 'X',
        15: '0', // half 2 enabled
        14: '0',
        13: '1', // select 2Y2̅
      },
      undefined,
      { timeNs: 0 },
    )
    for (const p of Y1) expect(outputs[p]).toBe('1')
    expect(outputs[12]).toBe('1')
    expect(outputs[11]).toBe('1')
    expect(outputs[10]).toBe('0')
    expect(outputs[9]).toBe('1')
  })

  it('outputs X on floating/contended enable or select inputs', () => {
    const { outputs } = IC_74LS139.evaluate(
      {
        1: 'Z', // unknown enable
        2: '0',
        3: '0',
        15: '0', // enabled
        14: 'X', // contended select
        13: '0',
      },
      undefined,
      { timeNs: 0 },
    )
    for (const p of Y1) expect(outputs[p]).toBe('X')
    for (const p of Y2) expect(outputs[p]).toBe('X')
  })
})
