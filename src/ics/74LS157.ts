import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS157 — Quad 2-to-1 Line Data Selector / Multiplexer (non-inverting).
 * TI SN74LS157 DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 * Strobe G̅ (pin 15) is active-LOW; when HIGH, all outputs are forced LOW.
 * Select A̅/B (pin 1): LOW selects A inputs, HIGH selects B inputs.
 */
const CHANNELS: readonly (readonly [aPin: number, bPin: number, yPin: number])[] = [
  [2, 3, 4], // 1A, 1B, 1Y
  [5, 6, 7], // 2A, 2B, 2Y
  [11, 10, 9], // 3A, 3B, 3Y
  [14, 13, 12], // 4A, 4B, 4Y
]

export const IC_74LS157: ICDef = {
  id: '74LS157',
  name: 'Quad 2-to-1 Data Selector / Multiplexer',
  category: 'mux',
  pinsPerSide: 8,
  propagationDelayNs: 14,
  pins: [
    { pin: 1, label: 'A̅/B', role: 'INPUT' },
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
    const gBar = toBoolean(inputs[15])

    if (gBar === true) {
      for (const [, , yPin] of CHANNELS) outputs[yPin] = '0'
      return { outputs }
    }
    if (gBar === null) {
      for (const [, , yPin] of CHANNELS) outputs[yPin] = 'X'
      return { outputs }
    }

    const sel = toBoolean(inputs[1])
    if (sel === null) {
      for (const [, , yPin] of CHANNELS) outputs[yPin] = 'X'
      return { outputs }
    }

    for (const [aPin, bPin, yPin] of CHANNELS) {
      const selected = toBoolean(inputs[sel ? bPin : aPin])
      outputs[yPin] = selected === null ? 'X' : fromBoolean(selected)
    }

    return { outputs }
  },
}
