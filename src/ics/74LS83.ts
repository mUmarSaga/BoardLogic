import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS83 — 4-Bit Binary Full Adder with Fast Carry.
 * TI SN74LS83A DIP-16 pinout: NON-STANDARD power pins — pin 5 = VCC, pin 12 = GND.
 * Adds A4..A1 + B4..B1 + C0 -> S4..S1 and carry-out C4.
 */
const STAGES: readonly (readonly [aPin: number, bPin: number, sPin: number])[] = [
  [10, 11, 9], // bit 0: A1, B1, S1
  [8, 7, 6], // bit 1: A2, B2, S2
  [3, 4, 2], // bit 2: A3, B3, S3
  [1, 16, 15], // bit 3: A4, B4, S4
]

export const IC_74LS83: ICDef = {
  id: '74LS83',
  name: '4-Bit Binary Full Adder',
  category: 'alu',
  pinsPerSide: 8,
  propagationDelayNs: 22,
  pins: [
    { pin: 1, label: 'A4', role: 'INPUT' },
    { pin: 2, label: 'S3', role: 'OUTPUT' },
    { pin: 3, label: 'A3', role: 'INPUT' },
    { pin: 4, label: 'B3', role: 'INPUT' },
    { pin: 5, label: 'VCC', role: 'VCC' },
    { pin: 6, label: 'S2', role: 'OUTPUT' },
    { pin: 7, label: 'B2', role: 'INPUT' },
    { pin: 8, label: 'A2', role: 'INPUT' },
    { pin: 9, label: 'S1', role: 'OUTPUT' },
    { pin: 10, label: 'A1', role: 'INPUT' },
    { pin: 11, label: 'B1', role: 'INPUT' },
    { pin: 12, label: 'GND', role: 'GND' },
    { pin: 13, label: 'C0', role: 'INPUT' },
    { pin: 14, label: 'C4', role: 'OUTPUT' },
    { pin: 15, label: 'S4', role: 'OUTPUT' },
    { pin: 16, label: 'B4', role: 'INPUT' },
  ],
  evaluate(inputs) {
    const outputs: Record<number, LogicLevel> = {}
    let carry: boolean | null = toBoolean(inputs[13])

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

    outputs[14] = carry === null ? 'X' : fromBoolean(carry)
    return { outputs }
  },
}
