import { describe, expect, it } from 'vitest'
import { IC_74LS153 } from '../src/ics/74LS153'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const M1 = [6, 5, 4, 3]
const M2 = [10, 11, 12, 13]

describe('74LS153 Dual 4-to-1 Data Selector / Mux', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS153)
  })

  it('selects independently enabled halves across all 4 select combinations', () => {
    for (let sel = 0; sel < 4; sel++) {
      const inputs: Record<number, LogicLevel> = {
        1: 'W0', 15: '0',
        14: sel & 1 ? 'W1' : 'W0',
        2: sel & 2 ? '1' : '0',
      }
      M1.forEach((p, i) => { inputs[p] = i === sel ? '1' : '0' })
      M2.forEach((p, i) => { inputs[p] = i === sel ? '0' : '1' })
      const { outputs } = IC_74LS153.evaluate(inputs, undefined, { timeNs: 0 })
      expect(outputs[7]).toBe('1')
      expect(outputs[9]).toBe('0')
    }
  })

  it('forces Y=0 when disabled and propagates X on floating strobe/select/data', () => {
    const dis = IC_74LS153.evaluate({ 1: '1', 15: '0', 14: '0', 2: '0', 6: '1', 10: '1' }, undefined, { timeNs: 0 }).outputs
    expect(dis[7]).toBe('0')
    expect(dis[9]).toBe('1')

    const bad = IC_74LS153.evaluate({ 1: 'Z', 15: '0', 14: '0', 2: '0', 10: 'X' }, undefined, { timeNs: 0 }).outputs
    expect(bad[7]).toBe('X')
    expect(bad[9]).toBe('X')
  })
})
