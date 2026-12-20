import { toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS10 — Triple 3-Input NAND Gate.
 * TI SN74LS10 DIP-14 pinout: pin 7 = GND, pin 14 = VCC.
 */
const GATES: readonly (readonly [a: number, b: number, c: number, y: number])[] = [
  [1, 2, 13, 12],
  [3, 4, 5, 6],
  [9, 10, 11, 8],
]

export const IC_74LS10: ICDef = {
  id: '74LS10',
  name: 'Triple 3-Input NAND Gate',
  category: 'gate',
  pinsPerSide: 7,
  propagationDelayNs: 10,
  pins: [
    { pin: 1, label: '1A', role: 'INPUT' },
    { pin: 2, label: '1B', role: 'INPUT' },
    { pin: 3, label: '2A', role: 'INPUT' },
    { pin: 4, label: '2B', role: 'INPUT' },
    { pin: 5, label: '2C', role: 'INPUT' },
    { pin: 6, label: '2Y', role: 'OUTPUT' },
    { pin: 7, label: 'GND', role: 'GND' },
    { pin: 8, label: '3Y', role: 'OUTPUT' },
    { pin: 9, label: '3A', role: 'INPUT' },
    { pin: 10, label: '3B', role: 'INPUT' },
    { pin: 11, label: '3C', role: 'INPUT' },
    { pin: 12, label: '1Y', role: 'OUTPUT' },
    { pin: 13, label: '1C', role: 'INPUT' },
    { pin: 14, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const outputs: Record<number, LogicLevel> = {}
    for (const [aPin, bPin, cPin, yPin] of GATES) {
      const vals = [toBoolean(inputs[aPin]), toBoolean(inputs[bPin]), toBoolean(inputs[cPin])]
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
