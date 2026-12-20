import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS190 — Synchronous Up/Down BCD Decade Counter.
 * TI SN74LS190 DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * - LOAD̅ (pin 11): active-LOW asynchronous parallel load from A, B, C, D (pins 15, 1, 10, 9).
 * - CTEN̅ (pin 4): active-LOW count enable.
 * - D̅/U (pin 5): LOW = count UP (0->9->0), HIGH = count DOWN (9->0->9).
 * - CLK (pin 14): positive-edge (LOW -> HIGH) clock.
 * - MAX/MIN (pin 12): active-HIGH terminal count = (D̅/U=0 & count=9) | (D̅/U=1 & count=0).
 * - RCO̅ (pin 13): active-LOW ripple clock output = !(MAX/MIN & !CTEN̅ & !CLK).
 */
export interface State74LS190 {
  readonly count: number | null
  readonly prevClk: boolean | null
}

export const IC_74LS190: ICDef<State74LS190> = {
  id: '74LS190',
  name: 'Sync Up/Down BCD Decade Counter',
  category: 'counter',
  pinsPerSide: 8,
  propagationDelayNs: 22,
  pins: [
    { pin: 1, label: 'B', role: 'INPUT' },
    { pin: 2, label: 'QB', role: 'OUTPUT' },
    { pin: 3, label: 'QA', role: 'OUTPUT' },
    { pin: 4, label: 'CTEN̅', role: 'INPUT' },
    { pin: 5, label: 'D̅/U', role: 'INPUT' },
    { pin: 6, label: 'QC', role: 'OUTPUT' },
    { pin: 7, label: 'QD', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'D', role: 'INPUT' },
    { pin: 10, label: 'C', role: 'INPUT' },
    { pin: 11, label: 'LOAD̅', role: 'INPUT' },
    { pin: 12, label: 'MAX/MIN', role: 'OUTPUT' },
    { pin: 13, label: 'RCO̅', role: 'OUTPUT' },
    { pin: 14, label: 'CLK', role: 'INPUT' },
    { pin: 15, label: 'A', role: 'INPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return { count: 0, prevClk: null }
  },
  cloneState(state) {
    return { ...state }
  },
  evaluate(inputs, state) {
    const ctenBar = toBoolean(inputs[4])
    const downUp = toBoolean(inputs[5]) // false=UP, true=DOWN
    const loadBar = toBoolean(inputs[11])
    const clk = toBoolean(inputs[14])

    let nextCount = state.count
    if (loadBar === false) {
      const a = toBoolean(inputs[15])
      const b = toBoolean(inputs[1])
      const c = toBoolean(inputs[10])
      const d = toBoolean(inputs[9])
      nextCount =
        a === null || b === null || c === null || d === null
          ? null
          : (d ? 8 : 0) | (c ? 4 : 0) | (b ? 2 : 0) | (a ? 1 : 0)
    } else if (loadBar === null) {
      nextCount = null
    } else if (state.prevClk === false && clk === true && ctenBar === false) {
      if (downUp === null || state.count === null) {
        nextCount = null
      } else if (!downUp) {
        nextCount = state.count === 9 ? 0 : (state.count + 1) & 0x0f
      } else {
        nextCount = state.count === 0 ? 9 : (state.count - 1) & 0x0f
      }
    }

    const outputs: Record<number, LogicLevel> = {}
    if (nextCount === null) {
      outputs[3] = 'X'
      outputs[2] = 'X'
      outputs[6] = 'X'
      outputs[7] = 'X'
    } else {
      outputs[3] = fromBoolean((nextCount & 1) !== 0)
      outputs[2] = fromBoolean((nextCount & 2) !== 0)
      outputs[6] = fromBoolean((nextCount & 4) !== 0)
      outputs[7] = fromBoolean((nextCount & 8) !== 0)
    }

    let maxMin: boolean | null
    if (nextCount === null || downUp === null) {
      maxMin = null
    } else {
      maxMin = (!downUp && nextCount === 9) || (downUp && nextCount === 0)
    }
    outputs[12] = maxMin === null ? 'X' : fromBoolean(maxMin)

    if (maxMin === false || ctenBar === true || clk === true) {
      outputs[13] = '1'
    } else if (maxMin === true && ctenBar === false && clk === false) {
      outputs[13] = '0'
    } else {
      outputs[13] = 'X'
    }

    return { outputs, nextState: { count: nextCount, prevClk: clk } }
  },
}
