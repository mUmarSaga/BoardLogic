import { describe, expect, it } from 'vitest'
import { IC_74LS138 } from '../src/ics/74LS138'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const OUTPUT_PINS = [15, 14, 13, 12, 11, 10, 9, 7] // Y0̅..Y7̅

describe('74LS138 3-to-8 Line Decoder', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS138)
  })

  it('decodes all 8 addresses (0..7) with active-LOW outputs when enabled', () => {
    for (let addr = 0; addr < 8; addr++) {
      const inputs: Record<number, LogicLevel> = {
        1: (addr & 1) ? '1' : '0', // A
        2: (addr & 2) ? '1' : '0', // B
        3: (addr & 4) ? '1' : '0', // C
        4: '0', // G2A̅
        5: '0', // G2B̅
        6: '1', // G1
      }
      const { outputs } = IC_74LS138.evaluate(inputs, undefined, { timeNs: 0 })
      for (let i = 0; i < 8; i++) {
        expect(outputs[OUTPUT_PINS[i]]).toBe(i === addr ? '0' : '1')
      }
    }
  })

  it('forces all outputs HIGH whenever any enable pin disables the chip', () => {
    const disabledCases: Record<number, LogicLevel>[] = [
      { 1: '0', 2: '0', 3: '0', 4: '0', 5: '0', 6: '0' }, // G1 = 0
      { 1: '1', 2: '1', 3: '1', 4: '1', 5: '0', 6: '1' }, // G2A̅ = 1
      { 1: 'Z', 2: 'X', 3: 'Z', 4: '0', 5: '1', 6: '1' }, // G2B̅ = 1 dominates floating A/B/C
    ]

    for (const inputs of disabledCases) {
      const { outputs } = IC_74LS138.evaluate(inputs, undefined, { timeNs: 0 })
      for (const pin of OUTPUT_PINS) {
        expect(outputs[pin]).toBe('1')
      }
    }
  })

  it('outputs X when enabled with floating/contended select inputs', () => {
    const { outputs } = IC_74LS138.evaluate(
      { 1: 'Z', 2: '0', 3: '0', 4: '0', 5: '0', 6: '1' },
      undefined,
      { timeNs: 0 },
    )
    for (const pin of OUTPUT_PINS) {
      expect(outputs[pin]).toBe('X')
    }
  })
})