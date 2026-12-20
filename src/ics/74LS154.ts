import { toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS154 — 4-to-16 Line Decoder / Demultiplexer (Active-LOW outputs).
 * TI SN74LS154 DIP-24 (600-mil, rowSpan: 6) pinout: pin 12 = GND, pin 24 = VCC.
 *
 * - Enable: G1̅ (pin 18) = LOW and G2̅ (pin 19) = LOW.
 * - Select: D (pin 20, MSB), C (pin 21), B (pin 22), A (pin 23, LSB).
 * - Outputs 0̅..15̅: pins 1..11, 13..17.
 */
const OUTPUT_PINS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17]

export const IC_74LS154: ICDef = {
  id: '74LS154',
  name: '4-to-16 Line Decoder / Demux',
  category: 'mux',
  pinsPerSide: 12,
  rowSpan: 6,
  propagationDelayNs: 20,
  pins: [
    { pin: 1, label: '0̅', role: 'OUTPUT' },
    { pin: 2, label: '1̅', role: 'OUTPUT' },
    { pin: 3, label: '2̅', role: 'OUTPUT' },
    { pin: 4, label: '3̅', role: 'OUTPUT' },
    { pin: 5, label: '4̅', role: 'OUTPUT' },
    { pin: 6, label: '5̅', role: 'OUTPUT' },
    { pin: 7, label: '6̅', role: 'OUTPUT' },
    { pin: 8, label: '7̅', role: 'OUTPUT' },
    { pin: 9, label: '8̅', role: 'OUTPUT' },
    { pin: 10, label: '9̅', role: 'OUTPUT' },
    { pin: 11, label: '10̅', role: 'OUTPUT' },
    { pin: 12, label: 'GND', role: 'GND' },
    { pin: 13, label: '11̅', role: 'OUTPUT' },
    { pin: 14, label: '12̅', role: 'OUTPUT' },
    { pin: 15, label: '13̅', role: 'OUTPUT' },
    { pin: 16, label: '14̅', role: 'OUTPUT' },
    { pin: 17, label: '15̅', role: 'OUTPUT' },
    { pin: 18, label: 'G1̅', role: 'INPUT' },
    { pin: 19, label: 'G2̅', role: 'INPUT' },
    { pin: 20, label: 'D', role: 'INPUT' },
    { pin: 21, label: 'C', role: 'INPUT' },
    { pin: 22, label: 'B', role: 'INPUT' },
    { pin: 23, label: 'A', role: 'INPUT' },
    { pin: 24, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const outputs: Record<number, LogicLevel> = {}
    const g1 = toBoolean(inputs[18])
    const g2 = toBoolean(inputs[19])

    if (g1 === true || g2 === true) {
      for (const p of OUTPUT_PINS) outputs[p] = '1'
      return { outputs }
    }
    if (g1 === null || g2 === null) {
      for (const p of OUTPUT_PINS) outputs[p] = 'X'
      return { outputs }
    }

    const a = toBoolean(inputs[23])
    const b = toBoolean(inputs[22])
    const c = toBoolean(inputs[21])
    const d = toBoolean(inputs[20])
    if (a === null || b === null || c === null || d === null) {
      for (const p of OUTPUT_PINS) outputs[p] = 'X'
      return { outputs }
    }

    const sel = (d ? 8 : 0) | (c ? 4 : 0) | (b ? 2 : 0) | (a ? 1 : 0)
    for (let i = 0; i < 16; i++) {
      outputs[OUTPUT_PINS[i]] = i === sel ? '0' : '1'
    }
    return { outputs }
  },
}
