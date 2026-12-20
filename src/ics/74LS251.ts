import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef } from './types'

/**
 * 74LS251 — 8-to-1 Data Selector / Multiplexer with Tri-State Outputs.
 * TI SN74LS251 DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * - G̅ (pin 7): active-LOW output enable; HIGH tri-states Y and W to 'Z'.
 * - Select: C (pin 9, MSB), B (pin 10), A (pin 11, LSB).
 * - Data inputs D0..D7: pins 4, 3, 2, 1, 15, 14, 13, 12.
 * - Outputs: Y (pin 5), W (pin 6, inverted Y).
 */
const DATA_PINS: readonly number[] = [4, 3, 2, 1, 15, 14, 13, 12]

export const IC_74LS251: ICDef = {
  id: '74LS251',
  name: '8-to-1 Mux (Tri-State)',
  category: 'mux',
  pinsPerSide: 8,
  propagationDelayNs: 18,
  pins: [
    { pin: 1, label: 'D3', role: 'INPUT' },
    { pin: 2, label: 'D2', role: 'INPUT' },
    { pin: 3, label: 'D1', role: 'INPUT' },
    { pin: 4, label: 'D0', role: 'INPUT' },
    { pin: 5, label: 'Y', role: 'OUTPUT' },
    { pin: 6, label: 'W', role: 'OUTPUT' },
    { pin: 7, label: 'G̅', role: 'INPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'C', role: 'INPUT' },
    { pin: 10, label: 'B', role: 'INPUT' },
    { pin: 11, label: 'A', role: 'INPUT' },
    { pin: 12, label: 'D7', role: 'INPUT' },
    { pin: 13, label: 'D6', role: 'INPUT' },
    { pin: 14, label: 'D5', role: 'INPUT' },
    { pin: 15, label: 'D4', role: 'INPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const gBar = toBoolean(inputs[7])
    if (gBar === true) {
      return { outputs: { 5: 'Z', 6: 'Z' } }
    }
    if (gBar === null) {
      return { outputs: { 5: 'X', 6: 'X' } }
    }

    const a = toBoolean(inputs[11])
    const b = toBoolean(inputs[10])
    const c = toBoolean(inputs[9])
    if (a === null || b === null || c === null) {
      return { outputs: { 5: 'X', 6: 'X' } }
    }

    const sel = (c ? 4 : 0) | (b ? 2 : 0) | (a ? 1 : 0)
    const d = toBoolean(inputs[DATA_PINS[sel]])
    if (d === null) {
      return { outputs: { 5: 'X', 6: 'X' } }
    }
    return { outputs: { 5: fromBoolean(d), 6: fromBoolean(!d) } }
  },
}
