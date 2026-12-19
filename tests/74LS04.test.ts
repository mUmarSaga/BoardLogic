import { describe, expect, it } from 'vitest'
import { IC_74LS04 } from '../src/ics/74LS04'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

/**
 * Sample chip unit test — copy this file to `tests/<CHIP_ID>.test.ts` for each new IC.
 */
describe('74LS04 Hex Inverter', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS04)
  })

  it('inverts all 6 gates accurately for 0, 1, weak, and floating inputs', () => {
    const pairs: [number, number][] = [
      [1, 2],
      [3, 4],
      [5, 6],
      [9, 8],
      [11, 10],
      [13, 12],
    ]

    const inputs: Record<number, LogicLevel> = {
      1: '0',
      3: '1',
      5: 'W0',
      9: 'W1',
      11: 'Z',
      13: 'X',
    }

    const { outputs } = IC_74LS04.evaluate(inputs, undefined, { timeNs: 0 })

    expect(outputs[pairs[0][1]]).toBe('1') // !0  = 1
    expect(outputs[pairs[1][1]]).toBe('0') // !1  = 0
    expect(outputs[pairs[2][1]]).toBe('1') // !W0 = 1
    expect(outputs[pairs[3][1]]).toBe('0') // !W1 = 0
    expect(outputs[pairs[4][1]]).toBe('X') // !Z  = X
    expect(outputs[pairs[5][1]]).toBe('X') // !X  = X
  })
})
