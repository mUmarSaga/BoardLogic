import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef } from './types'

/**
 * 74LS166 — 8-Bit Parallel-Load Shift Register.
 * TI SN74LS166A DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * - CLR̅ (pin 9): active-LOW asynchronous clear (resets all stages to 0).
 * - CLK (pin 7) & CLK_INH (pin 6): OR-gated clock (effective clock = CLK | CLK_INH).
 * - SH/LD̅ (pin 15): on rising edge of effective clock, LOW loads A..H synchronously,
 *   HIGH shifts SER (pin 1) -> A -> B -> ... -> H.
 * - QH (pin 13): serial output from stage H.
 */
const PARALLEL_PINS: readonly number[] = [2, 3, 4, 5, 10, 11, 12, 14] // A..H

export interface State74LS166 {
  readonly bits: readonly (boolean | null)[]
  readonly prevEffClk: boolean | null
}

export const IC_74LS166: ICDef<State74LS166> = {
  id: '74LS166',
  name: '8-Bit Parallel-Load Shift Register',
  category: 'register',
  pinsPerSide: 8,
  propagationDelayNs: 24,
  pins: [
    { pin: 1, label: 'SER', role: 'INPUT' },
    { pin: 2, label: 'A', role: 'INPUT' },
    { pin: 3, label: 'B', role: 'INPUT' },
    { pin: 4, label: 'C', role: 'INPUT' },
    { pin: 5, label: 'D', role: 'INPUT' },
    { pin: 6, label: 'CLK_INH', role: 'INPUT' },
    { pin: 7, label: 'CLK', role: 'INPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'CLR̅', role: 'INPUT' },
    { pin: 10, label: 'E', role: 'INPUT' },
    { pin: 11, label: 'F', role: 'INPUT' },
    { pin: 12, label: 'G', role: 'INPUT' },
    { pin: 13, label: 'QH', role: 'OUTPUT' },
    { pin: 14, label: 'H', role: 'INPUT' },
    { pin: 15, label: 'SH/LD̅', role: 'INPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return { bits: [false, false, false, false, false, false, false, false], prevEffClk: null }
  },
  cloneState(state) {
    return { bits: [...state.bits], prevEffClk: state.prevEffClk }
  },
  evaluate(inputs, state) {
    const ser = toBoolean(inputs[1])
    const clkInh = toBoolean(inputs[6])
    const clk = toBoolean(inputs[7])
    const clrBar = toBoolean(inputs[9])
    const shLdBar = toBoolean(inputs[15])

    const effClk: boolean | null =
      clk === true || clkInh === true ? true : clk === false && clkInh === false ? false : null

    let nextBits = state.bits
    if (clrBar === false) {
      nextBits = [false, false, false, false, false, false, false, false]
    } else if (clrBar === null) {
      nextBits = [null, null, null, null, null, null, null, null]
    } else if (state.prevEffClk === false && effClk === true) {
      if (shLdBar === false) {
        nextBits = PARALLEL_PINS.map((p) => toBoolean(inputs[p]))
      } else if (shLdBar === null) {
        nextBits = [null, null, null, null, null, null, null, null]
      } else {
        nextBits = [ser, ...state.bits.slice(0, 7)]
      }
    }

    const qh = nextBits[7]
    return {
      outputs: { 13: qh === null ? 'X' : fromBoolean(qh) },
      nextState: { bits: nextBits, prevEffClk: effClk },
    }
  },
}
