import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS241 — Octal Non-Inverting Buffer / Line Driver with Tri-State Outputs.
 * TI SN74LS241 DIP-20 pinout: pin 10 = GND, pin 20 = VCC.
 *
 * - Bank 1 enabled by 1G̅ (pin 1) = LOW (active-LOW): 1A1..1A4 -> 1Y1..1Y4.
 * - Bank 2 enabled by 2G (pin 19) = HIGH (active-HIGH): 2A1..2A4 -> 2Y1..2Y4.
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
  enabled: boolean | null,
  pairs: readonly (readonly [number, number])[],
  outputs: Record<number, LogicLevel>,
): void {
  for (const [aPin, yPin] of pairs) {
    if (enabled === false) outputs[yPin] = 'Z'
    else if (enabled === null) outputs[yPin] = 'X'
    else {
      const a = toBoolean(inputs[aPin])
      outputs[yPin] = a === null ? 'X' : fromBoolean(a)
    }
  }
}

export const IC_74LS241: ICDef = {
  id: '74LS241',
  name: 'Octal Non-Inverting Buffer (1G̅/2G)',
  category: 'bus',
  pinsPerSide: 10,
  propagationDelayNs: 12,
  pins: [
    { pin: 1, label: '1G̅', role: 'INPUT' },
    { pin: 2, label: '1A1', role: 'INPUT' },
    { pin: 3, label: '2Y4', role: 'OUTPUT' },
    { pin: 4, label: '1A2', role: 'INPUT' },
    { pin: 5, label: '2Y3', role: 'OUTPUT' },
    { pin: 6, label: '1A3', role: 'INPUT' },
    { pin: 7, label: '2Y2', role: 'OUTPUT' },
    { pin: 8, label: '1A4', role: 'INPUT' },
    { pin: 9, label: '2Y1', role: 'OUTPUT' },
    { pin: 10, label: 'GND', role: 'GND' },
    { pin: 11, label: '2A1', role: 'INPUT' },
    { pin: 12, label: '1Y4', role: 'OUTPUT' },
    { pin: 13, label: '2A2', role: 'INPUT' },
    { pin: 14, label: '1Y3', role: 'OUTPUT' },
    { pin: 15, label: '2A3', role: 'INPUT' },
    { pin: 16, label: '1Y2', role: 'OUTPUT' },
    { pin: 17, label: '2A4', role: 'INPUT' },
    { pin: 18, label: '1Y1', role: 'OUTPUT' },
    { pin: 19, label: '2G', role: 'INPUT' },
    { pin: 20, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const outputs: Record<number, LogicLevel> = {}
    const g1Bar = toBoolean(inputs[1])
    const g2 = toBoolean(inputs[19])
    evalBank(inputs, g1Bar === null ? null : !g1Bar, BANK1, outputs)
    evalBank(inputs, g2, BANK2, outputs)
    return { outputs }
  },
}
