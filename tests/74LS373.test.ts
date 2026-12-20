import { describe, expect, it } from 'vitest'
import { IC_74LS373 } from '../src/ics/74LS373'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const D_PINS = [3, 4, 7, 8, 13, 14, 17, 18]
const Q_PINS = [2, 5, 6, 9, 12, 15, 16, 19]

function makeInputs(byte: number, le: LogicLevel, oeBar: LogicLevel): Record<number, LogicLevel> {
  const inputs: Record<number, LogicLevel> = { 1: oeBar, 11: le }
  D_PINS.forEach((p, i) => {
    inputs[p] = byte & (1 << i) ? '1' : '0'
  })
  return inputs
}

function readByte(outputs: Readonly<Record<number, LogicLevel>>): number {
  let v = 0
  Q_PINS.forEach((p, i) => {
    if (outputs[p] === '1') v |= 1 << i
  })
  return v
}

describe('74LS373 Octal Transparent D-Type Latch', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS373)
  })

  it('tracks D when LE=1, holds when LE=0, and tri-states when OE̅=1', () => {
    let state = IC_74LS373.createState!()
    const transparent = IC_74LS373.evaluate(makeInputs(0xa5, 'W1', 'W0'), state, { timeNs: 0 })
    expect(readByte(transparent.outputs)).toBe(0xa5)
    state = transparent.nextState!

    const held = IC_74LS373.evaluate(makeInputs(0x3c, '0', '0'), state, { timeNs: 10 })
    expect(readByte(held.outputs)).toBe(0xa5)

    const hiZ = IC_74LS373.evaluate(makeInputs(0x00, '0', '1'), held.nextState!, { timeNs: 20 })
    for (const q of Q_PINS) expect(hiZ.outputs[q]).toBe('Z')

    // Transparent update still occurs while OE̅=1
    const hiddenWrite = IC_74LS373.evaluate(makeInputs(0x5a, '1', '1'), hiZ.nextState!, { timeNs: 30 })
    for (const q of Q_PINS) expect(hiddenWrite.outputs[q]).toBe('Z')
    const reenabled = IC_74LS373.evaluate(makeInputs(0x00, '0', '0'), hiddenWrite.nextState!, { timeNs: 40 })
    expect(readByte(reenabled.outputs)).toBe(0x5a)
  })

  it('propagates X on floating OE̅, LE, or latched D', () => {
    const state = IC_74LS373.createState!()
    const badOe = IC_74LS373.evaluate(makeInputs(0xaa, '0', 'Z'), state, { timeNs: 0 })
    for (const q of Q_PINS) expect(badOe.outputs[q]).toBe('X')

    const badLe = IC_74LS373.evaluate(makeInputs(0xaa, 'X', '0'), state, { timeNs: 10 })
    for (const q of Q_PINS) expect(badLe.outputs[q]).toBe('X')
  })
})
