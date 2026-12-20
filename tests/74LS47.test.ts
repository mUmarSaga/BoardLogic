import { describe, expect, it } from 'vitest'
import { IC_74LS47 } from '../src/ics/74LS47'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const SEG_PINS = [13, 12, 11, 10, 9, 15, 14] // a..g

function makeBcd(val: number, ltBar: LogicLevel = '1', biBar: LogicLevel = '1', rbiBar: LogicLevel = '1'): Record<number, LogicLevel> {
  return {
    7: val & 1 ? 'W1' : 'W0',
    1: val & 2 ? '1' : '0',
    2: val & 4 ? '1' : '0',
    6: val & 8 ? '1' : '0',
    3: ltBar,
    4: biBar,
    5: rbiBar,
  }
}

function litMask(outputs: Readonly<Record<number, LogicLevel>>): string {
  return SEG_PINS.map((p) => (outputs[p] === '0' ? '1' : '0')).join('')
}

describe('74LS47 BCD-to-7-Segment Decoder (Active-LOW)', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS47)
  })

  it('decodes digits 0..9 and 15 with active-LOW segment outputs', () => {
    const expected: Record<number, string> = {
      0: '1111110',
      1: '0110000',
      2: '1101101',
      3: '1111001',
      4: '0110011',
      5: '1011011',
      6: '0011111',
      7: '1110000',
      8: '1111111',
      9: '1110011',
      15: '0000000',
    }
    for (const [d, mask] of Object.entries(expected)) {
      const { outputs } = IC_74LS47.evaluate(makeBcd(Number(d)), undefined, { timeNs: 0 })
      expect(litMask(outputs)).toBe(mask)
      expect(outputs[4]).toBe('Z')
    }
  })

  it('supports BI̅ blanking, LT̅ lamp test, RBI̅ ripple blanking, and Z/X handling', () => {
    const blank = IC_74LS47.evaluate(makeBcd(8, '0', '0', '1'), undefined, { timeNs: 0 })
    expect(litMask(blank.outputs)).toBe('0000000')

    const lamp = IC_74LS47.evaluate(makeBcd(0, '0', '1', '0'), undefined, { timeNs: 0 })
    expect(litMask(lamp.outputs)).toBe('1111111')

    const ripple = IC_74LS47.evaluate(makeBcd(0, '1', '1', '0'), undefined, { timeNs: 0 })
    expect(litMask(ripple.outputs)).toBe('0000000')
    expect(ripple.outputs[4]).toBe('0')

    const bad = IC_74LS47.evaluate({ ...makeBcd(3), 7: 'Z' }, undefined, { timeNs: 0 })
    for (const p of SEG_PINS) expect(bad.outputs[p]).toBe('X')
  })
})
