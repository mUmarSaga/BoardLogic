import { toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS01 — Quad 2-Input NAND Gate with Open-Collector Outputs.
 * TI SN74LS01 DIP-14 pinout: pin 7 = GND, pin 14 = VCC.
 *
 * Open-collector outputs (pins 1, 4, 10, 13):
 * - Drives '0' when both inputs are HIGH (transistor pulls output LOW).
 * - Releases to 'Z' when either input is LOW (requires external pull-up for HIGH).
 * - Outputs 'X' when output state cannot be determined from 'Z'/'X' inputs.
 */
const GATES: readonly (readonly [a: number, b: number, y: number])[] = [
  [2, 3, 1],
  [5, 6, 4],
  [8, 9, 10],
  [11, 12, 13],
]

export const IC_74LS01: ICDef = {
  id: '74LS01',
  name: 'Quad 2-Input NAND (Open-Collector)',
  category: 'gate',
  pinsPerSide: 7,
  propagationDelayNs: 15,
  pins: [
    { pin: 1, label: '1Y', role: 'OUTPUT' },
    { pin: 2, label: '1A', role: 'INPUT' },
    { pin: 3, label: '1B', role: 'INPUT' },
    { pin: 4, label: '2Y', role: 'OUTPUT' },
    { pin: 5, label: '2A', role: 'INPUT' },
    { pin: 6, label: '2B', role: 'INPUT' },
    { pin: 7, label: 'GND', role: 'GND' },
    { pin: 8, label: '3A', role: 'INPUT' },
    { pin: 9, label: '3B', role: 'INPUT' },
    { pin: 10, label: '3Y', role: 'OUTPUT' },
    { pin: 11, label: '4A', role: 'INPUT' },
    { pin: 12, label: '4B', role: 'INPUT' },
    { pin: 13, label: '4Y', role: 'OUTPUT' },
    { pin: 14, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const outputs: Record<number, LogicLevel> = {}
    for (const [aPin, bPin, yPin] of GATES) {
      const a = toBoolean(inputs[aPin])
      const b = toBoolean(inputs[bPin])
      if (a === false || b === false) {
        outputs[yPin] = 'Z'
      } else if (a === true && b === true) {
        outputs[yPin] = '0'
      } else {
        outputs[yPin] = 'X'
      }
    }
    return { outputs }
  },
}
