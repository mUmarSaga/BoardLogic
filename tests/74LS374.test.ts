import { describe, expect, it } from 'vitest'
import { IC_74LS374, type State74LS374 } from '../src/ics/74LS374'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const D_PINS = [3, 4, 7, 8, 13, 14, 17, 18]
const Q_PINS = [2, 5, 6, 9, 12, 15, 16, 19]

function makeInputs(byte: number, clk: LogicLevel, oeBar: LogicLevel): Record<number, LogicLevel> {
  const inputs: Record<number, LogicLevel> = { 1: oeBar, 11: clk }
  D_PINS.forEach((p, i) => {
    inputs[p] = byte & (1 << i) ? '1' : '0'
  })
  return inputs
}

function pulse(state: State74LS374, byte: number, oeBar: LogicLevel) {
  const lo = IC_74LS374.evaluate(makeInputs(byte, '0', oeBar), state, { timeNs: 0 })
  return IC_74LS374.evaluate(makeInputs(byte, '1', oeBar), lo.nextState!, { timeNs: 10 })
}

function readByte(outputs: Readonly<Record<number, LogicLevel>>): number {
  let v = 0
  Q_PINS.forEach((p, i) => {
    if (outputs[p] === '1') v |= 1 << i
  })
  return v
}

describe('74LS374 Octal D-Type Edge-Triggered Flip-Flop', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS374)
  })

  it('captures byte on positive edge, ignores level changes, and tri-states when OE̅=1', () => {
    let state = IC_74LS374.createState!()
    const cap = pulse(state, 0x96, 'W0')
    expect(readByte(cap.outputs)).toBe(0x96)

    const hold = IC_74LS374.evaluate(makeInputs(0xff, '1', '0'), cap.nextState!, { timeNs: 20 })
    expect(readByte(hold.outputs)).toBe(0x96)

    const hiZ = pulse(hold.nextState!, 0x33, '1')
    for (const q of Q_PINS) expect(hiZ.outputs[q]).toBe('Z')

    const re = IC_74LS374.evaluate(makeInputs(0x00, '1', '0'), hiZ.nextState!, { timeNs: 40 })
    expect(readByte(re.outputs)).toBe(0x33)
  })

  it('propagates X on floating OE̅ or D captured at edge', () => {
    const state = IC_74LS374.createState!()
    const lo = IC_74LS374.evaluate({ ...makeInputs(0x00, '0', '0'), 3: 'Z' }, state, { timeNs: 0 })
    const hi = IC_74LS374.evaluate({ ...makeInputs(0x00, '1', '0'), 3: 'Z' }, lo.nextState!, { timeNs: 10 })
    expect(hi.outputs[2]).toBe('X')
    expect(hi.outputs[5]).toBe('0')

    const badOe = IC_74LS374.evaluate(makeInputs(0x00, '1', 'X'), hi.nextState!, { timeNs: 20 })
    for (const q of Q_PINS) expect(badOe.outputs[q]).toBe('X')
  })
})
