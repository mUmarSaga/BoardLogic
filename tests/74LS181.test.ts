import { describe, expect, it } from 'vitest'
import { IC_74LS181 } from '../src/ics/74LS181'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const A_PINS = [2, 23, 21, 19]
const B_PINS = [1, 22, 20, 18]
const F_PINS = [9, 10, 11, 13]

function runAlu(a: number, b: number, s: number, m: boolean, cn: boolean) {
  const inputs: Record<number, LogicLevel> = {
    6: s & 1 ? '1' : '0',
    5: s & 2 ? '1' : '0',
    4: s & 4 ? '1' : '0',
    3: s & 8 ? '1' : '0',
    8: m ? '1' : '0',
    7: cn ? '1' : '0',
  }
  A_PINS.forEach((p, i) => { inputs[p] = a & (1 << i) ? '1' : '0' })
  B_PINS.forEach((p, i) => { inputs[p] = b & (1 << i) ? '1' : '0' })
  const { outputs } = IC_74LS181.evaluate(inputs, undefined, { timeNs: 0 })
  let f = 0
  F_PINS.forEach((p, i) => { if (outputs[p] === '1') f |= 1 << i })
  return { f, aEqB: outputs[14], pBar: outputs[15], cn4: outputs[16], gBar: outputs[17] }
}

describe('74LS181 4-Bit Arithmetic Logic Unit', () => {
  it('passes the standard ICDef contract check and uses wide DIP-24', () => {
    verifyICDefinition(IC_74LS181)
    expect(IC_74LS181.rowSpan).toBe(6)
    expect(IC_74LS181.pinsPerSide).toBe(12)
  })

  it('matches all 16 TI SN74LS181 logic modes (M=1)', () => {
    const logicOps: ((a: number, b: number) => number)[] = [
      (a) => ~a & 0xf, // 0: A̅
      (a, b) => ~(a | b) & 0xf, // 1: (A+B)̅
      (a, b) => (~a & b) & 0xf, // 2: A̅B
      () => 0, // 3: 0
      (a, b) => ~(a & b) & 0xf, // 4: (AB)̅
      (_, b) => ~b & 0xf, // 5: B̅
      (a, b) => (a ^ b) & 0xf, // 6: A⊕B
      (a, b) => (a & ~b) & 0xf, // 7: AB̅
      (a, b) => (~a | b) & 0xf, // 8: A̅+B
      (a, b) => ~(a ^ b) & 0xf, // 9: (A⊕B)̅
      (_, b) => b & 0xf, // 10: B
      (a, b) => (a & b) & 0xf, // 11: AB
      () => 0xf, // 12: 1
      (a, b) => (a | ~b) & 0xf, // 13: A+B̅
      (a, b) => (a | b) & 0xf, // 14: A+B
      (a) => a & 0xf, // 15: A
    ]

    for (let s = 0; s < 16; s++) {
      for (const [a, b] of [[0x0, 0x0], [0xa, 0x5], [0xc, 0x6], [0xf, 0x3]] as const) {
        const res = runAlu(a, b, s, true, true)
        expect(res.f).toBe(logicOps[s](a, b))
      }
    }
  })

  it('matches all 16 TI SN74LS181 arithmetic modes (M=0, Cn=1 and Cn=0)', () => {
    const arithOps: ((a: number, b: number) => number)[] = [
      (a) => a, // 0: A
      (a, b) => a | b, // 1: A+B
      (a, b) => a | (~b & 0xf), // 2: A+B̅
      () => -1, // 3: MINUS 1 (2's comp)
      (a, b) => a + (a & (~b & 0xf)), // 4: A plus AB̅
      (a, b) => (a | b) + (a & (~b & 0xf)), // 5: (A+B) plus AB̅
      (a, b) => a - b - 1, // 6: A minus B minus 1
      (a, b) => (a & (~b & 0xf)) - 1, // 7: AB̅ minus 1
      (a, b) => a + (a & b), // 8: A plus AB
      (a, b) => a + b, // 9: A plus B
      (a, b) => (a | (~b & 0xf)) + (a & b), // 10: (A+B̅) plus AB
      (a, b) => (a & b) - 1, // 11: AB minus 1
      (a) => a + a, // 12: A plus A
      (a, b) => (a | b) + a, // 13: (A+B) plus A
      (a, b) => (a | (~b & 0xf)) + a, // 14: (A+B̅) plus A
      (a) => a - 1, // 15: A minus 1
    ]

    for (let s = 0; s < 16; s++) {
      for (const a of [0, 5, 9, 15]) {
        for (const b of [0, 3, 9, 12]) {
          expect(runAlu(a, b, s, false, true).f).toBe(arithOps[s](a, b) & 0xf)
          expect(runAlu(a, b, s, false, false).f).toBe((arithOps[s](a, b) + 1) & 0xf)
        }
      }
    }
  })

  it('asserts A=B, Cn+4, P̅, G̅ accurately and propagates X on floating inputs', () => {
    // ADD 0xF + 0x1 (Cn=1): F=0x0, carry out (Cn+4=0), P̅=0, G̅=0
    const ovf = runAlu(0xf, 0x1, 9, false, true)
    expect(ovf.f).toBe(0)
    expect(ovf.cn4).toBe('0')
    expect(ovf.pBar).toBe('0')
    expect(ovf.gBar).toBe('0')
    expect(ovf.aEqB).toBe('0')

    // SUB 0x7 - 0x7 - 1 (Cn=1): F=0xF, so A=B is HIGH
    const eq = runAlu(0x7, 0x7, 6, false, true)
    expect(eq.f).toBe(0xf)
    expect(eq.aEqB).toBe('1')

    // Floating input yields X
    const bad = IC_74LS181.evaluate({ 1: '0', 2: 'Z', 3: '0', 4: '0', 5: '0', 6: '0', 7: '1', 8: '1', 18: '0', 19: '0', 20: '0', 21: '0', 22: '0', 23: '0' }, undefined, { timeNs: 0 }).outputs
    for (const p of [9, 10, 11, 13, 14, 15, 16, 17]) expect(bad[p]).toBe('X')
  })
})
