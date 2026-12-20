import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS75 — 4-Bit Bistable D Latch.
 * TI SN74LS75 DIP-16 pinout: NON-STANDARD power pins — pin 5 = VCC, pin 12 = GND.
 *
 * - 1C2C (pin 13): active-HIGH transparent enable for latches 1 & 2.
 * - 3C4C (pin 4): active-HIGH transparent enable for latches 3 & 4.
 * When enable is HIGH, Q tracks D and Q̅ = !D. When LOW, Q holds its stored value.
 */
export interface State74LS75 {
  readonly q: readonly [boolean | null, boolean | null, boolean | null, boolean | null]
}

function qPair(q: boolean | null): readonly [LogicLevel, LogicLevel] {
  return q === null ? ['X', 'X'] : [fromBoolean(q), fromBoolean(!q)]
}

export const IC_74LS75: ICDef<State74LS75> = {
  id: '74LS75',
  name: '4-Bit Bistable D Latch',
  category: 'register',
  pinsPerSide: 8,
  propagationDelayNs: 18,
  pins: [
    { pin: 1, label: '1Q̅', role: 'OUTPUT' },
    { pin: 2, label: '1D', role: 'INPUT' },
    { pin: 3, label: '2D', role: 'INPUT' },
    { pin: 4, label: '3C4C', role: 'INPUT' },
    { pin: 5, label: 'VCC', role: 'VCC' },
    { pin: 6, label: '3D', role: 'INPUT' },
    { pin: 7, label: '4D', role: 'INPUT' },
    { pin: 8, label: '4Q̅', role: 'OUTPUT' },
    { pin: 9, label: '4Q', role: 'OUTPUT' },
    { pin: 10, label: '3Q', role: 'OUTPUT' },
    { pin: 11, label: '3Q̅', role: 'OUTPUT' },
    { pin: 12, label: 'GND', role: 'GND' },
    { pin: 13, label: '1C2C', role: 'INPUT' },
    { pin: 14, label: '2Q̅', role: 'OUTPUT' },
    { pin: 15, label: '2Q', role: 'OUTPUT' },
    { pin: 16, label: '1Q', role: 'OUTPUT' },
  ],
  createState() {
    return { q: [false, false, false, false] }
  },
  cloneState(state) {
    return { q: [state.q[0], state.q[1], state.q[2], state.q[3]] }
  },
  evaluate(inputs, state) {
    const c12 = toBoolean(inputs[13])
    const c34 = toBoolean(inputs[4])

    const q1 = c12 === true ? toBoolean(inputs[2]) : c12 === false ? state.q[0] : null
    const q2 = c12 === true ? toBoolean(inputs[3]) : c12 === false ? state.q[1] : null
    const q3 = c34 === true ? toBoolean(inputs[6]) : c34 === false ? state.q[2] : null
    const q4 = c34 === true ? toBoolean(inputs[7]) : c34 === false ? state.q[3] : null

    const [o1, o1b] = qPair(q1)
    const [o2, o2b] = qPair(q2)
    const [o3, o3b] = qPair(q3)
    const [o4, o4b] = qPair(q4)

    return {
      outputs: {
        16: o1, 1: o1b,
        15: o2, 14: o2b,
        10: o3, 11: o3b,
        9: o4, 8: o4b,
      },
      nextState: { q: [q1, q2, q3, q4] },
    }
  },
}
