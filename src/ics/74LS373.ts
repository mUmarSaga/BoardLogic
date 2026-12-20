import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS373 — Octal Transparent D-Type Latch with Tri-State Outputs.
 * TI SN74LS373 DIP-20 pinout: pin 10 = GND, pin 20 = VCC.
 *
 * - LE (pin 11): active-HIGH transparent latch enable (Q tracks D when HIGH, holds when LOW).
 * - OE̅ (pin 1): active-LOW output enable (tri-states 1Q..8Q to 'Z' when HIGH).
 */
const PAIRS: readonly (readonly [dPin: number, qPin: number])[] = [
  [3, 2],
  [4, 5],
  [7, 6],
  [8, 9],
  [13, 12],
  [14, 15],
  [17, 16],
  [18, 19],
]

export interface State74LS373 {
  readonly bits: readonly (boolean | null)[]
}

export const IC_74LS373: ICDef<State74LS373> = {
  id: '74LS373',
  name: 'Octal Transparent D Latch (Tri-State)',
  category: 'register',
  pinsPerSide: 10,
  propagationDelayNs: 18,
  pins: [
    { pin: 1, label: 'OE̅', role: 'INPUT' },
    { pin: 2, label: '1Q', role: 'OUTPUT' },
    { pin: 3, label: '1D', role: 'INPUT' },
    { pin: 4, label: '2D', role: 'INPUT' },
    { pin: 5, label: '2Q', role: 'OUTPUT' },
    { pin: 6, label: '3Q', role: 'OUTPUT' },
    { pin: 7, label: '3D', role: 'INPUT' },
    { pin: 8, label: '4D', role: 'INPUT' },
    { pin: 9, label: '4Q', role: 'OUTPUT' },
    { pin: 10, label: 'GND', role: 'GND' },
    { pin: 11, label: 'LE', role: 'INPUT' },
    { pin: 12, label: '5Q', role: 'OUTPUT' },
    { pin: 13, label: '5D', role: 'INPUT' },
    { pin: 14, label: '6D', role: 'INPUT' },
    { pin: 15, label: '6Q', role: 'OUTPUT' },
    { pin: 16, label: '7Q', role: 'OUTPUT' },
    { pin: 17, label: '7D', role: 'INPUT' },
    { pin: 18, label: '8D', role: 'INPUT' },
    { pin: 19, label: '8Q', role: 'OUTPUT' },
    { pin: 20, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return { bits: [false, false, false, false, false, false, false, false] }
  },
  cloneState(state) {
    return { bits: [...state.bits] }
  },
  evaluate(inputs, state) {
    const oeBar = toBoolean(inputs[1])
    const le = toBoolean(inputs[11])

    let nextBits = state.bits
    if (le === true) {
      nextBits = PAIRS.map(([dPin]) => toBoolean(inputs[dPin]))
    } else if (le === null) {
      nextBits = [null, null, null, null, null, null, null, null]
    }

    const outputs: Record<number, LogicLevel> = {}
    if (oeBar === true) {
      for (const [, qPin] of PAIRS) outputs[qPin] = 'Z'
    } else if (oeBar === null) {
      for (const [, qPin] of PAIRS) outputs[qPin] = 'X'
    } else {
      for (let i = 0; i < PAIRS.length; i++) {
        const b = nextBits[i]
        outputs[PAIRS[i][1]] = b === null ? 'X' : fromBoolean(b)
      }
    }

    return { outputs, nextState: { bits: nextBits } }
  },
}
