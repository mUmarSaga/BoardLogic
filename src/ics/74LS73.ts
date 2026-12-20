import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS73 — Dual JK Flip-Flop with Clear (Negative-Edge Triggered).
 * TI SN74LS73A DIP-14 pinout: NON-STANDARD power pins — pin 4 = VCC, pin 11 = GND.
 *
 * Active-LOW async CLR̅ forces Q=0, Q̅=1 immediately.
 * On HIGH -> LOW clock edge with CLR̅=HIGH, J/K determine next Q.
 */
interface FFState {
  readonly q: boolean | null
  readonly prevClk: boolean | null
}

export interface State74LS73 {
  readonly ff1: FFState
  readonly ff2: FFState
}

function evalFF(
  j: boolean | null,
  k: boolean | null,
  clk: boolean | null,
  clrBar: boolean | null,
  prev: FFState,
): FFState {
  if (clrBar === false) return { q: false, prevClk: clk }
  if (clrBar === null) return { q: null, prevClk: clk }

  let nextQ = prev.q
  if (prev.prevClk === true && clk === false) {
    if (j === null || k === null) nextQ = null
    else if (!j && !k) nextQ = prev.q
    else if (!j && k) nextQ = false
    else if (j && !k) nextQ = true
    else nextQ = prev.q === null ? null : !prev.q
  }
  return { q: nextQ, prevClk: clk }
}

function qPair(q: boolean | null): readonly [LogicLevel, LogicLevel] {
  return q === null ? ['X', 'X'] : [fromBoolean(q), fromBoolean(!q)]
}

export const IC_74LS73: ICDef<State74LS73> = {
  id: '74LS73',
  name: 'Dual JK Flip-Flop with Clear',
  category: 'register',
  pinsPerSide: 7,
  propagationDelayNs: 20,
  pins: [
    { pin: 1, label: '1CLK', role: 'INPUT' },
    { pin: 2, label: '1CLR̅', role: 'INPUT' },
    { pin: 3, label: '1K', role: 'INPUT' },
    { pin: 4, label: 'VCC', role: 'VCC' },
    { pin: 5, label: '2CLK', role: 'INPUT' },
    { pin: 6, label: '2CLR̅', role: 'INPUT' },
    { pin: 7, label: '2J', role: 'INPUT' },
    { pin: 8, label: '2Q̅', role: 'OUTPUT' },
    { pin: 9, label: '2Q', role: 'OUTPUT' },
    { pin: 10, label: '2K', role: 'INPUT' },
    { pin: 11, label: 'GND', role: 'GND' },
    { pin: 12, label: '1Q', role: 'OUTPUT' },
    { pin: 13, label: '1Q̅', role: 'OUTPUT' },
    { pin: 14, label: '1J', role: 'INPUT' },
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
    const ff1 = evalFF(toBoolean(inputs[14]), toBoolean(inputs[3]), toBoolean(inputs[1]), toBoolean(inputs[2]), state.ff1)
    const ff2 = evalFF(toBoolean(inputs[7]), toBoolean(inputs[10]), toBoolean(inputs[5]), toBoolean(inputs[6]), state.ff2)
    const [q1, q1Bar] = qPair(ff1.q)
    const [q2, q2Bar] = qPair(ff2.q)
    return {
      outputs: { 12: q1, 13: q1Bar, 9: q2, 8: q2Bar },
      nextState: { ff1, ff2 },
    }
  },
}
