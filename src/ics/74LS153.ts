import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS153 — Dual 4-to-1 Data Selector / Multiplexer.
 * TI SN74LS153 DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * Common select inputs: B (pin 2, MSB), A (pin 14, LSB).
 * - Half 1: 1G̅ (pin 1), 1C0..1C3 (pins 6, 5, 4, 3) -> 1Y (pin 7).
 * - Half 2: 2G̅ (pin 15), 2C0..2C3 (pins 10, 11, 12, 13) -> 2Y (pin 9).
 */
const MUX1_PINS: readonly number[] = [6, 5, 4, 3]
const MUX2_PINS: readonly number[] = [10, 11, 12, 13]

function evalHalf(
  inputs: Readonly<Record<number, LogicLevel>>,
  gBarPin: number,
  dataPins: readonly number[],
  selA: boolean | null,
  selB: boolean | null,
): LogicLevel {
  const gBar = toBoolean(inputs[gBarPin])
  if (gBar === true) return '0'
  if (gBar === null || selA === null || selB === null) return 'X'
  const idx = (selB ? 2 : 0) | (selA ? 1 : 0)
  const d = toBoolean(inputs[dataPins[idx]])
  return d === null ? 'X' : fromBoolean(d)
}

export const IC_74LS153: ICDef = {
  id: '74LS153',
  name: 'Dual 4-to-1 Data Selector / Mux',
  category: 'mux',
  pinsPerSide: 8,
  propagationDelayNs: 18,
  pins: [
    { pin: 1, label: '1G̅', role: 'INPUT' },
    { pin: 2, label: 'B', role: 'INPUT' },
    { pin: 3, label: '1C3', role: 'INPUT' },
    { pin: 4, label: '1C2', role: 'INPUT' },
    { pin: 5, label: '1C1', role: 'INPUT' },
    { pin: 6, label: '1C0', role: 'INPUT' },
    { pin: 7, label: '1Y', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: '2Y', role: 'OUTPUT' },
    { pin: 10, label: '2C0', role: 'INPUT' },
    { pin: 11, label: '2C1', role: 'INPUT' },
    { pin: 12, label: '2C2', role: 'INPUT' },
    { pin: 13, label: '2C3', role: 'INPUT' },
    { pin: 14, label: 'A', role: 'INPUT' },
    { pin: 15, label: '2G̅', role: 'INPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const a = toBoolean(inputs[14])
    const b = toBoolean(inputs[2])
    return {
      outputs: {
        7: evalHalf(inputs, 1, MUX1_PINS, a, b),
        9: evalHalf(inputs, 15, MUX2_PINS, a, b),
      },
    }
  },
}
