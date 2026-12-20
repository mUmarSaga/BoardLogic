import { describe, expect, it } from 'vitest'
import { IC_74LS165, type State74LS165 } from '../src/ics/74LS165'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const PARALLEL_PINS = [11, 12, 13, 14, 3, 4, 5, 6] // A..H

function loadInputs(byte: number): Record<number, LogicLevel> {
  const inputs: Record<number, LogicLevel> = { 1: '0', 2: '0', 10: '0', 15: '0' }
  // bit 0 -> A (pin 11), bit 7 -> H (pin 6, shifted out first)
  PARALLEL_PINS.forEach((p, i) => {
    inputs[p] = byte & (1 << i) ? '1' : '0'
  })
  return inputs
}

function shiftPulse(state: State74LS165, ser: LogicLevel = '0', clkInh: LogicLevel = '0') {
  const lo = IC_74LS165.evaluate({ 1: '1', 2: '0', 10: ser, 15: clkInh }, state, { timeNs: 0 })
  return IC_74LS165.evaluate({ 1: '1', 2: '1', 10: ser, 15: clkInh }, lo.nextState!, { timeNs: 10 })
}

describe('74LS165 8-Bit PISO Shift Register', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS165)
  })

  it('loads parallel data asynchronously and shifts out MSB first (H..A)', () => {
    const val = 0b10110010
    const loaded = IC_74LS165.evaluate(loadInputs(val), IC_74LS165.createState!(), { timeNs: 0 })
    let state = loaded.nextState!
    expect(loaded.outputs[9]).toBe('1') // bit 7 (H)
    expect(loaded.outputs[7]).toBe('0') // QH̅

    const bits: string[] = [loaded.outputs[9]]
    for (let i = 0; i < 7; i++) {
      const res = shiftPulse(state, 'W0')
      state = res.nextState!
      bits.push(res.outputs[9])
    }
    expect(bits.join('')).toBe('10110010')
  })

  it('inhibits shifting when CLK_INH=1 and propagates X on floating SH/LD̅', () => {
    const loaded = IC_74LS165.evaluate({ ...loadInputs(0x80), 15: '1' }, IC_74LS165.createState!(), { timeNs: 0 })
    const inhibited = shiftPulse(loaded.nextState!, '0', '1')
    expect(inhibited.outputs[9]).toBe('1') // still bit 7

    const bad = IC_74LS165.evaluate({ 1: 'Z', 2: '0', 10: '0', 15: '0' }, inhibited.nextState!, { timeNs: 20 })
    expect(bad.outputs[9]).toBe('X')
    expect(bad.outputs[7]).toBe('X')
  })
})
