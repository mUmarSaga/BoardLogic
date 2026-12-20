import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS175 — Quad D-Type Flip-Flop with Complementary Outputs.
 * TI SN74LS175 DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 */
const STAGES: readonly (readonly [dPin: number, qPin: number, qBarPin: number])[] = [
  [4, 2, 3],
  [5, 7, 6],
  [12, 10, 11],
  [13, 15, 14],
]

export interface State74LS175 {
  readonly bits: readonly (boolean | null)[]
  readonly prevClk: boolean | null
}

export const IC_74LS175: ICDef<State74LS175> = {
  id: '74LS175',
  name: 'Quad D-Type Flip-Flop (Q & Q̅)',
  category: 'register',
  pinsPerSide: 8,
  propagationDelayNs: 20,
  pins: [
    { pin: 1, label: 'CLR̅', role: 'INPUT' },
    { pin: 2, label: '1Q', role: 'OUTPUT' },
    { pin: 3, label: '1Q̅', role: 'OUTPUT' },
    { pin: 4, label: '1D', role: 'INPUT' },
    { pin: 5, label: '2D', role: 'INPUT' },
    { pin: 6, label: '2Q̅', role: 'OUTPUT' },
    { pin: 7, label: '2Q', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'CLK', role: 'INPUT' },
    { pin: 10, label: '3Q', role: 'OUTPUT' },
    { pin: 11, label: '3Q̅', role: 'OUTPUT' },
    { pin: 12, label: '3D', role: 'INPUT' },
    { pin: 13, label: '4D', role: 'INPUT' },
    { pin: 14, label: '4Q̅', role: 'OUTPUT' },
    { pin: 15, label: '4Q', role: 'OUTPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return { bits: [false, false, false, false], prevClk: null }
  },
  cloneState(state) {
    return { bits: [...state.bits], prevClk: state.prevClk }
  },
  evaluate(inputs, state) {
    const clrBar = toBoolean(inputs[1])
    const clk = toBoolean(inputs[9])

    let nextBits = state.bits
    if (clrBar === false) {
      nextBits = [false, false, false, false]
    } else if (clrBar === null) {
      nextBits = [null, null, null, null]
    } else if (state.prevClk === false && clk === true) {
      nextBits = STAGES.map(([dPin]) => toBoolean(inputs[dPin]))
    }

    const outputs: Record<number, LogicLevel> = {}
    for (let i = 0; i < STAGES.length; i++) {
      const b = nextBits[i]
      outputs[STAGES[i][1]] = b === null ? 'X' : fromBoolean(b)
      outputs[STAGES[i][2]] = b === null ? 'X' : fromBoolean(!b)
    }

    return { outputs, nextState: { bits: nextBits, prevClk: clk } }
  },
}
