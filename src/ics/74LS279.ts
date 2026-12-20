import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef } from './types'

/**
 * 74LS279 — Quad S̅-R̅ Latch.
 * TI SN74LS279A DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * Latches 1 & 3 have two active-LOW set inputs (S1̅, S2̅); S̅ is active if either is LOW.
 * - S̅=0, R̅=1 -> Q=1 (Set)
 * - S̅=1, R̅=0 -> Q=0 (Reset)
 * - S̅=0, R̅=0 -> Q=1 (per TI SN74LS279A truth table)
 * - S̅=1, R̅=1 -> Hold
 */
export interface State74LS279 {
  readonly q: readonly [boolean | null, boolean | null, boolean | null, boolean | null]
}

function evalDualSet(s1Bar: boolean | null, s2Bar: boolean | null, rBar: boolean | null, prev: boolean | null): boolean | null {
  const sActive = s1Bar === false || s2Bar === false
  const sInactive = s1Bar === true && s2Bar === true
  if (sActive) return true // Both S̅=0, R̅=0 and S̅=0, R̅=1 drive Q=1
  if (sInactive) {
    if (rBar === false) return false
    if (rBar === true) return prev
    return null
  }
  return null
}

function evalSingleSet(sBar: boolean | null, rBar: boolean | null, prev: boolean | null): boolean | null {
  if (sBar === false) return true
  if (sBar === true) {
    if (rBar === false) return false
    if (rBar === true) return prev
    return null
  }
  return null
}

export const IC_74LS279: ICDef<State74LS279> = {
  id: '74LS279',
  name: 'Quad S̅-R̅ Latch',
  category: 'register',
  pinsPerSide: 8,
  propagationDelayNs: 18,
  pins: [
    { pin: 1, label: '1R̅', role: 'INPUT' },
    { pin: 2, label: '1S1̅', role: 'INPUT' },
    { pin: 3, label: '1S2̅', role: 'INPUT' },
    { pin: 4, label: '1Q', role: 'OUTPUT' },
    { pin: 5, label: '2R̅', role: 'INPUT' },
    { pin: 6, label: '2S̅', role: 'INPUT' },
    { pin: 7, label: '2Q', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: '3Q', role: 'OUTPUT' },
    { pin: 10, label: '3R̅', role: 'INPUT' },
    { pin: 11, label: '3S1̅', role: 'INPUT' },
    { pin: 12, label: '3S2̅', role: 'INPUT' },
    { pin: 13, label: '4Q', role: 'OUTPUT' },
    { pin: 14, label: '4R̅', role: 'INPUT' },
    { pin: 15, label: '4S̅', role: 'INPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return { q: [false, false, false, false] }
  },
  cloneState(state) {
    return { q: [state.q[0], state.q[1], state.q[2], state.q[3]] }
  },
  evaluate(inputs, state) {
    const q1 = evalDualSet(toBoolean(inputs[2]), toBoolean(inputs[3]), toBoolean(inputs[1]), state.q[0])
    const q2 = evalSingleSet(toBoolean(inputs[6]), toBoolean(inputs[5]), state.q[1])
    const q3 = evalDualSet(toBoolean(inputs[11]), toBoolean(inputs[12]), toBoolean(inputs[10]), state.q[2])
    const q4 = evalSingleSet(toBoolean(inputs[15]), toBoolean(inputs[14]), state.q[3])

    return {
      outputs: {
        4: q1 === null ? 'X' : fromBoolean(q1),
        7: q2 === null ? 'X' : fromBoolean(q2),
        9: q3 === null ? 'X' : fromBoolean(q3),
        13: q4 === null ? 'X' : fromBoolean(q4),
      },
      nextState: { q: [q1, q2, q3, q4] },
    }
  },
}
