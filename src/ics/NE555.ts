import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * NE555 — Astable / Monostable Precision Timer IC.
 * TI NE555P DIP-8 pinout: pin 1 = GND, pin 8 = VCC.
 *
 * - RESET̅ (pin 4): active-LOW reset; forces OUT=0 and DISCH=0, halting oscillation.
 * - Real-world Astable RC Mode (when R1, R2, C are wired to pins 7, 6, 2):
 *     t_high = ln(2) × (R1 + R2) × C
 *     t_low  = ln(2) × R2 × C
 *     f      = 1 / (t_high + t_low) ≈ 1.4427 / ((R1 + 2·R2) × C)
 * - Fallback / Monostable Mode (when no RC network is attached):
 *   - Both TRIG & THRES LOW or floating ('Z'): astable mode scaled by `ctx.param` (100ns–1000ns).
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
  readonly pulseEndNs?: number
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

    // Real-world RC mode (astable or monostable) when R/C network is wired to pins 7, 6, 2.
    if (ctx.rcTiming) {
      if (ctx.rcTiming.mode === 'monostable') {
        const trig = toBoolean(trigRaw)
        const now = ctx.timeNs
        let pulseEnd = state.pulseEndNs

        if (trig === false) {
          // Active-LOW trigger pulse starts (or holds) the monostable HIGH output
          if (!state.outputHigh || pulseEnd === undefined) {
            pulseEnd = now + ctx.rcTiming.tHighNs
          }
          return {
            outputs: outputsFor(true),
            nextState: { outputHigh: true, lastToggleNs: now, pulseEndNs: pulseEnd },
            nextWakeupNs: pulseEnd,
          }
        }

        if (state.outputHigh && pulseEnd !== undefined && now < pulseEnd) {
          return {
            outputs: outputsFor(true),
            nextState: { outputHigh: true, lastToggleNs: state.lastToggleNs, pulseEndNs: pulseEnd },
            nextWakeupNs: pulseEnd,
          }
        }

        return {
          outputs: outputsFor(false),
          nextState: { outputHigh: false, lastToggleNs: now, pulseEndNs: undefined },
        }
      }

      const { tHighNs, tLowNs } = ctx.rcTiming
      let nextHigh = state.outputHigh
      let nextLastToggle = state.lastToggleNs
      const activeDuration = nextHigh ? tHighNs : tLowNs

      if (ctx.timeNs >= nextLastToggle + activeDuration) {
        nextHigh = !nextHigh
        nextLastToggle = ctx.timeNs
      }

      const nextDuration = nextHigh ? tHighNs : tLowNs
      return {
        outputs: outputsFor(nextHigh),
        nextState: { outputHigh: nextHigh, lastToggleNs: nextLastToggle },
        nextWakeupNs: nextLastToggle + nextDuration,
      }
    }

    if (trigRaw === 'X' || thresRaw === 'X') {
      return {
        outputs: { 3: 'X', 7: 'X' },
        nextState: state,
      }
    }

    const trig = toBoolean(trigRaw)
    const thres = toBoolean(thresRaw)

    // Bistable / Monostable comparator mode when both TRIG and THRES are driven (not floating):
    // - TRIG=0 (below 1/3 VCC) -> SET (OUT=1, DISCH='Z') — used by Ben Eater's SPDT debouncer!
    // - TRIG=1, THRES=1 (above 2/3 VCC) -> RESET (OUT=0, DISCH='0')
    // - TRIG=1, THRES=0 -> HOLD current state
    if (trig !== null && thres !== null) {
      let nextHigh = state.outputHigh
      if (!trig) nextHigh = true
      else if (thres) nextHigh = false
      return {
        outputs: outputsFor(nextHigh),
        nextState: { outputHigh: nextHigh, lastToggleNs: ctx.timeNs },
      }
    }

    // Fallback astable oscillation mode ONLY when `ctx.param` is explicitly provided (unit tests).
    // On a live breadboard with unwired/floating TRIG & THRES, stay idle ('0') instead of spamming 1 MHz events.
    if (ctx.param === undefined) {
      return {
        outputs: outputsFor(state.outputHigh),
        nextState: state,
      }
    }

    const halfPeriodNs = halfPeriodFromParam(ctx.param)
    let nextHigh = state.outputHigh
    let nextLastToggle = ctx.timeNs < state.lastToggleNs ? ctx.timeNs : state.lastToggleNs

    if (ctx.timeNs >= nextLastToggle + halfPeriodNs) {
      nextHigh = !nextHigh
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
