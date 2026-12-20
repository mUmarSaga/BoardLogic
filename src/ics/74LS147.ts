import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef } from './types'

/**
 * 74LS147 — 10-to-4 Line Priority Encoder (Active-LOW Inputs & Outputs).
 * TI SN74LS147 DIP-16 pinout: pin 8 = GND, pin 16 = VCC, pin 15 = NC.
 *
 * Encodes active-LOW decimal inputs 1̅..9̅ (9̅ has highest priority) into inverted BCD
 * outputs D̅ (pin 14), C̅ (pin 6), B̅ (pin 7), A̅ (pin 9). All-HIGH inputs yield 1111.
 */
const PRIORITY_PINS: readonly (readonly [digit: number, pin: number])[] = [
  [9, 10],
  [8, 5],
  [7, 4],
  [6, 3],
  [5, 2],
  [4, 1],
  [3, 13],
  [2, 12],
  [1, 11],
]

export const IC_74LS147: ICDef = {
  id: '74LS147',
  name: '10-to-4 Priority Encoder',
  category: 'mux',
  pinsPerSide: 8,
  propagationDelayNs: 18,
  pins: [
    { pin: 1, label: '4̅', role: 'INPUT' },
    { pin: 2, label: '5̅', role: 'INPUT' },
    { pin: 3, label: '6̅', role: 'INPUT' },
    { pin: 4, label: '7̅', role: 'INPUT' },
    { pin: 5, label: '8̅', role: 'INPUT' },
    { pin: 6, label: 'C̅', role: 'OUTPUT' },
    { pin: 7, label: 'B̅', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'A̅', role: 'OUTPUT' },
    { pin: 10, label: '9̅', role: 'INPUT' },
    { pin: 11, label: '1̅', role: 'INPUT' },
    { pin: 12, label: '2̅', role: 'INPUT' },
    { pin: 13, label: '3̅', role: 'INPUT' },
    { pin: 14, label: 'D̅', role: 'OUTPUT' },
    { pin: 15, label: 'NC', role: 'INPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    for (const [digit, pin] of PRIORITY_PINS) {
      const val = toBoolean(inputs[pin])
      if (val === false) {
        return {
          outputs: {
            9: fromBoolean((digit & 1) === 0), // A̅
            7: fromBoolean((digit & 2) === 0), // B̅
            6: fromBoolean((digit & 4) === 0), // C̅
            14: fromBoolean((digit & 8) === 0), // D̅
          },
        }
      }
      if (val === null) {
        return { outputs: { 9: 'X', 7: 'X', 6: 'X', 14: 'X' } }
      }
    }
    return { outputs: { 9: '1', 7: '1', 6: '1', 14: '1' } }
  },
}
