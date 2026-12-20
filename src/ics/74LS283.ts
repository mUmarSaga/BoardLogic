import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS283 — 4-Bit Binary Full Adder with Fast Carry.
 * TI SN74LS283 DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 * Adds two 4-bit numbers A4..A1 and B4..B1 plus carry-in C0 -> S4..S1 and carry-out C4.
 */
const STAGES: readonly (readonly [aPin: number, bPin: number, sPin: number])[] = [
  [5, 6, 4], // bit 0: A1, B1, S1
  [3, 2, 1], // bit 1: A2, B2, S2
  [14, 15, 13], // bit 2: A3, B3, S3
  [12, 11, 10], // bit 3: A4, B4, S4
]

export const IC_74LS283: ICDef = {
  id: '74LS283',
  name: '4-Bit Binary Full Adder',
  category: 'alu',
  pinsPerSide: 8,
  propagationDelayNs: 22,
  pins: [
    { pin: 1, label: 'S2', role: 'OUTPUT' },
    { pin: 2, label: 'B2', role: 'INPUT' },
    { pin: 3, label: 'A2', role: 'INPUT' },
    { pin: 4, label: 'S1', role: 'OUTPUT' },
    { pin: 5, label: 'A1', role: 'INPUT' },
    { pin: 6, label: 'B1', role: 'INPUT' },
    { pin: 7, label: 'C0', role: 'INPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'C4', role: 'OUTPUT' },
    { pin: 10, label: 'S4', role: 'OUTPUT' },
    { pin: 11, label: 'B4', role: 'INPUT' },
    { pin: 12, label: 'A4', role: 'INPUT' },
    { pin: 13, label: 'S3', role: 'OUTPUT' },
    { pin: 14, label: 'A3', role: 'INPUT' },
    { pin: 15, label: 'B3', role: 'INPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const outputs: Record<number, LogicLevel> = {}
    let carry: boolean | null = toBoolean(inputs[7])

    for (const [aPin, bPin, sPin] of STAGES) {
      const a = toBoolean(inputs[aPin])
      const b = toBoolean(inputs[bPin])

      if (a !== null && b !== null && carry !== null) {
        const sum = (a ? 1 : 0) + (b ? 1 : 0) + (carry ? 1 : 0)
        outputs[sPin] = fromBoolean((sum & 1) === 1)
        carry = sum >= 2
      } else {
        outputs[sPin] = 'X'
        if ((a === true && b === true) || (a === true && carry === true) || (b === true && carry === true)) {
          carry = true
        } else if (
          (a === false && b === false) ||
          (a === false && carry === false) ||
          (b === false && carry === false)
        ) {
          carry = false
        } else {
          carry = null
        }
      }
    }

    outputs[9] = carry === null ? 'X' : fromBoolean(carry)
    return { outputs }
  },
}
