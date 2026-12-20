import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS125 — Quad Bus Buffer Gate with Active-LOW Tri-State Outputs.
 * TI SN74LS125A DIP-14 pinout: pin 7 = GND, pin 14 = VCC.
 */
const GATES: readonly (readonly [oeBarPin: number, aPin: number, yPin: number])[] = [
  [1, 2, 3],
  [4, 5, 6],
  [10, 9, 8],
  [13, 12, 11],
]

export const IC_74LS125: ICDef = {
  id: '74LS125',
  name: 'Quad Bus Buffer (Active-LOW OE̅)',
  category: 'bus',
  pinsPerSide: 7,
  propagationDelayNs: 12,
  pins: [
    { pin: 1, label: '1OE̅', role: 'INPUT' },
    { pin: 2, label: '1A', role: 'INPUT' },
    { pin: 3, label: '1Y', role: 'OUTPUT' },
    { pin: 4, label: '2OE̅', role: 'INPUT' },
    { pin: 5, label: '2A', role: 'INPUT' },
    { pin: 6, label: '2Y', role: 'OUTPUT' },
    { pin: 7, label: 'GND', role: 'GND' },
    { pin: 8, label: '3Y', role: 'OUTPUT' },
    { pin: 9, label: '3A', role: 'INPUT' },
    { pin: 10, label: '3OE̅', role: 'INPUT' },
    { pin: 11, label: '4Y', role: 'OUTPUT' },
    { pin: 12, label: '4A', role: 'INPUT' },
    { pin: 13, label: '4OE̅', role: 'INPUT' },
    { pin: 14, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const outputs: Record<number, LogicLevel> = {}
    for (const [oePin, aPin, yPin] of GATES) {
      const oeBar = toBoolean(inputs[oePin])
      if (oeBar === true) {
        outputs[yPin] = 'Z'
      } else if (oeBar === null) {
        outputs[yPin] = 'X'
      } else {
        const a = toBoolean(inputs[aPin])
        outputs[yPin] = a === null ? 'X' : fromBoolean(a)
      }
    }
    return { outputs }
  },
}
