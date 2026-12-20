import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS174 — Hex D-Type Flip-Flop with Clear (Positive-Edge Triggered).
 * TI SN74LS174 DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 */
const PAIRS: readonly (readonly [dPin: number, qPin: number])[] = [
  [3, 2],
  [4, 5],
  [6, 7],
  [11, 10],
  [13, 12],
  [14, 15],
]

export interface State74LS174 {
  readonly bits: readonly (boolean | null)[]
  readonly prevClk: boolean | null
}

export const IC_74LS174: ICDef<State74LS174> = {
  id: '74LS174',
  name: 'Hex D-Type Flip-Flop with Clear',
  category: 'register',
  pinsPerSide: 8,
  propagationDelayNs: 20,
  pins: [
    { pin: 1, label: 'CLR̅', role: 'INPUT' },
    { pin: 2, label: '1Q', role: 'OUTPUT' },
    { pin: 3, label: '1D', role: 'INPUT' },
    { pin: 4, label: '2D', role: 'INPUT' },
    { pin: 5, label: '2Q', role: 'OUTPUT' },
    { pin: 6, label: '3D', role: 'INPUT' },
    { pin: 7, label: '3Q', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'CLK', role: 'INPUT' },
    { pin: 10, label: '4Q', role: 'OUTPUT' },
    { pin: 11, label: '4D', role: 'INPUT' },
    { pin: 12, label: '5Q', role: 'OUTPUT' },
    { pin: 13, label: '5D', role: 'INPUT' },
    { pin: 14, label: '6D', role: 'INPUT' },
    { pin: 15, label: '6Q', role: 'OUTPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return { bits: [false, false, false, false, false, false], prevClk: null }
  },
  cloneState(state) {
    return { bits: [...state.bits], prevClk: state.prevClk }
  },
  evaluate(inputs, state) {
    const clrBar = toBoolean(inputs[1])
    const clk = toBoolean(inputs[9])

    let nextBits = state.bits
    if (clrBar === false) {
      nextBits = [false, false, false, false, false, false]
    } else if (clrBar === null) {
      nextBits = [null, null, null, null, null, null]
    } else if (state.prevClk === false && clk === true) {
      nextBits = PAIRS.map(([dPin]) => toBoolean(inputs[dPin]))
    }

    const outputs: Record<number, LogicLevel> = {}
    for (let i = 0; i < PAIRS.length; i++) {
      const b = nextBits[i]
      outputs[PAIRS[i][1]] = b === null ? 'X' : fromBoolean(b)
    }

    return { outputs, nextState: { bits: nextBits, prevClk: clk } }
  },
}
