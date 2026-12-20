import { toBoolean } from '../engine/logic'
import type { ICDef } from './types'

/**
 * 74LS85 — 4-Bit Magnitude Comparator.
 * TI SN74LS85 DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * Compares unsigned 4-bit inputs A (A0..A3 = pins 10, 12, 13, 15) and
 * B (B0..B3 = pins 9, 11, 14, 1). When A = B, resolves via cascade inputs
 * IA>B (pin 4), IA=B (pin 3), IA<B (pin 2) per TI SN74LS85 function table.
 * Outputs: OA>B (pin 5), OA=B (pin 6), OA<B (pin 7).
 */
const A_PINS: readonly number[] = [10, 12, 13, 15] // A0..A3
const B_PINS: readonly number[] = [9, 11, 14, 1] // B0..B3

export const IC_74LS85: ICDef = {
  id: '74LS85',
  name: '4-Bit Magnitude Comparator',
  category: 'alu',
  pinsPerSide: 8,
  propagationDelayNs: 22,
  pins: [
    { pin: 1, label: 'B3', role: 'INPUT' },
    { pin: 2, label: 'IA<B', role: 'INPUT' },
    { pin: 3, label: 'IA=B', role: 'INPUT' },
    { pin: 4, label: 'IA>B', role: 'INPUT' },
    { pin: 5, label: 'OA>B', role: 'OUTPUT' },
    { pin: 6, label: 'OA=B', role: 'OUTPUT' },
    { pin: 7, label: 'OA<B', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'B0', role: 'INPUT' },
    { pin: 10, label: 'A0', role: 'INPUT' },
    { pin: 11, label: 'B1', role: 'INPUT' },
    { pin: 12, label: 'A1', role: 'INPUT' },
    { pin: 13, label: 'A2', role: 'INPUT' },
    { pin: 14, label: 'B2', role: 'INPUT' },
    { pin: 15, label: 'A3', role: 'INPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    // Compare from MSB (bit 3) down to LSB (bit 0) so higher-order inequality dominates Z/X lower bits.
    for (let i = 3; i >= 0; i--) {
      const a = toBoolean(inputs[A_PINS[i]])
      const b = toBoolean(inputs[B_PINS[i]])
      if (a === null || b === null) {
        return { outputs: { 5: 'X', 6: 'X', 7: 'X' } }
      }
      if (a && !b) return { outputs: { 5: '1', 6: '0', 7: '0' } }
      if (!a && b) return { outputs: { 5: '0', 6: '0', 7: '1' } }
    }

    // A === B: evaluate cascade inputs per TI SN74LS85 function table.
    const iLt = toBoolean(inputs[2])
    const iEq = toBoolean(inputs[3])
    const iGt = toBoolean(inputs[4])

    if (iEq === true) return { outputs: { 5: '0', 6: '1', 7: '0' } }
    if (iEq === null || iLt === null || iGt === null) {
      return { outputs: { 5: 'X', 6: 'X', 7: 'X' } }
    }
    if (iGt && !iLt) return { outputs: { 5: '1', 6: '0', 7: '0' } }
    if (!iGt && iLt) return { outputs: { 5: '0', 6: '0', 7: '1' } }
    if (iGt && iLt) return { outputs: { 5: '0', 6: '0', 7: '0' } }
    // Both iGt=0 and iLt=0 (and iEq=0)
    return { outputs: { 5: '1', 6: '0', 7: '1' } }
  },
}
