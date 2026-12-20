import { describe, expect, it } from 'vitest'
import { IC_74LS151 } from '../src/ics/74LS151'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const DATA_PINS = [4, 3, 2, 1, 15, 14, 13, 12]

describe('74LS151 8-to-1 Data Selector / Mux', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS151)
  })

  it('selects each of D0..D7 onto Y and inverted onto W', () => {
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
      const { outputs } = IC_74LS151.evaluate(inputs, undefined, { timeNs: 0 })
      expect(outputs[5]).toBe('1')
      expect(outputs[6]).toBe('0')

      inputs[DATA_PINS[sel]] = '0'
      const low = IC_74LS151.evaluate(inputs, undefined, { timeNs: 10 }).outputs
      expect(low[5]).toBe('0')
      expect(low[6]).toBe('1')
    }
  })

  it('forces Y=0, W=1 when G̅=1 and propagates X on floating strobe/select/data', () => {
    const dis = IC_74LS151.evaluate({ 7: '1', 9: 'Z', 10: 'X', 11: 'Z' }, undefined, { timeNs: 0 }).outputs
    expect(dis[5]).toBe('0')
    expect(dis[6]).toBe('1')

    const badG = IC_74LS151.evaluate({ 7: 'Z', 9: '0', 10: '0', 11: '0', 4: '1' }, undefined, { timeNs: 0 }).outputs
    expect(badG[5]).toBe('X')
    expect(badG[6]).toBe('X')

    const badD = IC_74LS151.evaluate({ 7: '0', 9: '0', 10: '0', 11: '0', 4: 'X' }, undefined, { timeNs: 0 }).outputs
    expect(badD[5]).toBe('X')
    expect(badD[6]).toBe('X')
  })
})
