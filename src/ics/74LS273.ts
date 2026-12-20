import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS273 — Octal D-Type Flip-Flop with Clear (Positive-Edge Triggered).
 * TI SN74LS273 DIP-20 pinout: pin 10 = GND, pin 20 = VCC.
 *
 * - CLR̅ (pin 1): active-LOW asynchronous clear (forces 1Q..8Q = 0 immediately).
 * - CLK (pin 11): positive-edge (LOW -> HIGH) triggered clock.
 */
const PAIRS: readonly (readonly [dPin: number, qPin: number])[] = [
  [3, 2], // 1D, 1Q
  [4, 5], // 2D, 2Q
  [7, 6], // 3D, 3Q
  [8, 9], // 4D, 4Q
  [13, 12], // 5D, 5Q
  [14, 15], // 6D, 6Q
  [17, 16], // 7D, 7Q
  [18, 19], // 8D, 8Q
]

export interface State74LS273 {
  readonly bits: readonly (boolean | null)[]
  readonly prevClk: boolean | null
}

export const IC_74LS273: ICDef<State74LS273> = {
  id: '74LS273',
  name: 'Octal D Flip-Flop with Clear',
  category: 'register',
  pinsPerSide: 10,
  propagationDelayNs: 22,
  pins: [
    { pin: 1, label: 'CLR̅', role: 'INPUT' },
    { pin: 2, label: '1Q', role: 'OUTPUT' },
    { pin: 3, label: '1D', role: 'INPUT' },
    { pin: 4, label: '2D', role: 'INPUT' },
    { pin: 5, label: '2Q', role: 'OUTPUT' },
    { pin: 6, label: '3Q', role: 'OUTPUT' },
    { pin: 7, label: '3D', role: 'INPUT' },
    { pin: 8, label: '4D', role: 'INPUT' },
    { pin: 9, label: '4Q', role: 'OUTPUT' },
    { pin: 10, label: 'GND', role: 'GND' },
    { pin: 11, label: 'CLK', role: 'INPUT' },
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
    return { bits: Array<boolean | null>(8).fill(false), prevClk: null }
  },
  cloneState(state) {
    return { bits: [...state.bits], prevClk: state.prevClk }
  },
  evaluate(inputs, state) {
    const clrBar = toBoolean(inputs[1])
    const clk = toBoolean(inputs[11])

    let nextBits = state.bits
    if (clrBar === false) {
      nextBits = Array<boolean | null>(8).fill(false)
    } else if (clrBar === null) {
      nextBits = Array<boolean | null>(8).fill(null)
    } else if (state.prevClk === false && clk === true) {
      nextBits = PAIRS.map(([dPin]) => toBoolean(inputs[dPin]))
    }

    const outputs: Record<number, LogicLevel> = {}
    for (let i = 0; i < PAIRS.length; i++) {
      const bit = nextBits[i]
      outputs[PAIRS[i][1]] = bit === null ? 'X' : fromBoolean(bit)
    }

    return {
      outputs,
      nextState: { bits: nextBits, prevClk: clk },
    }
  },
}
