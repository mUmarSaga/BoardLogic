import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS181 — 4-Bit Arithmetic Logic Unit / Function Generator.
 * TI SN74LS181 DIP-24 (600-mil, rowSpan: 6) pinout: pin 12 = GND, pin 24 = VCC.
 *
 * Implements the exact TI SN74LS181 Active-HIGH Data Function Table (Table 2):
 * - A0..A3: pins 2, 23, 21, 19
 * - B0..B3: pins 1, 22, 20, 18
 * - S0..S3: pins 6, 5, 4, 3
 * - M (pin 8): HIGH = Logic mode (16 ops), LOW = Arithmetic mode (16 ops)
 * - Cn (pin 7): active-LOW carry-in (1 = no carry / +0, 0 = carry-in / +1)
 * - F0..F3: pins 9, 10, 11, 13
 * - A=B (pin 14): active-HIGH when F3 & F2 & F1 & F0 = 1
 * - P̅ (pin 15): active-LOW group propagate
 * - Cn+4 (pin 16): active-LOW carry-out
 * - G̅ (pin 17): active-LOW group generate
 *
 * Gate-level equations per bit i:
 *   g_i = (a_i & b_i & S3) | (a_i & !b_i & S2)
 *   p_i = a_i | (b_i & S0) | (!b_i & S1)
 *   carry_0 = Cn; carry_{i+1} = !g_i & (!p_i | carry_i)
 *   F_i = (!p_i ^ g_i) ^ (!M & carry_i)
 */
const A_PINS: readonly number[] = [2, 23, 21, 19] // A0..A3
const B_PINS: readonly number[] = [1, 22, 20, 18] // B0..B3
const F_PINS: readonly number[] = [9, 10, 11, 13] // F0..F3

export const IC_74LS181: ICDef = {
  id: '74LS181',
  name: '4-Bit Arithmetic Logic Unit',
  category: 'alu',
  pinsPerSide: 12,
  rowSpan: 6,
  propagationDelayNs: 28,
  pins: [
    { pin: 1, label: 'B0', role: 'INPUT' },
    { pin: 2, label: 'A0', role: 'INPUT' },
    { pin: 3, label: 'S3', role: 'INPUT' },
    { pin: 4, label: 'S2', role: 'INPUT' },
    { pin: 5, label: 'S1', role: 'INPUT' },
    { pin: 6, label: 'S0', role: 'INPUT' },
    { pin: 7, label: 'Cn', role: 'INPUT' },
    { pin: 8, label: 'M', role: 'INPUT' },
    { pin: 9, label: 'F0', role: 'OUTPUT' },
    { pin: 10, label: 'F1', role: 'OUTPUT' },
    { pin: 11, label: 'F2', role: 'OUTPUT' },
    { pin: 12, label: 'GND', role: 'GND' },
    { pin: 13, label: 'F3', role: 'OUTPUT' },
    { pin: 14, label: 'A=B', role: 'OUTPUT' },
    { pin: 15, label: 'P̅', role: 'OUTPUT' },
    { pin: 16, label: 'Cn+4', role: 'OUTPUT' },
    { pin: 17, label: 'G̅', role: 'OUTPUT' },
    { pin: 18, label: 'B3', role: 'INPUT' },
    { pin: 19, label: 'A3', role: 'INPUT' },
    { pin: 20, label: 'B2', role: 'INPUT' },
    { pin: 21, label: 'A2', role: 'INPUT' },
    { pin: 22, label: 'B1', role: 'INPUT' },
    { pin: 23, label: 'A1', role: 'INPUT' },
    { pin: 24, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const s0 = toBoolean(inputs[6])
    const s1 = toBoolean(inputs[5])
    const s2 = toBoolean(inputs[4])
    const s3 = toBoolean(inputs[3])
    const cn = toBoolean(inputs[7])
    const m = toBoolean(inputs[8])

    const aBits = A_PINS.map((p) => toBoolean(inputs[p]))
    const bBits = B_PINS.map((p) => toBoolean(inputs[p]))

    if (
      s0 === null || s1 === null || s2 === null || s3 === null ||
      m === null || (!m && cn === null) ||
      aBits.some((v) => v === null) || bBits.some((v) => v === null)
    ) {
      return {
        outputs: {
          9: 'X', 10: 'X', 11: 'X', 13: 'X',
          14: 'X', 15: 'X', 16: 'X', 17: 'X',
        },
      }
    }

    const p: boolean[] = []
    const g: boolean[] = []
    for (let i = 0; i < 4; i++) {
      const a = aBits[i]!
      const b = bBits[i]!
      p.push(a || (b && s0) || (!b && s1))
      g.push((a && b && s3) || (a && !b && s2))
    }

    const outputs: Record<number, LogicLevel> = {}
    let carry = cn ?? true // in logic mode carry is masked out by !m
    let allOne = true

    for (let i = 0; i < 4; i++) {
      const f = (!p[i] !== g[i]) !== (!m && carry)
      outputs[F_PINS[i]] = fromBoolean(f)
      if (!f) allOne = false
      carry = !g[i] && (!p[i] || carry)
    }

    const pGrp = p[3] && p[2] && p[1] && p[0]
    const gGrp = g[3] || (p[3] && g[2]) || (p[3] && p[2] && g[1]) || (p[3] && p[2] && p[1] && g[0])

    outputs[14] = fromBoolean(allOne) // A=B
    outputs[15] = fromBoolean(!pGrp) // P̅
    outputs[17] = fromBoolean(!gGrp) // G̅
    outputs[16] = cn === null ? 'X' : fromBoolean(!(gGrp || (pGrp && !cn))) // Cn+4

    return { outputs }
  },
}
