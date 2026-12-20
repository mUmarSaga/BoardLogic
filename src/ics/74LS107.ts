import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS107 — Dual JK Flip-Flop with Clear (Negative-Edge Triggered).
 * TI SN74LS107A DIP-14 pinout: pin 7 = GND, pin 14 = VCC.
 *
 *        14   13    12   11   10    9    8
 *      [ VCC 1CLR̅  1CLK  2K  2CLR̅ 2CLK  2J ]
 *     (                                     )
 *      [ 1J   1Q̅    1Q   1K   2Q   2Q̅  GND ]
 *         1    2     3    4    5    6    7
 *
 * Active-LOW asynchronous CLR̅ overrides CLK/J/K and sets Q=0, Q̅=1.
 * On a HIGH -> LOW transition of CLK (with CLR̅=HIGH), J/K determine next Q.
 */
interface FlipFlopState {
  readonly q: boolean | null
  readonly prevClk: boolean | null
}

export interface State74LS107 {
  readonly ff1: FlipFlopState
  readonly ff2: FlipFlopState
}

function evalFlipFlop(
  j: boolean | null,
  k: boolean | null,
  clk: boolean | null,
  clrBar: boolean | null,
  prev: FlipFlopState,
): FlipFlopState {
  if (clrBar === false) {
    return { q: false, prevClk: clk }
  }
  if (clrBar === null) {
    return { q: null, prevClk: clk }
  }

  let nextQ = prev.q
  // Negative-edge trigger: HIGH -> LOW on CLK.
  if (prev.prevClk === true && clk === false) {
    if (j === null || k === null) {
      nextQ = null
    } else if (!j && !k) {
      nextQ = prev.q // Hold
    } else if (!j && k) {
      nextQ = false // Reset
    } else if (j && !k) {
      nextQ = true // Set
    } else {
      nextQ = prev.q === null ? null : !prev.q // Toggle
    }
  } else if (prev.prevClk === null && clk === null) {
    nextQ = prev.q
  }

  return { q: nextQ, prevClk: clk }
}

function qLevels(q: boolean | null): readonly [qOut: LogicLevel, qBarOut: LogicLevel] {
  if (q === null) return ['X', 'X']
  return [fromBoolean(q), fromBoolean(!q)]
}

export const IC_74LS107: ICDef<State74LS107> = {
  id: '74LS107',
  name: 'Dual JK Flip-Flop (Negative-Edge)',
  category: 'register',
  pinsPerSide: 7,
  propagationDelayNs: 20,
  pins: [
    { pin: 1, label: '1J', role: 'INPUT' },
    { pin: 2, label: '1Q̅', role: 'OUTPUT' },
    { pin: 3, label: '1Q', role: 'OUTPUT' },
    { pin: 4, label: '1K', role: 'INPUT' },
    { pin: 5, label: '2Q', role: 'OUTPUT' },
    { pin: 6, label: '2Q̅', role: 'OUTPUT' },
    { pin: 7, label: 'GND', role: 'GND' },
    { pin: 8, label: '2J', role: 'INPUT' },
    { pin: 9, label: '2CLK', role: 'INPUT' },
    { pin: 10, label: '2CLR̅', role: 'INPUT' },
    { pin: 11, label: '2K', role: 'INPUT' },
    { pin: 12, label: '1CLK', role: 'INPUT' },
    { pin: 13, label: '1CLR̅', role: 'INPUT' },
    { pin: 14, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return {
      ff1: { q: false, prevClk: null },
      ff2: { q: false, prevClk: null },
    }
  },
  cloneState(state) {
    return {
      ff1: { ...state.ff1 },
      ff2: { ...state.ff2 },
    }
  },
  evaluate(inputs, state) {
    const ff1 = evalFlipFlop(
      toBoolean(inputs[1]),
      toBoolean(inputs[4]),
      toBoolean(inputs[12]),
      toBoolean(inputs[13]),
      state.ff1,
    )
    const ff2 = evalFlipFlop(
      toBoolean(inputs[8]),
      toBoolean(inputs[11]),
      toBoolean(inputs[9]),
      toBoolean(inputs[10]),
      state.ff2,
    )

    const [q1, q1Bar] = qLevels(ff1.q)
    const [q2, q2Bar] = qLevels(ff2.q)

    return {
      outputs: {
        3: q1,
        2: q1Bar,
        5: q2,
        6: q2Bar,
      },
      nextState: { ff1, ff2 },
    }
  },
}
