import { toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS00 — Quad 2-Input NAND Gate.
 * Standard DIP-14 pinout: pin 7 = GND, pin 14 = VCC.
 */
const GATES: readonly (readonly [a: number, b: number, y: number])[] = [
  [1, 2, 3],
  [4, 5, 6],
  [9, 10, 8],
  [12, 13, 11],
]

export const IC_74LS00: ICDef = {
  id: '74LS00',
  name: 'Quad 2-Input NAND Gate',
  category: 'gate',
  pinsPerSide: 7,
  propagationDelayNs: 10,
  pins: [
    { pin: 1, label: '1A', role: 'INPUT' },
    { pin: 2, label: '1B', role: 'INPUT' },
    { pin: 3, label: '1Y', role: 'OUTPUT' },
    { pin: 4, label: '2A', role: 'INPUT' },
    { pin: 5, label: '2B', role: 'INPUT' },
    { pin: 6, label: '2Y', role: 'OUTPUT' },
    { pin: 7, label: 'GND', role: 'GND' },
    { pin: 8, label: '3Y', role: 'OUTPUT' },
    { pin: 9, label: '3A', role: 'INPUT' },
    { pin: 10, label: '3B', role: 'INPUT' },
    { pin: 11, label: '4Y', role: 'OUTPUT' },
    { pin: 12, label: '4A', role: 'INPUT' },
    { pin: 13, label: '4B', role: 'INPUT' },
    { pin: 14, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const outputs: Record<number, LogicLevel> = {}
    for (const [aPin, bPin, yPin] of GATES) {
      const a = toBoolean(inputs[aPin])
      const b = toBoolean(inputs[bPin])
      if (a === false || b === false) outputs[yPin] = '1'
      else if (a === true && b === true) outputs[yPin] = '0'
      else outputs[yPin] = 'X'
    }
    return { outputs }
  },
}