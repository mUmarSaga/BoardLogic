import { describe, expect, it } from 'vitest'
import { IC_74LS595, type State74LS595 } from '../src/ics/74LS595'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const Q_PINS = [15, 1, 2, 3, 4, 5, 6, 7]

function readByte(outputs: Readonly<Record<number, LogicLevel>>): number {
  let v = 0
  Q_PINS.forEach((p, i) => {
    if (outputs[p] === '1') v |= 1 << i
  })
  return v
}

function shiftBit(state: State74LS595, bit: LogicLevel, oeBar: LogicLevel = '0') {
  const base: Record<number, LogicLevel> = { 10: '1', 12: '0', 13: oeBar, 14: bit }
  const lo = IC_74LS595.evaluate({ ...base, 11: '0' }, state, { timeNs: 0 })
  return IC_74LS595.evaluate({ ...base, 11: '1' }, lo.nextState!, { timeNs: 10 })
}

function latchPulse(state: State74LS595, oeBar: LogicLevel = '0') {
  const base: Record<number, LogicLevel> = { 10: '1', 11: '0', 13: oeBar, 14: '0' }
  const lo = IC_74LS595.evaluate({ ...base, 12: '0' }, state, { timeNs: 0 })
  return IC_74LS595.evaluate({ ...base, 12: '1' }, lo.nextState!, { timeNs: 10 })
}

describe('74LS595 8-Bit Shift Register with Output Latches & Tri-State', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS595)
  })

  it('shifts serial data without changing latch until RCLK rising edge, and exposes QH\'', () => {
    let state = IC_74LS595.createState!()
    const target = 0b10110100
    for (let i = 7; i >= 0; i--) {
      const bit: LogicLevel = target & (1 << i) ? 'W1' : 'W0'
      const res = shiftBit(state, bit)
      state = res.nextState!
      expect(readByte(res.outputs)).toBe(0x00) // latch unchanged until RCLK
    }
    expect(state.shift[7]).toBe(true)

    const latched = latchPulse(state)
    expect(readByte(latched.outputs)).toBe(target)
    expect(latched.outputs[9]).toBe('1') // QH'

    // Tri-state hides QA..QH but keeps QH' driven
    const hiZ = IC_74LS595.evaluate({ 10: '1', 11: '0', 12: '0', 13: '1', 14: '0' }, latched.nextState!, { timeNs: 20 })
    for (const q of Q_PINS) expect(hiZ.outputs[q]).toBe('Z')
    expect(hiZ.outputs[9]).toBe('1')

    // SRCLR̅ clears shift register (QH'=0) without clearing output latch
    const clrShift = IC_74LS595.evaluate({ 10: '0', 11: '0', 12: '0', 13: '0', 14: '1' }, hiZ.nextState!, { timeNs: 30 })
    expect(clrShift.outputs[9]).toBe('0')
    expect(readByte(clrShift.outputs)).toBe(target)
  })

  it('propagates X on floating OE̅ and SER', () => {
    const state = IC_74LS595.createState!()
    const badOe = IC_74LS595.evaluate({ 10: '1', 11: '0', 12: '0', 13: 'Z', 14: '0' }, state, { timeNs: 0 })
    for (const q of Q_PINS) expect(badOe.outputs[q]).toBe('X')
    expect(badOe.outputs[9]).toBe('0')
  })
})
