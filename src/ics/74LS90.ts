import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef } from './types'

/**
 * 74LS90 — Decade (BCD) Ripple Counter.
 * TI SN74LS90 DIP-14 pinout: NON-STANDARD power pins — pin 5 = VCC, pin 10 = GND.
 *
 * Consists of a separate divide-by-2 stage (CLKA pin 14 -> QA pin 12, neg-edge)
 * and a divide-by-5 stage (CLKB pin 1 -> QB pin 9, QC pin 8, QD pin 11, neg-edge).
 * - R9(1)=1 & R9(2)=1 -> forces BCD 9 (QD=1, QC=0, QB=0, QA=1).
 * - Else R0(1)=1 & R0(2)=1 -> forces 0 (QD=0, QC=0, QB=0, QA=0).
 */
export interface State74LS90 {
  readonly mod2: number | null // 0..1
  readonly mod5: number | null // 0..4
  readonly prevClkA: boolean | null
  readonly prevClkB: boolean | null
}

export const IC_74LS90: ICDef<State74LS90> = {
  id: '74LS90',
  name: 'Decade (BCD) Ripple Counter',
  category: 'counter',
  pinsPerSide: 7,
  propagationDelayNs: 22,
  pins: [
    { pin: 1, label: 'CLKB', role: 'INPUT' },
    { pin: 2, label: 'R0(1)', role: 'INPUT' },
    { pin: 3, label: 'R0(2)', role: 'INPUT' },
    { pin: 4, label: 'NC', role: 'INPUT' },
    { pin: 5, label: 'VCC', role: 'VCC' },
    { pin: 6, label: 'R9(1)', role: 'INPUT' },
    { pin: 7, label: 'R9(2)', role: 'INPUT' },
    { pin: 8, label: 'QC', role: 'OUTPUT' },
    { pin: 9, label: 'QB', role: 'OUTPUT' },
    { pin: 10, label: 'GND', role: 'GND' },
    { pin: 11, label: 'QD', role: 'OUTPUT' },
    { pin: 12, label: 'QA', role: 'OUTPUT' },
    { pin: 13, label: 'NC', role: 'INPUT' },
    { pin: 14, label: 'CLKA', role: 'INPUT' },
  ],
  createState() {
    return { mod2: 0, mod5: 0, prevClkA: null, prevClkB: null }
  },
  cloneState(state) {
    return { ...state }
  },
  evaluate(inputs, state) {
    const clkB = toBoolean(inputs[1])
    const r01 = toBoolean(inputs[2])
    const r02 = toBoolean(inputs[3])
    const r91 = toBoolean(inputs[6])
    const r92 = toBoolean(inputs[7])
    const clkA = toBoolean(inputs[14])

    const set9 = r91 === true && r92 === true
    const set9Unknown = (r91 === null && r92 !== false) || (r92 === null && r91 !== false)
    const clr0 = r01 === true && r02 === true
    const clr0Unknown = (r01 === null && r02 !== false) || (r02 === null && r01 !== false)

    let nextMod2 = state.mod2
    let nextMod5 = state.mod5

    if (set9) {
      nextMod2 = 1
      nextMod5 = 4 // QD=1, QC=0, QB=0
    } else if (set9Unknown) {
      nextMod2 = null
      nextMod5 = null
    } else if (clr0) {
      nextMod2 = 0
      nextMod5 = 0
    } else if (clr0Unknown) {
      nextMod2 = null
      nextMod5 = null
    } else {
      if (state.prevClkA === true && clkA === false) {
        nextMod2 = state.mod2 === null ? null : state.mod2 ^ 1
      }
      if (state.prevClkB === true && clkB === false) {
        nextMod5 = state.mod5 === null ? null : (state.mod5 + 1) % 5
      }
    }

    return {
      outputs: {
        12: nextMod2 === null ? 'X' : fromBoolean(nextMod2 === 1),
        9: nextMod5 === null ? 'X' : fromBoolean((nextMod5 & 1) !== 0),
        8: nextMod5 === null ? 'X' : fromBoolean((nextMod5 & 2) !== 0),
        11: nextMod5 === null ? 'X' : fromBoolean((nextMod5 & 4) !== 0),
      },
      nextState: { mod2: nextMod2, mod5: nextMod5, prevClkA: clkA, prevClkB: clkB },
    }
  },
}
