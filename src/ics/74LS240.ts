import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS240 — Octal Inverting Buffer / Line Driver with Tri-State Outputs.
 * TI SN74LS240 DIP-20 pinout: pin 10 = GND, pin 20 = VCC.
 *
 * - Bank 1 enabled by 1G̅ (pin 1) = LOW: 1A1..1A4 (2, 4, 6, 8) -> 1Y1̅..1Y4̅ (18, 16, 14, 12).
 * - Bank 2 enabled by 2G̅ (pin 19) = LOW: 2A1..2A4 (11, 13, 15, 17) -> 2Y1̅..2Y4̅ (9, 7, 5, 3).
 */
const BANK1: readonly (readonly [aPin: number, yPin: number])[] = [
  [2, 18],
  [4, 16],
  [6, 14],
  [8, 12],
]
const BANK2: readonly (readonly [aPin: number, yPin: number])[] = [
  [11, 9],
  [13, 7],
  [15, 5],
  [17, 3],
]

function evalBank(
  inputs: Readonly<Record<number, LogicLevel>>,
  gBarPin: number,
  pairs: readonly (readonly [number, number])[],
  outputs: Record<number, LogicLevel>,
): void {
  const gBar = toBoolean(inputs[gBarPin])
  for (const [aPin, yPin] of pairs) {
    if (gBar === true) outputs[yPin] = 'Z'
    else if (gBar === null) outputs[yPin] = 'X'
    else {
      const a = toBoolean(inputs[aPin])
      outputs[yPin] = a === null ? 'X' : fromBoolean(!a)
    }
  }
}

export const IC_74LS240: ICDef = {
  id: '74LS240',
  name: 'Octal Inverting Buffer (Tri-State)',
  category: 'bus',
  pinsPerSide: 10,
  propagationDelayNs: 12,
  pins: [
    { pin: 1, label: '1G̅', role: 'INPUT' },
    { pin: 2, label: '1A1', role: 'INPUT' },
    { pin: 3, label: '2Y4̅', role: 'OUTPUT' },
    { pin: 4, label: '1A2', role: 'INPUT' },
    { pin: 5, label: '2Y3̅', role: 'OUTPUT' },
    { pin: 6, label: '1A3', role: 'INPUT' },
    { pin: 7, label: '2Y2̅', role: 'OUTPUT' },
    { pin: 8, label: '1A4', role: 'INPUT' },
    { pin: 9, label: '2Y1̅', role: 'OUTPUT' },
    { pin: 10, label: 'GND', role: 'GND' },
    { pin: 11, label: '2A1', role: 'INPUT' },
    { pin: 12, label: '1Y4̅', role: 'OUTPUT' },
    { pin: 13, label: '2A2', role: 'INPUT' },
    { pin: 14, label: '1Y3̅', role: 'OUTPUT' },
    { pin: 15, label: '2A3', role: 'INPUT' },
    { pin: 16, label: '1Y2̅', role: 'OUTPUT' },
    { pin: 17, label: '2A4', role: 'INPUT' },
    { pin: 18, label: '1Y1̅', role: 'OUTPUT' },
    { pin: 19, label: '2G̅', role: 'INPUT' },
    { pin: 20, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const outputs: Record<number, LogicLevel> = {}
    evalBank(inputs, 1, BANK1, outputs)
    evalBank(inputs, 19, BANK2, outputs)
    return { outputs }
  },
}
