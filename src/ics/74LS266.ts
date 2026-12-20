import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS266 — Quad 2-Input XNOR Gate.
 * TI SN74LS266 DIP-14 pinout: pin 7 = GND, pin 14 = VCC.
 */
const GATES: readonly (readonly [a: number, b: number, y: number])[] = [
  [1, 2, 3],
  [5, 6, 4],
  [8, 9, 10],
  [12, 13, 11],
]

export const IC_74LS266: ICDef = {
  id: '74LS266',
  name: 'Quad 2-Input XNOR Gate',
  category: 'gate',
  pinsPerSide: 7,
  propagationDelayNs: 18,
  pins: [
    { pin: 1, label: '1A', role: 'INPUT' },
    { pin: 2, label: '1B', role: 'INPUT' },
    { pin: 3, label: '1Y', role: 'OUTPUT' },
    { pin: 4, label: '2Y', role: 'OUTPUT' },
    { pin: 5, label: '2A', role: 'INPUT' },
    { pin: 6, label: '2B', role: 'INPUT' },
    { pin: 7, label: 'GND', role: 'GND' },
    { pin: 8, label: '3A', role: 'INPUT' },
    { pin: 9, label: '3B', role: 'INPUT' },
    { pin: 10, label: '3Y', role: 'OUTPUT' },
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
      outputs[yPin] = a === null || b === null ? 'X' : fromBoolean(a === b)
    }
    return { outputs }
  },
}
