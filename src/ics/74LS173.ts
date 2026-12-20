import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS173 — 4-Bit D-Type Register with Tri-State Outputs.
 * TI SN74LS173A DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * - CLR (pin 15): active-HIGH asynchronous clear (sets internal Q1..Q4 = 0 immediately).
 * - CLK (pin 7): positive-edge (LOW -> HIGH) triggered clock.
 * - G1̅ (pin 9), G2̅ (pin 10): active-LOW load enables (both LOW to latch 1D..4D).
 * - M (pin 1), N (pin 2): active-LOW tri-state output enables (both LOW to drive 1Q..4Q; otherwise 'Z').
 */
const D_PINS: readonly [number, number, number, number] = [14, 13, 12, 11] // 1D..4D
const Q_PINS: readonly [number, number, number, number] = [3, 4, 5, 6] // 1Q..4Q

export interface State74LS173 {
  readonly bits: readonly [boolean | null, boolean | null, boolean | null, boolean | null]
  readonly prevClk: boolean | null
}

export const IC_74LS173: ICDef<State74LS173> = {
  id: '74LS173',
  name: '4-Bit D-Type Register (Tri-State)',
  category: 'register',
  pinsPerSide: 8,
  propagationDelayNs: 22,
  pins: [
    { pin: 1, label: 'M', role: 'INPUT' },
    { pin: 2, label: 'N', role: 'INPUT' },
    { pin: 3, label: '1Q', role: 'OUTPUT' },
    { pin: 4, label: '2Q', role: 'OUTPUT' },
    { pin: 5, label: '3Q', role: 'OUTPUT' },
    { pin: 6, label: '4Q', role: 'OUTPUT' },
    { pin: 7, label: 'CLK', role: 'INPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'G1̅', role: 'INPUT' },
    { pin: 10, label: 'G2̅', role: 'INPUT' },
    { pin: 11, label: '4D', role: 'INPUT' },
    { pin: 12, label: '3D', role: 'INPUT' },
    { pin: 13, label: '2D', role: 'INPUT' },
    { pin: 14, label: '1D', role: 'INPUT' },
    { pin: 15, label: 'CLR', role: 'INPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return { bits: [false, false, false, false], prevClk: null }
  },
  cloneState(state) {
    return {
      bits: [state.bits[0], state.bits[1], state.bits[2], state.bits[3]],
      prevClk: state.prevClk,
    }
  },
  evaluate(inputs, state) {
    const m = toBoolean(inputs[1])
    const n = toBoolean(inputs[2])
    const clk = toBoolean(inputs[7])
    const g1 = toBoolean(inputs[9])
    const g2 = toBoolean(inputs[10])
    const clr = toBoolean(inputs[15])

    let nextBits = state.bits

    if (clr === true) {
      nextBits = [false, false, false, false]
    } else if (clr === null) {
      nextBits = [null, null, null, null]
    } else if (state.prevClk === false && clk === true) {
      if (g1 === false && g2 === false) {
        nextBits = [
          toBoolean(inputs[D_PINS[0]]),
          toBoolean(inputs[D_PINS[1]]),
          toBoolean(inputs[D_PINS[2]]),
          toBoolean(inputs[D_PINS[3]]),
        ]
      } else if (g1 === true || g2 === true) {
        nextBits = state.bits
      } else {
        nextBits = [null, null, null, null]
      }
    }

    const outputs: Record<number, LogicLevel> = {}
    if (m === true || n === true) {
      for (const qPin of Q_PINS) outputs[qPin] = 'Z'
    } else if (m === null || n === null) {
      for (const qPin of Q_PINS) outputs[qPin] = 'X'
    } else {
      for (let i = 0; i < 4; i++) {
        const b = nextBits[i]
        outputs[Q_PINS[i]] = b === null ? 'X' : fromBoolean(b)
      }
    }

    return {
      outputs,
      nextState: { bits: nextBits, prevClk: clk },
    }
  },
}
