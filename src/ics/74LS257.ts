import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS257 — Quad 2-to-1 Data Selector / Multiplexer with Tri-State Outputs.
 * TI SN74LS257B DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * - G̅ (pin 15): active-LOW output enable; HIGH tri-states all 1Y..4Y to 'Z'.
 * - S (pin 1): select; LOW routes A, HIGH routes B.
 */
const MUXES: readonly (readonly [aPin: number, bPin: number, yPin: number])[] = [
  [2, 3, 4],
  [5, 6, 7],
  [11, 10, 9],
  [14, 13, 12],
]

export const IC_74LS257: ICDef = {
  id: '74LS257',
  name: 'Quad 2-to-1 Mux (Tri-State)',
  category: 'mux',
  pinsPerSide: 8,
  propagationDelayNs: 14,
  pins: [
    { pin: 1, label: 'S', role: 'INPUT' },
    { pin: 2, label: '1A', role: 'INPUT' },
    { pin: 3, label: '1B', role: 'INPUT' },
    { pin: 4, label: '1Y', role: 'OUTPUT' },
    { pin: 5, label: '2A', role: 'INPUT' },
    { pin: 6, label: '2B', role: 'INPUT' },
    { pin: 7, label: '2Y', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: '3Y', role: 'OUTPUT' },
    { pin: 10, label: '3B', role: 'INPUT' },
    { pin: 11, label: '3A', role: 'INPUT' },
    { pin: 12, label: '4Y', role: 'OUTPUT' },
    { pin: 13, label: '4B', role: 'INPUT' },
    { pin: 14, label: '4A', role: 'INPUT' },
    { pin: 15, label: 'G̅', role: 'INPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const outputs: Record<number, LogicLevel> = {}
    const s = toBoolean(inputs[1])
    const gBar = toBoolean(inputs[15])

    if (gBar === true) {
      for (const [, , yPin] of MUXES) outputs[yPin] = 'Z'
      return { outputs }
    }
    if (gBar === null || s === null) {
      for (const [, , yPin] of MUXES) outputs[yPin] = 'X'
      return { outputs }
    }

    for (const [aPin, bPin, yPin] of MUXES) {
      const val = toBoolean(inputs[s ? bPin : aPin])
      outputs[yPin] = val === null ? 'X' : fromBoolean(val)
    }
    return { outputs }
  },
}
