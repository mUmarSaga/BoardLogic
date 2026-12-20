import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS192 — Synchronous Up/Down Dual-Clock BCD Decade Counter.
 * TI SN74LS192 DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * - CLR (pin 14): active-HIGH asynchronous clear (overrides LOAD̅ and clocks).
 * - LOAD̅ (pin 11): active-LOW asynchronous parallel load from A, B, C, D (pins 15, 1, 10, 9).
 * - UP (pin 5): positive-edge counts UP (0->9->0) when DOWN=HIGH.
 * - DOWN (pin 4): positive-edge counts DOWN (9->0->9) when UP=HIGH.
 * - CO̅ (pin 12): active-LOW carry out = !(count === 9 & UP=0 & CLR=0 & LOAD̅=1).
 * - BO̅ (pin 13): active-LOW borrow out = !(count === 0 & DOWN=0 & CLR=0 & LOAD̅=1).
 */
export interface State74LS192 {
  readonly count: number | null
  readonly prevUp: boolean | null
  readonly prevDown: boolean | null
}

export const IC_74LS192: ICDef<State74LS192> = {
  id: '74LS192',
  name: 'Sync Up/Down Dual-Clock BCD Counter',
  category: 'counter',
  pinsPerSide: 8,
  propagationDelayNs: 24,
  pins: [
    { pin: 1, label: 'B', role: 'INPUT' },
    { pin: 2, label: 'QB', role: 'OUTPUT' },
    { pin: 3, label: 'QA', role: 'OUTPUT' },
    { pin: 4, label: 'DOWN', role: 'INPUT' },
    { pin: 5, label: 'UP', role: 'INPUT' },
    { pin: 6, label: 'QC', role: 'OUTPUT' },
    { pin: 7, label: 'QD', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'D', role: 'INPUT' },
    { pin: 10, label: 'C', role: 'INPUT' },
    { pin: 11, label: 'LOAD̅', role: 'INPUT' },
    { pin: 12, label: 'CO̅', role: 'OUTPUT' },
    { pin: 13, label: 'BO̅', role: 'OUTPUT' },
    { pin: 14, label: 'CLR', role: 'INPUT' },
    { pin: 15, label: 'A', role: 'INPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return { count: 0, prevUp: null, prevDown: null }
  },
  cloneState(state) {
    return { ...state }
  },
  evaluate(inputs, state) {
    const down = toBoolean(inputs[4])
    const up = toBoolean(inputs[5])
    const loadBar = toBoolean(inputs[11])
    const clr = toBoolean(inputs[14])

    let nextCount = state.count
    if (clr === true) {
      nextCount = 0
    } else if (clr === null) {
      nextCount = null
    } else if (loadBar === false) {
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
    } else {
      const upEdge = state.prevUp === false && up === true && down === true
      const downEdge = state.prevDown === false && down === true && up === true
      if (upEdge && !downEdge) {
        nextCount = state.count === null ? null : state.count === 9 ? 0 : (state.count + 1) & 0x0f
      } else if (downEdge && !upEdge) {
        nextCount = state.count === null ? null : state.count === 0 ? 9 : (state.count - 1) & 0x0f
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

    if (up === true || clr === true || loadBar === false || (nextCount !== null && nextCount !== 9)) {
      outputs[12] = '1'
    } else if (up === false && clr === false && loadBar === true && nextCount === 9) {
      outputs[12] = '0'
    } else {
      outputs[12] = 'X'
    }

    if (down === true || clr === true || loadBar === false || (nextCount !== null && nextCount !== 0)) {
      outputs[13] = '1'
    } else if (down === false && clr === false && loadBar === true && nextCount === 0) {
      outputs[13] = '0'
    } else {
      outputs[13] = 'X'
    }

    return { outputs, nextState: { count: nextCount, prevUp: up, prevDown: down } }
  },
}
