import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS162 — Synchronous Decade (BCD) Counter with Synchronous Clear.
 * TI SN74LS162A DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * - CLR̅ (pin 1): active-LOW SYNCHRONOUS clear (clears QA..QD = 0 on rising CLK edge).
 * - CLK (pin 2): positive-edge (LOW -> HIGH) triggered clock.
 * - LOAD̅ (pin 9): active-LOW synchronous parallel load from A..D (pins 3..6).
 * - ENP (pin 7), ENT (pin 10): active-HIGH count enables; ENT also gates RCO.
 * - RCO (pin 15): ripple carry output = (count === 9) & ENT.
 */
export interface State74LS162 {
  readonly count: number | null
  readonly prevClk: boolean | null
}

export const IC_74LS162: ICDef<State74LS162> = {
  id: '74LS162',
  name: 'Sync Decade Counter (Sync CLR)',
  category: 'counter',
  pinsPerSide: 8,
  propagationDelayNs: 20,
  pins: [
    { pin: 1, label: 'CLR̅', role: 'INPUT' },
    { pin: 2, label: 'CLK', role: 'INPUT' },
    { pin: 3, label: 'A', role: 'INPUT' },
    { pin: 4, label: 'B', role: 'INPUT' },
    { pin: 5, label: 'C', role: 'INPUT' },
    { pin: 6, label: 'D', role: 'INPUT' },
    { pin: 7, label: 'ENP', role: 'INPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'LOAD̅', role: 'INPUT' },
    { pin: 10, label: 'ENT', role: 'INPUT' },
    { pin: 11, label: 'QD', role: 'OUTPUT' },
    { pin: 12, label: 'QC', role: 'OUTPUT' },
    { pin: 13, label: 'QB', role: 'OUTPUT' },
    { pin: 14, label: 'QA', role: 'OUTPUT' },
    { pin: 15, label: 'RCO', role: 'OUTPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return { count: 0, prevClk: null }
  },
  cloneState(state) {
    return { ...state }
  },
  evaluate(inputs, state) {
    const clrBar = toBoolean(inputs[1])
    const clk = toBoolean(inputs[2])
    const enp = toBoolean(inputs[7])
    const loadBar = toBoolean(inputs[9])
    const ent = toBoolean(inputs[10])

    let nextCount = state.count

    if (state.prevClk === false && clk === true) {
      if (clrBar === false) {
        nextCount = 0
      } else if (clrBar === null) {
        nextCount = null
      } else if (loadBar === false) {
        const a = toBoolean(inputs[3])
        const b = toBoolean(inputs[4])
        const c = toBoolean(inputs[5])
        const d = toBoolean(inputs[6])
        if (a === null || b === null || c === null || d === null) {
          nextCount = null
        } else {
          nextCount = (d ? 8 : 0) | (c ? 4 : 0) | (b ? 2 : 0) | (a ? 1 : 0)
        }
      } else if (loadBar === null) {
        nextCount = null
      } else if (enp === true && ent === true) {
        nextCount = state.count === null ? null : state.count === 9 ? 0 : (state.count + 1) & 0x0f
      } else if (enp === false || ent === false) {
        nextCount = state.count
      } else {
        nextCount = null
      }
    }

    const outputs: Record<number, LogicLevel> = {}
    if (nextCount === null) {
      outputs[14] = 'X'
      outputs[13] = 'X'
      outputs[12] = 'X'
      outputs[11] = 'X'
    } else {
      outputs[14] = fromBoolean((nextCount & 1) !== 0)
      outputs[13] = fromBoolean((nextCount & 2) !== 0)
      outputs[12] = fromBoolean((nextCount & 4) !== 0)
      outputs[11] = fromBoolean((nextCount & 8) !== 0)
    }

    if (ent === false || (nextCount !== null && nextCount !== 9)) {
      outputs[15] = '0'
    } else if (nextCount === 9 && ent === true) {
      outputs[15] = '1'
    } else {
      outputs[15] = 'X'
    }

    return { outputs, nextState: { count: nextCount, prevClk: clk } }
  },
}
