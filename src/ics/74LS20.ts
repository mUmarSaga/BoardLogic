import { toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS20 — Dual 4-Input NAND Gate.
 * TI SN74LS20 DIP-14 pinout: pin 7 = GND, pin 14 = VCC, pins 3 & 11 = NC.
 */
const GATES: readonly (readonly [inputs: readonly number[], y: number])[] = [
  [[1, 2, 4, 5], 6],
  [[9, 10, 12, 13], 8],
]

export const IC_74LS20: ICDef = {
  id: '74LS20',
  name: 'Dual 4-Input NAND Gate',
  category: 'gate',
  pinsPerSide: 7,
  propagationDelayNs: 10,
  pins: [
    { pin: 1, label: '1A', role: 'INPUT' },
    { pin: 2, label: '1B', role: 'INPUT' },
    { pin: 3, label: 'NC', role: 'INPUT' },
    { pin: 4, label: '1C', role: 'INPUT' },
    { pin: 5, label: '1D', role: 'INPUT' },
    { pin: 6, label: '1Y', role: 'OUTPUT' },
    { pin: 7, label: 'GND', role: 'GND' },
    { pin: 8, label: '2Y', role: 'OUTPUT' },
    { pin: 9, label: '2A', role: 'INPUT' },
    { pin: 10, label: '2B', role: 'INPUT' },
    { pin: 11, label: 'NC', role: 'INPUT' },
    { pin: 12, label: '2C', role: 'INPUT' },
    { pin: 13, label: '2D', role: 'INPUT' },
    { pin: 14, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const outputs: Record<number, LogicLevel> = {}
    for (const [inPins, yPin] of GATES) {
      const vals = inPins.map((p) => toBoolean(inputs[p]))
      if (vals.includes(false)) {
        outputs[yPin] = '1'
      } else if (vals.every((v) => v === true)) {
        outputs[yPin] = '0'
      } else {
        outputs[yPin] = 'X'
      }
    }
    return { outputs }
  },
}
