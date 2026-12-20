import { describe, expect, it } from 'vitest'
import { IC_74LS283 } from '../src/ics/74LS283'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

function setInputs(a: number, b: number, c0: number, weak = false): Record<number, LogicLevel> {
  const hi: LogicLevel = weak ? 'W1' : '1'
  const lo: LogicLevel = weak ? 'W0' : '0'
  return {
    5: a & 1 ? hi : lo, // A1
    3: a & 2 ? hi : lo, // A2
    14: a & 4 ? hi : lo, // A3
    12: a & 8 ? hi : lo, // A4
    6: b & 1 ? hi : lo, // B1
    2: b & 2 ? hi : lo, // B2
    15: b & 4 ? hi : lo, // B3
    11: b & 8 ? hi : lo, // B4
    7: c0 ? hi : lo, // C0
  }
}

function readResult(outputs: Readonly<Record<number, LogicLevel>>): number {
  return (
    (outputs[4] === '1' ? 1 : 0) | // S1
    (outputs[1] === '1' ? 2 : 0) | // S2
    (outputs[13] === '1' ? 4 : 0) | // S3
    (outputs[10] === '1' ? 8 : 0) | // S4
    (outputs[9] === '1' ? 16 : 0) // C4
  )
}

describe('74LS283 4-Bit Binary Full Adder', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS283)
  })

  it('computes the full 512-entry truth table (A: 0..15, B: 0..15, C0: 0..1)', () => {
    for (let a = 0; a < 16; a++) {
      for (let b = 0; b < 16; b++) {
        for (let c0 = 0; c0 <= 1; c0++) {
          const { outputs } = IC_74LS283.evaluate(setInputs(a, b, c0), undefined, { timeNs: 0 })
          expect(readResult(outputs)).toBe(a + b + c0)
        }
      }
    }
  })

  it('handles weak logic levels properly', () => {
    const { outputs } = IC_74LS283.evaluate(setInputs(9, 7, 1, true), undefined, { timeNs: 0 })
    expect(readResult(outputs)).toBe(17)
  })

  it('propagates X cleanly on floating/contended inputs while preserving forced carries', () => {
    // A1=1, B1=1, C0=Z -> S1=X, carry forced to 1 -> upper bits still exact.
    const forced1 = IC_74LS283.evaluate(
      { ...setInputs(1, 1, 0), 7: 'Z' },
      undefined,
      { timeNs: 0 },
    )
    expect(forced1.outputs[4]).toBe('X')
    expect(forced1.outputs[1]).toBe('1')
    expect(forced1.outputs[13]).toBe('0')
    expect(forced1.outputs[10]).toBe('0')
    expect(forced1.outputs[9]).toBe('0')

    // A=15 (1111), B=0 (0000), C0=X -> carry is unknown and ripples X through all stages.
    const unforced = IC_74LS283.evaluate(
      { ...setInputs(15, 0, 0), 7: 'X' },
      undefined,
      { timeNs: 0 },
    )
    for (const p of [4, 1, 13, 10, 9]) {
      expect(unforced.outputs[p]).toBe('X')
    }

    // A=1 (0001), B=0 (0000), C0=X -> C2 is forced to 0 by A2=B2=0, so S3/S4/C4 stay 0.
    const killed = IC_74LS283.evaluate(
      { ...setInputs(1, 0, 0), 7: 'X' },
      undefined,
      { timeNs: 0 },
    )
    expect(killed.outputs[4]).toBe('X')
    expect(killed.outputs[1]).toBe('X')
    expect(killed.outputs[13]).toBe('0')
    expect(killed.outputs[10]).toBe('0')
    expect(killed.outputs[9]).toBe('0')
  })
})
