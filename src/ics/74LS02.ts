import { toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS02 — Quad 2-Input NOR Gate.
 * DIP-14 pinout (outputs are on pins 1, 4, 10, 13): pin 7 = GND, pin 14 = VCC.
 */
const GATES: readonly (readonly [a: number, b: number, y: number])[] = [
  [2, 3, 1],
  [5, 6, 4],
  [8, 9, 10],
  [11, 12, 13],
]

export const IC_74LS02: ICDef = {
  id: '74LS02',
  name: 'Quad 2-Input NOR Gate',
  category: 'gate',
  pinsPerSide: 7,
  propagationDelayNs: 10,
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
      if (a === true || b === true) outputs[yPin] = '0'
      else if (a === false && b === false) outputs[yPin] = '1'
      else outputs[yPin] = 'X'
    }
    return { outputs }
  },
}