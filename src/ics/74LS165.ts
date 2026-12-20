import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef } from './types'

/**
 * 74LS165 — 8-Bit Parallel-In / Serial-Out (PISO) Shift Register.
 * TI SN74LS165A DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * - SH/LD̅ (pin 1): active-LOW asynchronous parallel load from A..H (pins 11..14, 3..6).
 * - CLK (pin 2) & CLK_INH (pin 15): shift clock is OR-gated (effective clock = CLK | CLK_INH);
 *   shifts SER (pin 10) -> A -> B -> ... -> H on rising edge of effective clock.
 * - QH (pin 9), QH̅ (pin 7): complementary serial outputs from stage H.
 */
const PARALLEL_PINS: readonly number[] = [11, 12, 13, 14, 3, 4, 5, 6] // A..H

export interface State74LS165 {
  readonly bits: readonly (boolean | null)[]
  readonly prevEffClk: boolean | null
}

export const IC_74LS165: ICDef<State74LS165> = {
  id: '74LS165',
  name: '8-Bit PISO Shift Register',
  category: 'register',
  pinsPerSide: 8,
  propagationDelayNs: 24,
  pins: [
    { pin: 1, label: 'SH/LD̅', role: 'INPUT' },
    { pin: 2, label: 'CLK', role: 'INPUT' },
    { pin: 3, label: 'E', role: 'INPUT' },
    { pin: 4, label: 'F', role: 'INPUT' },
    { pin: 5, label: 'G', role: 'INPUT' },
    { pin: 6, label: 'H', role: 'INPUT' },
    { pin: 7, label: 'QH̅', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'QH', role: 'OUTPUT' },
    { pin: 10, label: 'SER', role: 'INPUT' },
    { pin: 11, label: 'A', role: 'INPUT' },
    { pin: 12, label: 'B', role: 'INPUT' },
    { pin: 13, label: 'C', role: 'INPUT' },
    { pin: 14, label: 'D', role: 'INPUT' },
    { pin: 15, label: 'CLK_INH', role: 'INPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return { bits: [false, false, false, false, false, false, false, false], prevEffClk: null }
  },
  cloneState(state) {
    return { bits: [...state.bits], prevEffClk: state.prevEffClk }
  },
  evaluate(inputs, state) {
    const shLdBar = toBoolean(inputs[1])
    const clk = toBoolean(inputs[2])
    const ser = toBoolean(inputs[10])
    const clkInh = toBoolean(inputs[15])

    const effClk: boolean | null =
      clk === true || clkInh === true ? true : clk === false && clkInh === false ? false : null

    let nextBits = state.bits
    if (shLdBar === false) {
      nextBits = PARALLEL_PINS.map((p) => toBoolean(inputs[p]))
    } else if (shLdBar === null) {
      nextBits = [null, null, null, null, null, null, null, null]
    } else if (state.prevEffClk === false && effClk === true) {
      nextBits = [ser, ...state.bits.slice(0, 7)]
    }

    const qh = nextBits[7]
    return {
      outputs: {
        9: qh === null ? 'X' : fromBoolean(qh),
        7: qh === null ? 'X' : fromBoolean(!qh),
      },
      nextState: { bits: nextBits, prevEffClk: effClk },
    }
  },
}
