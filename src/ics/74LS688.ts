import { toBoolean } from '../engine/logic'
import type { ICDef } from './types'

/**
 * 74LS688 — 8-Bit Magnitude / Identity Comparator.
 * TI SN74LS688 DIP-20 pinout: pin 10 = GND, pin 20 = VCC.
 *
 * - G̅ (pin 1): active-LOW enable; HIGH forces P=Q̅ (pin 19) = '1'.
 * - P0..P7 (pins 2, 4, 6, 8, 11, 13, 15, 17) vs Q0..Q7 (pins 3, 5, 7, 9, 12, 14, 16, 18).
 * - P=Q̅ (pin 19): active-LOW output ('0' when enabled and P === Q, '1' otherwise).
 */
const PAIRS: readonly (readonly [pPin: number, qPin: number])[] = [
  [2, 3],
  [4, 5],
  [6, 7],
  [8, 9],
  [11, 12],
  [13, 14],
  [15, 16],
  [17, 18],
]

export const IC_74LS688: ICDef = {
  id: '74LS688',
  name: '8-Bit Identity Comparator',
  category: 'alu',
  pinsPerSide: 10,
  propagationDelayNs: 18,
  pins: [
    { pin: 1, label: 'G̅', role: 'INPUT' },
    { pin: 2, label: 'P0', role: 'INPUT' },
    { pin: 3, label: 'Q0', role: 'INPUT' },
    { pin: 4, label: 'P1', role: 'INPUT' },
    { pin: 5, label: 'Q1', role: 'INPUT' },
    { pin: 6, label: 'P2', role: 'INPUT' },
    { pin: 7, label: 'Q2', role: 'INPUT' },
    { pin: 8, label: 'P3', role: 'INPUT' },
    { pin: 9, label: 'Q3', role: 'INPUT' },
    { pin: 10, label: 'GND', role: 'GND' },
    { pin: 11, label: 'P4', role: 'INPUT' },
    { pin: 12, label: 'Q4', role: 'INPUT' },
    { pin: 13, label: 'P5', role: 'INPUT' },
    { pin: 14, label: 'Q5', role: 'INPUT' },
    { pin: 15, label: 'P6', role: 'INPUT' },
    { pin: 16, label: 'Q6', role: 'INPUT' },
    { pin: 17, label: 'P7', role: 'INPUT' },
    { pin: 18, label: 'Q7', role: 'INPUT' },
    { pin: 19, label: 'P=Q̅', role: 'OUTPUT' },
    { pin: 20, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const gBar = toBoolean(inputs[1])
    if (gBar === true) {
      return { outputs: { 19: '1' } }
    }
    if (gBar === null) {
      return { outputs: { 19: 'X' } }
    }

    let hasUnknown = false
    for (const [pPin, qPin] of PAIRS) {
      const p = toBoolean(inputs[pPin])
      const q = toBoolean(inputs[qPin])
      if (p === null || q === null) {
        hasUnknown = true
      } else if (p !== q) {
        return { outputs: { 19: '1' } } // Any confirmed mismatch guarantees P=Q̅ is HIGH
      }
    }

    return { outputs: { 19: hasUnknown ? 'X' : '0' } }
  },
}
