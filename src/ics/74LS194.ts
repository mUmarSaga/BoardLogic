import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef } from './types'

/**
 * 74LS194 — 4-Bit Bidirectional Universal Shift Register.
 * TI SN74LS194A DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * - CLR̅ (pin 1): active-LOW asynchronous clear (QA..QD = 0).
 * - CLK (pin 11): positive-edge (LOW -> HIGH) clock.
 * - Mode select (S1 pin 10, S0 pin 9):
 *   00 = Hold
 *   01 = Shift Right (SR pin 2 -> QA -> QB -> QC -> QD)
 *   10 = Shift Left  (SL pin 7 -> QD -> QC -> QB -> QA)
 *   11 = Parallel Load (A..D pins 3..6 -> QA..QD)
 */
export interface State74LS194 {
  readonly bits: readonly [boolean | null, boolean | null, boolean | null, boolean | null] // QA, QB, QC, QD
  readonly prevClk: boolean | null
}

export const IC_74LS194: ICDef<State74LS194> = {
  id: '74LS194',
  name: '4-Bit Universal Shift Register',
  category: 'register',
  pinsPerSide: 8,
  propagationDelayNs: 22,
  pins: [
    { pin: 1, label: 'CLR̅', role: 'INPUT' },
    { pin: 2, label: 'SR', role: 'INPUT' },
    { pin: 3, label: 'A', role: 'INPUT' },
    { pin: 4, label: 'B', role: 'INPUT' },
    { pin: 5, label: 'C', role: 'INPUT' },
    { pin: 6, label: 'D', role: 'INPUT' },
    { pin: 7, label: 'SL', role: 'INPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'S0', role: 'INPUT' },
    { pin: 10, label: 'S1', role: 'INPUT' },
    { pin: 11, label: 'CLK', role: 'INPUT' },
    { pin: 12, label: 'QD', role: 'OUTPUT' },
    { pin: 13, label: 'QC', role: 'OUTPUT' },
    { pin: 14, label: 'QB', role: 'OUTPUT' },
    { pin: 15, label: 'QA', role: 'OUTPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return { bits: [false, false, false, false], prevClk: null }
  },
  cloneState(state) {
    return { bits: [state.bits[0], state.bits[1], state.bits[2], state.bits[3]], prevClk: state.prevClk }
  },
  evaluate(inputs, state) {
    const clrBar = toBoolean(inputs[1])
    const s0 = toBoolean(inputs[9])
    const s1 = toBoolean(inputs[10])
    const clk = toBoolean(inputs[11])

    let nextBits = state.bits
    if (clrBar === false) {
      nextBits = [false, false, false, false]
    } else if (clrBar === null) {
      nextBits = [null, null, null, null]
    } else if (state.prevClk === false && clk === true) {
      if (s0 === null || s1 === null) {
        nextBits = [null, null, null, null]
      } else if (!s1 && !s0) {
        nextBits = state.bits
      } else if (!s1 && s0) {
        // Shift right: SR -> QA -> QB -> QC -> QD
        nextBits = [toBoolean(inputs[2]), state.bits[0], state.bits[1], state.bits[2]]
      } else if (s1 && !s0) {
        // Shift left: SL -> QD -> QC -> QB -> QA
        nextBits = [state.bits[1], state.bits[2], state.bits[3], toBoolean(inputs[7])]
      } else {
        // Parallel load
        nextBits = [
          toBoolean(inputs[3]),
          toBoolean(inputs[4]),
          toBoolean(inputs[5]),
          toBoolean(inputs[6]),
        ]
      }
    }

    return {
      outputs: {
        15: nextBits[0] === null ? 'X' : fromBoolean(nextBits[0]),
        14: nextBits[1] === null ? 'X' : fromBoolean(nextBits[1]),
        13: nextBits[2] === null ? 'X' : fromBoolean(nextBits[2]),
        12: nextBits[3] === null ? 'X' : fromBoolean(nextBits[3]),
      },
      nextState: { bits: nextBits, prevClk: clk },
    }
  },
}
