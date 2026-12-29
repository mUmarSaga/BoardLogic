import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS245 — Octal Bus Transceiver with Tri-State Outputs.
 * TI SN74LS245 DIP-20 pinout: pin 10 = GND, pin 20 = VCC.
 *
 * - OE̅ (pin 19): active-LOW output enable; HIGH isolates both A and B sides ('Z').
 * - DIR (pin 1): HIGH transmits A -> B (A side 'Z'); LOW transmits B -> A (B side 'Z').
 */
const PAIRS: readonly (readonly [aPin: number, bPin: number])[] = [
  [2, 18], // A1, B1
  [3, 17], // A2, B2
  [4, 16], // A3, B3
  [5, 15], // A4, B4
  [6, 14], // A5, B5
  [7, 13], // A6, B6
  [8, 12], // A7, B7
  [9, 11], // A8, B8
]

export const IC_74LS245: ICDef = {
  id: '74LS245',
  name: 'Octal Bus Transceiver (Tri-State)',
  category: 'bus',
  pinsPerSide: 10,
  propagationDelayNs: 12,
  pins: [
    { pin: 1, label: 'DIR', role: 'INPUT' },
    { pin: 2, label: 'A1', role: 'BIDIRECTIONAL' },
    { pin: 3, label: 'A2', role: 'BIDIRECTIONAL' },
    { pin: 4, label: 'A3', role: 'BIDIRECTIONAL' },
    { pin: 5, label: 'A4', role: 'BIDIRECTIONAL' },
    { pin: 6, label: 'A5', role: 'BIDIRECTIONAL' },
    { pin: 7, label: 'A6', role: 'BIDIRECTIONAL' },
    { pin: 8, label: 'A7', role: 'BIDIRECTIONAL' },
    { pin: 9, label: 'A8', role: 'BIDIRECTIONAL' },
    { pin: 10, label: 'GND', role: 'GND' },
    { pin: 11, label: 'B8', role: 'BIDIRECTIONAL' },
    { pin: 12, label: 'B7', role: 'BIDIRECTIONAL' },
    { pin: 13, label: 'B6', role: 'BIDIRECTIONAL' },
    { pin: 14, label: 'B5', role: 'BIDIRECTIONAL' },
    { pin: 15, label: 'B4', role: 'BIDIRECTIONAL' },
    { pin: 16, label: 'B3', role: 'BIDIRECTIONAL' },
    { pin: 17, label: 'B2', role: 'BIDIRECTIONAL' },
    { pin: 18, label: 'B1', role: 'BIDIRECTIONAL' },
    { pin: 19, label: 'OE̅', role: 'INPUT' },
    { pin: 20, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const outputs: Record<number, LogicLevel> = {}
    const dir = toBoolean(inputs[1])
    const oeBar = toBoolean(inputs[19])

    if (oeBar === true) {
      for (const [aPin, bPin] of PAIRS) {
        outputs[aPin] = 'Z'
        outputs[bPin] = 'Z'
      }
      return { outputs }
    }

    if (oeBar === null || dir === null) {
      for (const [aPin, bPin] of PAIRS) {
        outputs[aPin] = dir === true ? 'Z' : 'X'
        outputs[bPin] = dir === false ? 'Z' : 'X'
      }
      return { outputs }
    }

    for (const [aPin, bPin] of PAIRS) {
      if (dir) {
        // A -> B
        const val = toBoolean(inputs[aPin])
        outputs[aPin] = 'Z'
        outputs[bPin] = val === null ? 'X' : fromBoolean(val)
      } else {
        // B -> A
        const val = toBoolean(inputs[bPin])
        outputs[bPin] = 'Z'
        outputs[aPin] = val === null ? 'X' : fromBoolean(val)
      }
    }

    return { outputs }
  },
}
