import { describe, expect, it } from 'vitest'
import { IC_74LS164, type State74LS164 } from '../src/ics/74LS164'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const Q_PINS = [3, 4, 5, 6, 10, 11, 12, 13]

function shift(state: State74LS164, a: LogicLevel, b: LogicLevel, clrBar: LogicLevel = '1') {
  const lo = IC_74LS164.evaluate({ 1: a, 2: b, 8: '0', 9: clrBar }, state, { timeNs: 0 })
  return IC_74LS164.evaluate({ 1: a, 2: b, 8: '1', 9: clrBar }, lo.nextState!, { timeNs: 10 })
}

function readByte(outputs: Readonly<Record<number, LogicLevel>>): number {
  let v = 0
  Q_PINS.forEach((p, i) => {
    if (outputs[p] === '1') v |= 1 << i
  })
  return v
}

describe('74LS164 8-Bit SIPO Shift Register', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS164)
  })

  it('shifts serial A & B through QA..QH on positive edge and clears asynchronously', () => {
    let state = IC_74LS164.createState!()
    const pattern = [1, 0, 1, 1, 0, 0, 1, 0] // shifted LSB first -> QA ends up 0, QH ends up 1
    let lastOut: Readonly<Record<number, LogicLevel>> = {}
    for (const bit of pattern) {
      const res = shift(state, bit ? 'W1' : 'W0', '1')
      state = res.nextState!
      lastOut = res.outputs
    }
    expect(readByte(lastOut)).toBe(0b10110010)

    const clr = IC_74LS164.evaluate({ 1: 'Z', 2: 'X', 8: '1', 9: '0' }, state, { timeNs: 20 })
    expect(readByte(clr.outputs)).toBe(0x00)
  })

  it('handles controlling LOW on A/B with Z/X and propagates X otherwise', () => {
    let state = IC_74LS164.createState!()
    const zero = shift(state, '0', 'Z')
    expect(zero.outputs[3]).toBe('0')

    const unk = shift(zero.nextState!, '1', 'Z')
    expect(unk.outputs[3]).toBe('X')
    expect(unk.outputs[4]).toBe('0')
  })
})
