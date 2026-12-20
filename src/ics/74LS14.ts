import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS14 — Hex Schmitt-Trigger Inverter (6 × NOT with hysteresis).
 * TI SN74LS14 DIP-14 pinout: pin 7 = GND, pin 14 = VCC.
 */
const GATES: readonly (readonly [input: number, output: number])[] = [
  [1, 2],
  [3, 4],
  [5, 6],
  [9, 8],
  [11, 10],
  [13, 12],
]

export const IC_74LS14: ICDef = {
  id: '74LS14',
  name: 'Hex Schmitt-Trigger Inverter',
  category: 'gate',
  pinsPerSide: 7,
  propagationDelayNs: 15,
  pins: [
    { pin: 1, label: '1A', role: 'INPUT' },
    { pin: 2, label: '1Y', role: 'OUTPUT' },
    { pin: 3, label: '2A', role: 'INPUT' },
    { pin: 4, label: '2Y', role: 'OUTPUT' },
    { pin: 5, label: '3A', role: 'INPUT' },
    { pin: 6, label: '3Y', role: 'OUTPUT' },
    { pin: 7, label: 'GND', role: 'GND' },
    { pin: 8, label: '4Y', role: 'OUTPUT' },
    { pin: 9, label: '4A', role: 'INPUT' },
    { pin: 10, label: '5Y', role: 'OUTPUT' },
    { pin: 11, label: '5A', role: 'INPUT' },
    { pin: 12, label: '6Y', role: 'OUTPUT' },
    { pin: 13, label: '6A', role: 'INPUT' },
    { pin: 14, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const outputs: Record<number, LogicLevel> = {}
    for (const [aPin, yPin] of GATES) {
      const a = toBoolean(inputs[aPin])
      outputs[yPin] = a === null ? 'X' : fromBoolean(!a)
    }
    return { outputs }
  },
}
