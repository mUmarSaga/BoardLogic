import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS74 — Dual D-Type Positive-Edge-Triggered Flip-Flop with Preset & Clear.
 * TI SN74LS74A DIP-14 pinout: pin 7 = GND, pin 14 = VCC.
 *
 * - PRE̅=0, CLR̅=1 -> Q=1, Q̅=0 (async preset).
 * - PRE̅=1, CLR̅=0 -> Q=0, Q̅=1 (async clear).
 * - PRE̅=0, CLR̅=0 -> Q=1, Q̅=1 (non-complementary per TI datasheet).
 * - PRE̅=1, CLR̅=1 -> captures D on LOW -> HIGH clock edge.
 */
interface FFState {
  readonly q: boolean | null
  readonly prevClk: boolean | null
}

export interface State74LS74 {
  readonly ff1: FFState
  readonly ff2: FFState
}

function evalFF(
  d: boolean | null,
  clk: boolean | null,
  preBar: boolean | null,
  clrBar: boolean | null,
  prev: FFState,
): { state: FFState; qOut: LogicLevel; qBarOut: LogicLevel } {
  if (preBar === false && clrBar === false) {
    return { state: { q: null, prevClk: clk }, qOut: '1', qBarOut: '1' }
  }
  if (preBar === false && clrBar === true) {
    return { state: { q: true, prevClk: clk }, qOut: '1', qBarOut: '0' }
  }
  if (preBar === true && clrBar === false) {
    return { state: { q: false, prevClk: clk }, qOut: '0', qBarOut: '1' }
  }
  if (preBar === null || clrBar === null) {
    return { state: { q: null, prevClk: clk }, qOut: 'X', qBarOut: 'X' }
  }

  let nextQ = prev.q
  if (prev.prevClk === false && clk === true) {
    nextQ = d
  }
  return {
    state: { q: nextQ, prevClk: clk },
    qOut: nextQ === null ? 'X' : fromBoolean(nextQ),
    qBarOut: nextQ === null ? 'X' : fromBoolean(!nextQ),
  }
}

export const IC_74LS74: ICDef<State74LS74> = {
  id: '74LS74',
  name: 'Dual D-Type Flip-Flop (PRE/CLR)',
  category: 'register',
  pinsPerSide: 7,
  propagationDelayNs: 18,
  pins: [
    { pin: 1, label: '1CLR̅', role: 'INPUT' },
    { pin: 2, label: '1D', role: 'INPUT' },
    { pin: 3, label: '1CLK', role: 'INPUT' },
    { pin: 4, label: '1PRE̅', role: 'INPUT' },
    { pin: 5, label: '1Q', role: 'OUTPUT' },
    { pin: 6, label: '1Q̅', role: 'OUTPUT' },
    { pin: 7, label: 'GND', role: 'GND' },
    { pin: 8, label: '2Q̅', role: 'OUTPUT' },
    { pin: 9, label: '2Q', role: 'OUTPUT' },
    { pin: 10, label: '2PRE̅', role: 'INPUT' },
    { pin: 11, label: '2CLK', role: 'INPUT' },
    { pin: 12, label: '2D', role: 'INPUT' },
    { pin: 13, label: '2CLR̅', role: 'INPUT' },
    { pin: 14, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return {
      ff1: { q: false, prevClk: null },
      ff2: { q: false, prevClk: null },
    }
  },
  cloneState(state) {
    return { ff1: { ...state.ff1 }, ff2: { ...state.ff2 } }
  },
  evaluate(inputs, state) {
    const r1 = evalFF(toBoolean(inputs[2]), toBoolean(inputs[3]), toBoolean(inputs[4]), toBoolean(inputs[1]), state.ff1)
    const r2 = evalFF(toBoolean(inputs[12]), toBoolean(inputs[11]), toBoolean(inputs[10]), toBoolean(inputs[13]), state.ff2)
    return {
      outputs: { 5: r1.qOut, 6: r1.qBarOut, 9: r2.qOut, 8: r2.qBarOut },
      nextState: { ff1: r1.state, ff2: r2.state },
    }
  },
}
