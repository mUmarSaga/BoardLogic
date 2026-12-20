import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * NE555 — Astable / Monostable Precision Timer IC.
 * TI NE555P DIP-8 pinout: pin 1 = GND, pin 8 = VCC.
 *
 * - RESET̅ (pin 4): active-LOW reset; forces OUT=0 and DISCH=0, halting oscillation.
 * - TRIG (pin 2) & THRES (pin 6):
 *   - Both LOW or floating ('Z'): astable mode, toggling via `nextWakeupNs` with
 *     half-period scaled by `ctx.param` (0 = slowest 1000ns, 1 = fastest 100ns).
 *   - Driven monostable levels:
 *     - TRIG=0, THRES=1 -> set (OUT=1, DISCH='Z')
 *     - TRIG=1, THRES=1 -> reset (OUT=0, DISCH='0')
 *     - TRIG=1, THRES=0 -> hold current state
 * - DISCH (pin 7): open-collector discharge ('0' when OUT=0, 'Z' when OUT=1).
 */
const MIN_HALF_PERIOD_NS = 100
const MAX_HALF_PERIOD_NS = 1000

export interface StateNE555 {
  readonly outputHigh: boolean
  readonly lastToggleNs: number
}

function halfPeriodFromParam(param: number | undefined): number {
  const raw = param ?? 0.5
  const clamped = Math.min(1, Math.max(0, Number.isFinite(raw) ? raw : 0.5))
  return Math.round(MAX_HALF_PERIOD_NS - clamped * (MAX_HALF_PERIOD_NS - MIN_HALF_PERIOD_NS))
}

function outputsFor(high: boolean): Record<number, LogicLevel> {
  return {
    3: fromBoolean(high), // OUT
    7: high ? 'Z' : '0', // DISCH (open-collector)
  }
}

export const IC_NE555: ICDef<StateNE555> = {
  id: 'NE555',
  name: 'Astable / Monostable Timer IC',
  category: 'timer',
  pinsPerSide: 4,
  propagationDelayNs: 10,
  pins: [
    { pin: 1, label: 'GND', role: 'GND' },
    { pin: 2, label: 'TRIG', role: 'INPUT' },
    { pin: 3, label: 'OUT', role: 'OUTPUT' },
    { pin: 4, label: 'RESET̅', role: 'INPUT' },
    { pin: 5, label: 'CTRL', role: 'INPUT' },
    { pin: 6, label: 'THRES', role: 'INPUT' },
    { pin: 7, label: 'DISCH', role: 'OUTPUT' },
    { pin: 8, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return { outputHigh: false, lastToggleNs: 0 }
  },
  cloneState(state) {
    return { ...state }
  },
  evaluate(inputs, state, ctx) {
    const resetBar = toBoolean(inputs[4])

    if (resetBar === false) {
      return {
        outputs: outputsFor(false),
        nextState: { outputHigh: false, lastToggleNs: ctx.timeNs },
      }
    }
    if (resetBar === null) {
      return {
        outputs: { 3: 'X', 7: 'X' },
        nextState: state,
      }
    }

    const trigRaw = inputs[2]
    const thresRaw = inputs[6]
    if (trigRaw === 'X' || thresRaw === 'X') {
      return {
        outputs: { 3: 'X', 7: 'X' },
        nextState: state,
      }
    }

    const trig = toBoolean(trigRaw)
    const thres = toBoolean(thresRaw)

    // Monostable / SR-latch mode when both trigger and threshold are actively driven
    // (excluding both-LOW which runs as astable oscillation).
    if (trig !== null && thres !== null && (trig || thres)) {
      let nextHigh = state.outputHigh
      if (!trig && thres) nextHigh = true // TRIG LOW sets output HIGH
      else if (trig && thres) nextHigh = false // THRES HIGH (with TRIG HIGH) resets LOW
      return {
        outputs: outputsFor(nextHigh),
        nextState: { outputHigh: nextHigh, lastToggleNs: ctx.timeNs },
      }
    }

    // Astable oscillation mode.
    const halfPeriodNs = halfPeriodFromParam(ctx.param)
    let nextHigh = state.outputHigh
    let nextLastToggle = state.lastToggleNs

    if (ctx.timeNs >= state.lastToggleNs + halfPeriodNs) {
      nextHigh = !state.outputHigh
      nextLastToggle = ctx.timeNs
    }

    const nextWakeupNs = nextLastToggle + halfPeriodNs
    return {
      outputs: outputsFor(nextHigh),
      nextState: { outputHigh: nextHigh, lastToggleNs: nextLastToggle },
      nextWakeupNs,
    }
  },
}
