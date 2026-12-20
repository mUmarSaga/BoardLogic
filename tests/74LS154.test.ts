import { describe, expect, it } from 'vitest'
import { IC_74LS154 } from '../src/ics/74LS154'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const OUT_PINS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17]

describe('74LS154 4-to-16 Line Decoder / Demultiplexer', () => {
  it('passes the standard ICDef contract check and uses wide DIP-24', () => {
    verifyICDefinition(IC_74LS154)
    expect(IC_74LS154.rowSpan).toBe(6)
    expect(IC_74LS154.pinsPerSide).toBe(12)
  })

  it('decodes all 16 lines active-LOW when enabled', () => {
    for (let sel = 0; sel < 16; sel++) {
      const inputs: Record<number, LogicLevel> = {
        18: 'W0', 19: '0',
        23: sel & 1 ? 'W1' : 'W0',
        22: sel & 2 ? '1' : '0',
        21: sel & 4 ? '1' : '0',
        20: sel & 8 ? '1' : '0',
      }
      const { outputs } = IC_74LS154.evaluate(inputs, undefined, { timeNs: 0 })
      OUT_PINS.forEach((p, i) => {
        expect(outputs[p]).toBe(i === sel ? '0' : '1')
      })
    }
  })

  it('forces all outputs HIGH when disabled and propagates X on floating enable/select', () => {
    const dis = IC_74LS154.evaluate({ 18: '1', 19: 'Z', 20: 'X', 21: '0', 22: '0', 23: '0' }, undefined, { timeNs: 0 }).outputs
    for (const p of OUT_PINS) expect(dis[p]).toBe('1')

    const bad = IC_74LS154.evaluate({ 18: '0', 19: 'Z', 20: '0', 21: '0', 22: '0', 23: '0' }, undefined, { timeNs: 0 }).outputs
    for (const p of OUT_PINS) expect(bad[p]).toBe('X')
  })
})
