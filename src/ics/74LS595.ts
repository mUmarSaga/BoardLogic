import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS595 — 8-Bit Serial-In / Parallel-Out Shift Register with Output Latches & Tri-State.
 * TI SN74LS595 / 74HC595 DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * - SRCLR̅ (pin 10): active-LOW asynchronous clear of the shift register (not storage latch).
 * - SRCLK (pin 11): positive-edge shifts SER (pin 14) -> shift[0] -> ... -> shift[7].
 * - RCLK (pin 12): positive-edge copies shift register into output storage latch.
 *   (When SRCLK and RCLK rise simultaneously, latch captures the pre-shift state.)
 * - QH' (pin 9): cascade serial output directly from shift[7] (always driven).
 * - OE̅ (pin 13): active-LOW tri-state enable for parallel outputs QA..QH.
 */
const Q_PINS: readonly number[] = [15, 1, 2, 3, 4, 5, 6, 7] // QA..QH

export interface State74LS595 {
  readonly shift: readonly (boolean | null)[]
  readonly latch: readonly (boolean | null)[]
  readonly prevSrClk: boolean | null
  readonly prevRClk: boolean | null
}

export const IC_74LS595: ICDef<State74LS595> = {
  id: '74LS595',
  name: '8-Bit Shift Register (Latch + Tri-State)',
  category: 'register',
  pinsPerSide: 8,
  propagationDelayNs: 22,
  pins: [
    { pin: 1, label: 'QB', role: 'OUTPUT' },
    { pin: 2, label: 'QC', role: 'OUTPUT' },
    { pin: 3, label: 'QD', role: 'OUTPUT' },
    { pin: 4, label: 'QE', role: 'OUTPUT' },
    { pin: 5, label: 'QF', role: 'OUTPUT' },
    { pin: 6, label: 'QG', role: 'OUTPUT' },
    { pin: 7, label: 'QH', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: "QH'", role: 'OUTPUT' },
    { pin: 10, label: 'SRCLR̅', role: 'INPUT' },
    { pin: 11, label: 'SRCLK', role: 'INPUT' },
    { pin: 12, label: 'RCLK', role: 'INPUT' },
    { pin: 13, label: 'OE̅', role: 'INPUT' },
    { pin: 14, label: 'SER', role: 'INPUT' },
    { pin: 15, label: 'QA', role: 'OUTPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return {
      shift: [false, false, false, false, false, false, false, false],
      latch: [false, false, false, false, false, false, false, false],
      prevSrClk: null,
      prevRClk: null,
    }
  },
  cloneState(state) {
    return {
      shift: [...state.shift],
      latch: [...state.latch],
      prevSrClk: state.prevSrClk,
      prevRClk: state.prevRClk,
    }
  },
  evaluate(inputs, state) {
    const srClrBar = toBoolean(inputs[10])
    const srClk = toBoolean(inputs[11])
    const rClk = toBoolean(inputs[12])
    const oeBar = toBoolean(inputs[13])
    const ser = toBoolean(inputs[14])

    // Storage latch captures the shift register value prior to a simultaneous shift edge.
    const nextLatch = state.prevRClk === false && rClk === true ? [...state.shift] : state.latch

    let nextShift = state.shift
    if (srClrBar === false) {
      nextShift = [false, false, false, false, false, false, false, false]
    } else if (srClrBar === null) {
      nextShift = [null, null, null, null, null, null, null, null]
    } else if (state.prevSrClk === false && srClk === true) {
      nextShift = [ser, ...state.shift.slice(0, 7)]
    }

    const qhPrime = nextShift[7]
    const outputs: Record<number, LogicLevel> = {
      9: qhPrime === null ? 'X' : fromBoolean(qhPrime),
    }

    if (oeBar === true) {
      for (const p of Q_PINS) outputs[p] = 'Z'
    } else if (oeBar === null) {
      for (const p of Q_PINS) outputs[p] = 'X'
    } else {
      for (let i = 0; i < 8; i++) {
        const b = nextLatch[i]
        outputs[Q_PINS[i]] = b === null ? 'X' : fromBoolean(b)
      }
    }

    return {
      outputs,
      nextState: {
        shift: nextShift,
        latch: nextLatch,
        prevSrClk: srClk,
        prevRClk: rClk,
      },
    }
  },
}
