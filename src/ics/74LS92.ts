import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef } from './types'

/**
 * 74LS92 — Divide-by-12 Ripple Counter.
 * TI SN74LS92 DIP-14 pinout: NON-STANDARD power pins — pin 5 = VCC, pin 10 = GND.
 *
 * Separate divide-by-2 (CLKA pin 14 -> QA pin 12, neg-edge) and divide-by-6
 * (CLKB pin 1 -> QB pin 9, QC pin 8, QD pin 11, neg-edge).
 * Per TI SN74LS92 function table, (QD, QC, QB) cycles: 000, 001, 010, 100, 101, 110.
 * Reset: R0(1)=1 & R0(2)=1 forces QA=QB=QC=QD=0.
 */
const MOD6_TABLE: readonly number[] = [0, 1, 2, 4, 5, 6]

export interface State74LS92 {
  readonly mod2: number | null // 0..1
  readonly mod6: number | null // 0..5 index into MOD6_TABLE
  readonly prevClkA: boolean | null
  readonly prevClkB: boolean | null
}

export const IC_74LS92: ICDef<State74LS92> = {
  id: '74LS92',
  name: 'Divide-by-12 Ripple Counter',
  category: 'counter',
  pinsPerSide: 7,
  propagationDelayNs: 22,
  pins: [
    { pin: 1, label: 'CLKB', role: 'INPUT' },
    { pin: 2, label: 'NC', role: 'INPUT' },
    { pin: 3, label: 'NC', role: 'INPUT' },
    { pin: 4, label: 'NC', role: 'INPUT' },
    { pin: 5, label: 'VCC', role: 'VCC' },
    { pin: 6, label: 'R0(1)', role: 'INPUT' },
    { pin: 7, label: 'R0(2)', role: 'INPUT' },
    { pin: 8, label: 'QC', role: 'OUTPUT' },
    { pin: 9, label: 'QB', role: 'OUTPUT' },
    { pin: 10, label: 'GND', role: 'GND' },
    { pin: 11, label: 'QD', role: 'OUTPUT' },
    { pin: 12, label: 'QA', role: 'OUTPUT' },
    { pin: 13, label: 'NC', role: 'INPUT' },
    { pin: 14, label: 'CLKA', role: 'INPUT' },
  ],
  createState() {
    return { mod2: 0, mod6: 0, prevClkA: null, prevClkB: null }
  },
  cloneState(state) {
    return { ...state }
  },
  evaluate(inputs, state) {
    const clkB = toBoolean(inputs[1])
    const r01 = toBoolean(inputs[6])
    const r02 = toBoolean(inputs[7])
    const clkA = toBoolean(inputs[14])

    const clr0 = r01 === true && r02 === true
    const clr0Unknown = (r01 === null && r02 !== false) || (r02 === null && r01 !== false)

    let nextMod2 = state.mod2
    let nextMod6 = state.mod6

    if (clr0) {
      nextMod2 = 0
      nextMod6 = 0
    } else if (clr0Unknown) {
      nextMod2 = null
      nextMod6 = null
    } else {
      if (state.prevClkA === true && clkA === false) {
        nextMod2 = state.mod2 === null ? null : state.mod2 ^ 1
      }
      if (state.prevClkB === true && clkB === false) {
        nextMod6 = state.mod6 === null ? null : (state.mod6 + 1) % 6
      }
    }

    const qdcb = nextMod6 === null ? null : MOD6_TABLE[nextMod6]
    return {
      outputs: {
        12: nextMod2 === null ? 'X' : fromBoolean(nextMod2 === 1),
        9: qdcb === null ? 'X' : fromBoolean((qdcb & 1) !== 0),
        8: qdcb === null ? 'X' : fromBoolean((qdcb & 2) !== 0),
        11: qdcb === null ? 'X' : fromBoolean((qdcb & 4) !== 0),
      },
      nextState: { mod2: nextMod2, mod6: nextMod6, prevClkA: clkA, prevClkB: clkB },
    }
  },
}
