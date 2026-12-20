import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS112 — Dual JK Negative-Edge-Triggered Flip-Flop with Preset & Clear.
 * TI SN74LS112A DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * - PRE̅=0, CLR̅=1 -> Q=1, Q̅=0 (async preset).
 * - PRE̅=1, CLR̅=0 -> Q=0, Q̅=1 (async clear).
 * - PRE̅=0, CLR̅=0 -> Q=1, Q̅=1 (non-complementary per TI datasheet).
 * - PRE̅=1, CLR̅=1 -> updates on HIGH -> LOW clock edge according to J, K.
 */
interface FFState {
  readonly q: boolean | null
  readonly prevClk: boolean | null
}

export interface State74LS112 {
  readonly ff1: FFState
  readonly ff2: FFState
}

function evalFF(
  j: boolean | null,
  k: boolean | null,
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
  if (prev.prevClk === true && clk === false) {
    if (j === null || k === null) nextQ = null
    else if (!j && !k) nextQ = prev.q
    else if (!j && k) nextQ = false
    else if (j && !k) nextQ = true
    else nextQ = prev.q === null ? null : !prev.q
  }
  return {
    state: { q: nextQ, prevClk: clk },
    qOut: nextQ === null ? 'X' : fromBoolean(nextQ),
    qBarOut: nextQ === null ? 'X' : fromBoolean(!nextQ),
  }
}

export const IC_74LS112: ICDef<State74LS112> = {
  id: '74LS112',
  name: 'Dual JK Negative-Edge Flip-Flop',
  category: 'register',
  pinsPerSide: 8,
  propagationDelayNs: 18,
  pins: [
    { pin: 1, label: '1CLK', role: 'INPUT' },
    { pin: 2, label: '1K', role: 'INPUT' },
    { pin: 3, label: '1J', role: 'INPUT' },
    { pin: 4, label: '1PRE̅', role: 'INPUT' },
    { pin: 5, label: '1Q', role: 'OUTPUT' },
    { pin: 6, label: '1Q̅', role: 'OUTPUT' },
    { pin: 7, label: '2Q̅', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: '2Q', role: 'OUTPUT' },
    { pin: 10, label: '2PRE̅', role: 'INPUT' },
    { pin: 11, label: '2J', role: 'INPUT' },
    { pin: 12, label: '2K', role: 'INPUT' },
    { pin: 13, label: '2CLK', role: 'INPUT' },
    { pin: 14, label: '2CLR̅', role: 'INPUT' },
    { pin: 15, label: '1CLR̅', role: 'INPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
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
    const r1 = evalFF(toBoolean(inputs[3]), toBoolean(inputs[2]), toBoolean(inputs[1]), toBoolean(inputs[4]), toBoolean(inputs[15]), state.ff1)
    const r2 = evalFF(toBoolean(inputs[11]), toBoolean(inputs[12]), toBoolean(inputs[13]), toBoolean(inputs[10]), toBoolean(inputs[14]), state.ff2)
    return {
      outputs: { 5: r1.qOut, 6: r1.qBarOut, 9: r2.qOut, 7: r2.qBarOut },
      nextState: { ff1: r1.state, ff2: r2.state },
    }
  },
}
