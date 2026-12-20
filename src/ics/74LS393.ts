import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef } from './types'

/**
 * 74LS393 — Dual 4-Bit Binary Ripple Counter.
 * TI SN74LS393 DIP-14 pinout: pin 7 = GND, pin 14 = VCC.
 *
 * Two independent 4-bit binary counters:
 * - CLR (pins 2, 12): active-HIGH asynchronous clear.
 * - CLK (pins 1, 13): negative-edge (HIGH -> LOW) triggered clock.
 */
interface CounterState {
  readonly count: number | null
  readonly prevClk: boolean | null
}

export interface State74LS393 {
  readonly c1: CounterState
  readonly c2: CounterState
}

function stepCounter(clk: boolean | null, clr: boolean | null, prev: CounterState): CounterState {
  if (clr === true) return { count: 0, prevClk: clk }
  if (clr === null) return { count: null, prevClk: clk }
  let nextCount = prev.count
  if (prev.prevClk === true && clk === false) {
    nextCount = prev.count === null ? null : (prev.count + 1) & 0x0f
  }
  return { count: nextCount, prevClk: clk }
}

export const IC_74LS393: ICDef<State74LS393> = {
  id: '74LS393',
  name: 'Dual 4-Bit Binary Ripple Counter',
  category: 'counter',
  pinsPerSide: 7,
  propagationDelayNs: 22,
  pins: [
    { pin: 1, label: '1CLK', role: 'INPUT' },
    { pin: 2, label: '1CLR', role: 'INPUT' },
    { pin: 3, label: '1QA', role: 'OUTPUT' },
    { pin: 4, label: '1QB', role: 'OUTPUT' },
    { pin: 5, label: '1QC', role: 'OUTPUT' },
    { pin: 6, label: '1QD', role: 'OUTPUT' },
    { pin: 7, label: 'GND', role: 'GND' },
    { pin: 8, label: '2QD', role: 'OUTPUT' },
    { pin: 9, label: '2QC', role: 'OUTPUT' },
    { pin: 10, label: '2QB', role: 'OUTPUT' },
    { pin: 11, label: '2QA', role: 'OUTPUT' },
    { pin: 12, label: '2CLR', role: 'INPUT' },
    { pin: 13, label: '2CLK', role: 'INPUT' },
    { pin: 14, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return {
      c1: { count: 0, prevClk: null },
      c2: { count: 0, prevClk: null },
    }
  },
  cloneState(state) {
    return { c1: { ...state.c1 }, c2: { ...state.c2 } }
  },
  evaluate(inputs, state) {
    const c1 = stepCounter(toBoolean(inputs[1]), toBoolean(inputs[2]), state.c1)
    const c2 = stepCounter(toBoolean(inputs[13]), toBoolean(inputs[12]), state.c2)
    return {
      outputs: {
        3: c1.count === null ? 'X' : fromBoolean((c1.count & 1) !== 0),
        4: c1.count === null ? 'X' : fromBoolean((c1.count & 2) !== 0),
        5: c1.count === null ? 'X' : fromBoolean((c1.count & 4) !== 0),
        6: c1.count === null ? 'X' : fromBoolean((c1.count & 8) !== 0),
        11: c2.count === null ? 'X' : fromBoolean((c2.count & 1) !== 0),
        10: c2.count === null ? 'X' : fromBoolean((c2.count & 2) !== 0),
        9: c2.count === null ? 'X' : fromBoolean((c2.count & 4) !== 0),
        8: c2.count === null ? 'X' : fromBoolean((c2.count & 8) !== 0),
      },
      nextState: { c1, c2 },
    }
  },
}
