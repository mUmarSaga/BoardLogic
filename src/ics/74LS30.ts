import { toBoolean } from '../engine/logic'
import type { ICDef } from './types'

/**
 * 74LS30 — Single 8-Input NAND Gate.
 * TI SN74LS30 DIP-14 pinout: pin 7 = GND, pin 14 = VCC, pins 9, 10, 13 = NC.
 */
const INPUT_PINS: readonly number[] = [1, 2, 3, 4, 5, 6, 11, 12]

export const IC_74LS30: ICDef = {
  id: '74LS30',
  name: 'Single 8-Input NAND Gate',
  category: 'gate',
  pinsPerSide: 7,
  propagationDelayNs: 12,
  pins: [
    { pin: 1, label: 'A', role: 'INPUT' },
    { pin: 2, label: 'B', role: 'INPUT' },
    { pin: 3, label: 'C', role: 'INPUT' },
    { pin: 4, label: 'D', role: 'INPUT' },
    { pin: 5, label: 'E', role: 'INPUT' },
    { pin: 6, label: 'F', role: 'INPUT' },
    { pin: 7, label: 'GND', role: 'GND' },
    { pin: 8, label: 'Y', role: 'OUTPUT' },
    { pin: 9, label: 'NC', role: 'INPUT' },
    { pin: 10, label: 'NC', role: 'INPUT' },
    { pin: 11, label: 'G', role: 'INPUT' },
    { pin: 12, label: 'H', role: 'INPUT' },
    { pin: 13, label: 'NC', role: 'INPUT' },
    { pin: 14, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const vals = INPUT_PINS.map((p) => toBoolean(inputs[p]))
    if (vals.includes(false)) {
      return { outputs: { 8: '1' } }
    }
    if (vals.every((v) => v === true)) {
      return { outputs: { 8: '0' } }
    }
    return { outputs: { 8: 'X' } }
  },
}
