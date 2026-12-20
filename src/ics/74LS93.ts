import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef } from './types'

/**
 * 74LS93 — 4-Bit Binary Ripple Counter.
 * TI SN74LS93 DIP-14 pinout: NON-STANDARD power pins — pin 5 = VCC, pin 10 = GND.
 *
 * Separate divide-by-2 (CLKA pin 14 -> QA pin 12, neg-edge) and divide-by-8
 * (CLKB pin 1 -> QB pin 9, QC pin 8, QD pin 11, neg-edge).
 * Reset: R0(1)=1 & R0(2)=1 forces QA=QB=QC=QD=0.
 */
export interface State74LS93 {
  readonly mod2: number | null // 0..1
  readonly mod8: number | null // 0..7
  readonly prevClkA: boolean | null
  readonly prevClkB: boolean | null
}

export const IC_74LS93: ICDef<State74LS93> = {
  id: '74LS93',
  name: '4-Bit Binary Ripple Counter',
  category: 'counter',
  pinsPerSide: 7,
  propagationDelayNs: 22,
  pins: [
    { pin: 1, label: 'CLKB', role: 'INPUT' },
    { pin: 2, label: 'R0(1)', role: 'INPUT' },
    { pin: 3, label: 'R0(2)', role: 'INPUT' },
    { pin: 4, label: 'NC', role: 'INPUT' },
    { pin: 5, label: 'VCC', role: 'VCC' },
    { pin: 6, label: 'NC', role: 'INPUT' },
    { pin: 7, label: 'NC', role: 'INPUT' },
    { pin: 8, label: 'QC', role: 'OUTPUT' },
    { pin: 9, label: 'QB', role: 'OUTPUT' },
    { pin: 10, label: 'GND', role: 'GND' },
    { pin: 11, label: 'QD', role: 'OUTPUT' },
    { pin: 12, label: 'QA', role: 'OUTPUT' },
    { pin: 13, label: 'NC', role: 'INPUT' },
    { pin: 14, label: 'CLKA', role: 'INPUT' },
  ],
  createState() {
    return { mod2: 0, mod8: 0, prevClkA: null, prevClkB: null }
  },
  cloneState(state) {
    return { ...state }
  },
  evaluate(inputs, state) {
    const clkB = toBoolean(inputs[1])
    const r01 = toBoolean(inputs[2])
    const r02 = toBoolean(inputs[3])
    const clkA = toBoolean(inputs[14])

    const clr0 = r01 === true && r02 === true
    const clr0Unknown = (r01 === null && r02 !== false) || (r02 === null && r01 !== false)

    let nextMod2 = state.mod2
    let nextMod8 = state.mod8

    if (clr0) {
      nextMod2 = 0
      nextMod8 = 0
    } else if (clr0Unknown) {
      nextMod2 = null
      nextMod8 = null
    } else {
      if (state.prevClkA === true && clkA === false) {
        nextMod2 = state.mod2 === null ? null : state.mod2 ^ 1
      }
      if (state.prevClkB === true && clkB === false) {
        nextMod8 = state.mod8 === null ? null : (state.mod8 + 1) & 7
      }
    }

    return {
      outputs: {
        12: nextMod2 === null ? 'X' : fromBoolean(nextMod2 === 1),
        9: nextMod8 === null ? 'X' : fromBoolean((nextMod8 & 1) !== 0),
        8: nextMod8 === null ? 'X' : fromBoolean((nextMod8 & 2) !== 0),
        11: nextMod8 === null ? 'X' : fromBoolean((nextMod8 & 4) !== 0),
      },
      nextState: { mod2: nextMod2, mod8: nextMod8, prevClkA: clkA, prevClkB: clkB },
    }
  },
}
