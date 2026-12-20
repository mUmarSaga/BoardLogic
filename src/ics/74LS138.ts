import { toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS138 — 3-to-8 Line Decoder / Demultiplexer (Active-LOW outputs).
 * DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 * Enable condition: G1 = HIGH, G2A̅ = LOW, G2B̅ = LOW.
 */
const OUTPUT_PINS: readonly number[] = [15, 14, 13, 12, 11, 10, 9, 7] // Y0̅..Y7̅

export const IC_74LS138: ICDef = {
  id: '74LS138',
  name: '3-to-8 Line Decoder',
  category: 'mux',
  pinsPerSide: 8,
  propagationDelayNs: 20,
  pins: [
    { pin: 1, label: 'A', role: 'INPUT' },
    { pin: 2, label: 'B', role: 'INPUT' },
    { pin: 3, label: 'C', role: 'INPUT' },
    { pin: 4, label: 'G2A̅', role: 'INPUT' },
    { pin: 5, label: 'G2B̅', role: 'INPUT' },
    { pin: 6, label: 'G1', role: 'INPUT' },
    { pin: 7, label: 'Y7̅', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'Y6̅', role: 'OUTPUT' },
    { pin: 10, label: 'Y5̅', role: 'OUTPUT' },
    { pin: 11, label: 'Y4̅', role: 'OUTPUT' },
    { pin: 12, label: 'Y3̅', role: 'OUTPUT' },
    { pin: 13, label: 'Y2̅', role: 'OUTPUT' },
    { pin: 14, label: 'Y1̅', role: 'OUTPUT' },
    { pin: 15, label: 'Y0̅', role: 'OUTPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const outputs: Record<number, LogicLevel> = {}
    const g2a = toBoolean(inputs[4])
    const g2b = toBoolean(inputs[5])
    const g1 = toBoolean(inputs[6])

    // Any active disabling signal forces all active-LOW outputs HIGH.
    if (g1 === false || g2a === true || g2b === true) {
      for (const pin of OUTPUT_PINS) outputs[pin] = '1'
      return { outputs }
    }

    // If enable state is unknown, outputs are unknown.
    if (g1 === null || g2a === null || g2b === null) {
      for (const pin of OUTPUT_PINS) outputs[pin] = 'X'
      return { outputs }
    }

    const a = toBoolean(inputs[1])
    const b = toBoolean(inputs[2])
    const c = toBoolean(inputs[3])

    if (a === null || b === null || c === null) {
      for (const pin of OUTPUT_PINS) outputs[pin] = 'X'
      return { outputs }
    }

    const selected = (c ? 4 : 0) | (b ? 2 : 0) | (a ? 1 : 0)
    for (let i = 0; i < OUTPUT_PINS.length; i++) {
      outputs[OUTPUT_PINS[i]] = i === selected ? '0' : '1'
    }
    return { outputs }
  },
}