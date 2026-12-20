import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef } from './types'

/**
 * 74LS148 — 8-to-3 Line Priority Encoder (Cascadable, Active-LOW).
 * TI SN74LS148 DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * - EI̅ (pin 5): active-LOW enable input; HIGH forces A2̅..A0̅, GS̅, EO̅ all HIGH.
 * - Inputs 0̅..7̅ (7̅ highest priority): pins 10, 11, 12, 13, 1, 2, 3, 4.
 * - Outputs: A2̅ (pin 6), A1̅ (pin 7), A0̅ (pin 9), GS̅ (pin 14), EO̅ (pin 15).
 */
const PRIORITY_PINS: readonly (readonly [idx: number, pin: number])[] = [
  [7, 4],
  [6, 3],
  [5, 2],
  [4, 1],
  [3, 13],
  [2, 12],
  [1, 11],
  [0, 10],
]

export const IC_74LS148: ICDef = {
  id: '74LS148',
  name: '8-to-3 Priority Encoder',
  category: 'mux',
  pinsPerSide: 8,
  propagationDelayNs: 18,
  pins: [
    { pin: 1, label: '4̅', role: 'INPUT' },
    { pin: 2, label: '5̅', role: 'INPUT' },
    { pin: 3, label: '6̅', role: 'INPUT' },
    { pin: 4, label: '7̅', role: 'INPUT' },
    { pin: 5, label: 'EI̅', role: 'INPUT' },
    { pin: 6, label: 'A2̅', role: 'OUTPUT' },
    { pin: 7, label: 'A1̅', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'A0̅', role: 'OUTPUT' },
    { pin: 10, label: '0̅', role: 'INPUT' },
    { pin: 11, label: '1̅', role: 'INPUT' },
    { pin: 12, label: '2̅', role: 'INPUT' },
    { pin: 13, label: '3̅', role: 'INPUT' },
    { pin: 14, label: 'GS̅', role: 'OUTPUT' },
    { pin: 15, label: 'EO̅', role: 'OUTPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const eiBar = toBoolean(inputs[5])
    if (eiBar === true) {
      return { outputs: { 6: '1', 7: '1', 9: '1', 14: '1', 15: '1' } }
    }
    if (eiBar === null) {
      return { outputs: { 6: 'X', 7: 'X', 9: 'X', 14: 'X', 15: 'X' } }
    }

    for (const [idx, pin] of PRIORITY_PINS) {
      const val = toBoolean(inputs[pin])
      if (val === false) {
        return {
          outputs: {
            9: fromBoolean((idx & 1) === 0), // A0̅
            7: fromBoolean((idx & 2) === 0), // A1̅
            6: fromBoolean((idx & 4) === 0), // A2̅
            14: '0', // GS̅
            15: '1', // EO̅
          },
        }
      }
      if (val === null) {
        return { outputs: { 6: 'X', 7: 'X', 9: 'X', 14: 'X', 15: 'X' } }
      }
    }

    // All inputs HIGH with EI̅=LOW
    return { outputs: { 6: '1', 7: '1', 9: '1', 14: '1', 15: '0' } }
  },
}
