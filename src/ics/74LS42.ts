import { toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS42 — 4-to-10 BCD-to-Decimal Decoder (Active-LOW outputs).
 * TI SN74LS42 DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 * Inputs: A=15 (LSB), B=14, C=13, D=12 (MSB).
 * Outputs 0̅..9̅: pins 1..7, 9..11. Invalid BCD (10..15) drives all outputs HIGH.
 */
const OUTPUT_PINS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11]

export const IC_74LS42: ICDef = {
  id: '74LS42',
  name: '4-to-10 BCD-to-Decimal Decoder',
  category: 'mux',
  pinsPerSide: 8,
  propagationDelayNs: 18,
  pins: [
    { pin: 1, label: '0̅', role: 'OUTPUT' },
    { pin: 2, label: '1̅', role: 'OUTPUT' },
    { pin: 3, label: '2̅', role: 'OUTPUT' },
    { pin: 4, label: '3̅', role: 'OUTPUT' },
    { pin: 5, label: '4̅', role: 'OUTPUT' },
    { pin: 6, label: '5̅', role: 'OUTPUT' },
    { pin: 7, label: '6̅', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: '7̅', role: 'OUTPUT' },
    { pin: 10, label: '8̅', role: 'OUTPUT' },
    { pin: 11, label: '9̅', role: 'OUTPUT' },
    { pin: 12, label: 'D', role: 'INPUT' },
    { pin: 13, label: 'C', role: 'INPUT' },
    { pin: 14, label: 'B', role: 'INPUT' },
    { pin: 15, label: 'A', role: 'INPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const a = toBoolean(inputs[15])
    const b = toBoolean(inputs[14])
    const c = toBoolean(inputs[13])
    const d = toBoolean(inputs[12])

    const outputs: Record<number, LogicLevel> = {}
    if (a === null || b === null || c === null || d === null) {
      for (const p of OUTPUT_PINS) outputs[p] = 'X'
      return { outputs }
    }

    const val = (d ? 8 : 0) | (c ? 4 : 0) | (b ? 2 : 0) | (a ? 1 : 0)
    for (let i = 0; i < 10; i++) {
      outputs[OUTPUT_PINS[i]] = i === val ? '0' : '1'
    }
    return { outputs }
  },
}
