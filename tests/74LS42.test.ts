import { describe, expect, it } from 'vitest'
import { IC_74LS42 } from '../src/ics/74LS42'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const OUT_PINS = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11]

describe('74LS42 4-to-10 BCD-to-Decimal Decoder', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS42)
  })

  it('decodes all 16 BCD inputs (0..9 one-hot LOW, 10..15 all HIGH)', () => {
    for (let v = 0; v < 16; v++) {
      const inputs: Record<number, LogicLevel> = {
        15: v & 1 ? 'W1' : 'W0',
        14: v & 2 ? '1' : '0',
        13: v & 4 ? '1' : '0',
        12: v & 8 ? '1' : '0',
      }
      const { outputs } = IC_74LS42.evaluate(inputs, undefined, { timeNs: 0 })
      OUT_PINS.forEach((p, i) => {
        expect(outputs[p]).toBe(v < 10 && i === v ? '0' : '1')
      })
    }
  })

  it('propagates X on floating or contended address input', () => {
    const { outputs } = IC_74LS42.evaluate({ 15: 'Z', 14: '0', 13: '0', 12: '0' }, undefined, { timeNs: 0 })
    for (const p of OUT_PINS) expect(outputs[p]).toBe('X')
  })
})
