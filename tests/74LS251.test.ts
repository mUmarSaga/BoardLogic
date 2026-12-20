import { describe, expect, it } from 'vitest'
import { IC_74LS251 } from '../src/ics/74LS251'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const DATA_PINS = [4, 3, 2, 1, 15, 14, 13, 12]

describe('74LS251 8-to-1 Multiplexer with Tri-State Outputs', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS251)
  })

  it('selects D0..D7 onto Y and inverted onto W when enabled', () => {
    for (let sel = 0; sel < 8; sel++) {
      const inputs: Record<number, LogicLevel> = {
        7: 'W0',
        11: sel & 1 ? 'W1' : 'W0',
        10: sel & 2 ? '1' : '0',
        9: sel & 4 ? '1' : '0',
      }
      DATA_PINS.forEach((p, i) => {
        inputs[p] = i === sel ? '1' : '0'
      })
      const { outputs } = IC_74LS251.evaluate(inputs, undefined, { timeNs: 0 })
      expect(outputs[5]).toBe('1')
      expect(outputs[6]).toBe('0')
    }
  })

  it('tri-states Y and W when G̅=1 and propagates X on floating strobe/select/data', () => {
    const hiZ = IC_74LS251.evaluate({ 7: '1', 9: 'Z', 10: 'X', 11: 'Z' }, undefined, { timeNs: 0 }).outputs
    expect(hiZ[5]).toBe('Z')
    expect(hiZ[6]).toBe('Z')

    const bad = IC_74LS251.evaluate({ 7: 'Z', 9: '0', 10: '0', 11: '0', 4: '1' }, undefined, { timeNs: 0 }).outputs
    expect(bad[5]).toBe('X')
    expect(bad[6]).toBe('X')
  })
})
