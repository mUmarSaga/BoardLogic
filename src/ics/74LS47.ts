import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS47 — BCD-to-7-Segment Decoder/Driver (Active-LOW, Common-Anode).
 * TI SN74LS47 DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * Segments [a, b, c, d, e, f, g] on pins [13, 12, 11, 10, 9, 15, 14].
 * Active-LOW outputs: '0' = segment ON, '1' = segment OFF.
 *
 * Controls:
 * - BI̅/RBO̅ (pin 4): LOW blanks all segments ('1'). Drives '0' during ripple blanking.
 * - LT̅ (pin 3): LOW (with BI̅=HIGH) turns all segments ON ('0') for lamp test.
 * - RBI̅ (pin 5): LOW with BCD=0 and LT̅=HIGH blanks all segments and pulls RBO̅ LOW.
 */
const SEG_PINS: readonly number[] = [13, 12, 11, 10, 9, 15, 14] // a, b, c, d, e, f, g

// 1 = segment ON (inverted to '0' for active-LOW output), per TI SN74LS47 function table
const SEGMENT_ON: readonly number[] = [
  0b1111110, // 0
  0b0110000, // 1
  0b1101101, // 2
  0b1111001, // 3
  0b0110011, // 4
  0b1011011, // 5
  0b0011111, // 6 (no top bar 'a')
  0b1110000, // 7
  0b1111111, // 8
  0b1110011, // 9 (no bottom bar 'd')
  0b0001101, // 10
  0b0011001, // 11
  0b0100011, // 12
  0b1001011, // 13
  0b0001111, // 14
  0b0000000, // 15 (blank)
]

function fillSegs(level: LogicLevel, rbo: LogicLevel): Record<number, LogicLevel> {
  const outputs: Record<number, LogicLevel> = { 4: rbo }
  for (const p of SEG_PINS) outputs[p] = level
  return outputs
}

export const IC_74LS47: ICDef = {
  id: '74LS47',
  name: 'BCD-to-7-Segment Decoder (Active-LOW)',
  category: 'mux',
  pinsPerSide: 8,
  propagationDelayNs: 25,
  pins: [
    { pin: 1, label: 'B', role: 'INPUT' },
    { pin: 2, label: 'C', role: 'INPUT' },
    { pin: 3, label: 'LT̅', role: 'INPUT' },
    { pin: 4, label: 'BI̅/RBO̅', role: 'BIDIRECTIONAL' },
    { pin: 5, label: 'RBI̅', role: 'INPUT' },
    { pin: 6, label: 'D', role: 'INPUT' },
    { pin: 7, label: 'A', role: 'INPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'e', role: 'OUTPUT' },
    { pin: 10, label: 'd', role: 'OUTPUT' },
    { pin: 11, label: 'c', role: 'OUTPUT' },
    { pin: 12, label: 'b', role: 'OUTPUT' },
    { pin: 13, label: 'a', role: 'OUTPUT' },
    { pin: 14, label: 'g', role: 'OUTPUT' },
    { pin: 15, label: 'f', role: 'OUTPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const b = toBoolean(inputs[1])
    const c = toBoolean(inputs[2])
    const ltBar = toBoolean(inputs[3])
    const biBar = toBoolean(inputs[4])
    const rbiBar = toBoolean(inputs[5])
    const d = toBoolean(inputs[6])
    const a = toBoolean(inputs[7])

    if (biBar === false) {
      return { outputs: fillSegs('1', 'Z') }
    }
    if (biBar === null || ltBar === null) {
      return { outputs: fillSegs('X', 'Z') }
    }
    if (ltBar === false) {
      return { outputs: fillSegs('0', 'Z') }
    }
    if (a === null || b === null || c === null || d === null) {
      return { outputs: fillSegs('X', 'Z') }
    }

    const val = (d ? 8 : 0) | (c ? 4 : 0) | (b ? 2 : 0) | (a ? 1 : 0)
    if (val === 0) {
      if (rbiBar === false) {
        return { outputs: fillSegs('1', '0') }
      }
      if (rbiBar === null) {
        return { outputs: fillSegs('X', 'Z') }
      }
    }

    const mask = SEGMENT_ON[val]
    const outputs: Record<number, LogicLevel> = { 4: 'Z' }
    for (let i = 0; i < 7; i++) {
      const isOn = (mask & (1 << (6 - i))) !== 0
      outputs[SEG_PINS[i]] = fromBoolean(!isOn) // active-LOW
    }
    return { outputs }
  },
}
