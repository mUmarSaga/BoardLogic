import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS164 — 8-Bit Serial-In / Parallel-Out (SIPO) Shift Register.
 * TI SN74LS164 DIP-14 pinout: pin 7 = GND, pin 14 = VCC.
 *
 * - CLR̅ (pin 9): active-LOW asynchronous clear (QA..QH = 0 immediately).
 * - CLK (pin 8): positive-edge triggered shift clock.
 * - Serial input = A (pin 1) AND B (pin 2) shifted into QA, QA->QB->...->QH.
 */
const Q_PINS: readonly number[] = [3, 4, 5, 6, 10, 11, 12, 13] // QA..QH

export interface State74LS164 {
  readonly bits: readonly (boolean | null)[]
  readonly prevClk: boolean | null
}

export const IC_74LS164: ICDef<State74LS164> = {
  id: '74LS164',
  name: '8-Bit SIPO Shift Register',
  category: 'register',
  pinsPerSide: 7,
  propagationDelayNs: 22,
  pins: [
    { pin: 1, label: 'A', role: 'INPUT' },
    { pin: 2, label: 'B', role: 'INPUT' },
    { pin: 3, label: 'QA', role: 'OUTPUT' },
    { pin: 4, label: 'QB', role: 'OUTPUT' },
    { pin: 5, label: 'QC', role: 'OUTPUT' },
    { pin: 6, label: 'QD', role: 'OUTPUT' },
    { pin: 7, label: 'GND', role: 'GND' },
    { pin: 8, label: 'CLK', role: 'INPUT' },
    { pin: 9, label: 'CLR̅', role: 'INPUT' },
    { pin: 10, label: 'QE', role: 'OUTPUT' },
    { pin: 11, label: 'QF', role: 'OUTPUT' },
    { pin: 12, label: 'QG', role: 'OUTPUT' },
    { pin: 13, label: 'QH', role: 'OUTPUT' },
    { pin: 14, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return { bits: [false, false, false, false, false, false, false, false], prevClk: null }
  },
  cloneState(state) {
    return { bits: [...state.bits], prevClk: state.prevClk }
  },
  evaluate(inputs, state) {
    const a = toBoolean(inputs[1])
    const b = toBoolean(inputs[2])
    const clk = toBoolean(inputs[8])
    const clrBar = toBoolean(inputs[9])

    let nextBits = state.bits
    if (clrBar === false) {
      nextBits = [false, false, false, false, false, false, false, false]
    } else if (clrBar === null) {
      nextBits = [null, null, null, null, null, null, null, null]
    } else if (state.prevClk === false && clk === true) {
      const serial: boolean | null =
        a === false || b === false ? false : a === true && b === true ? true : null
      nextBits = [serial, ...state.bits.slice(0, 7)]
    }

    const outputs: Record<number, LogicLevel> = {}
    for (let i = 0; i < 8; i++) {
      const bit = nextBits[i]
      outputs[Q_PINS[i]] = bit === null ? 'X' : fromBoolean(bit)
    }

    return { outputs, nextState: { bits: nextBits, prevClk: clk } }
  },
}
