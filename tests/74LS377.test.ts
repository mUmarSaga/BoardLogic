import { describe, expect, it } from 'vitest'
import { IC_74LS377, type State74LS377 } from '../src/ics/74LS377'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const D_PINS = [3, 4, 7, 8, 13, 14, 17, 18]
const Q_PINS = [2, 5, 6, 9, 12, 15, 16, 19]

function makeInputs(byte: number, clk: LogicLevel, eBar: LogicLevel): Record<number, LogicLevel> {
  const inputs: Record<number, LogicLevel> = { 1: eBar, 11: clk }
  D_PINS.forEach((p, i) => {
    inputs[p] = byte & (1 << i) ? '1' : '0'
  })
  return inputs
}

function pulse(state: State74LS377, byte: number, eBar: LogicLevel) {
  const lo = IC_74LS377.evaluate(makeInputs(byte, '0', eBar), state, { timeNs: 0 })
  return IC_74LS377.evaluate(makeInputs(byte, '1', eBar), lo.nextState!, { timeNs: 10 })
}

function readByte(outputs: Readonly<Record<number, LogicLevel>>): number {
  let v = 0
  Q_PINS.forEach((p, i) => {
    if (outputs[p] === '1') v |= 1 << i
  })
  return v
}

describe('74LS377 Octal D-Type Flip-Flop with Clock Enable', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS377)
  })

  it('captures byte on positive edge only when E̅=0 and keeps outputs driven when E̅=1', () => {
    let state = IC_74LS377.createState!()
    const cap = pulse(state, 0x6d, 'W0')
    expect(readByte(cap.outputs)).toBe(0x6d)

    const hold = pulse(cap.nextState!, 0xaa, '1')
    expect(readByte(hold.outputs)).toBe(0x6d)
  })

  it('propagates X on floating E̅ or D at positive clock edge', () => {
    const state = IC_74LS377.createState!()
    const badE = pulse(state, 0x55, 'Z')
    for (const q of Q_PINS) expect(badE.outputs[q]).toBe('X')

    const lo = IC_74LS377.evaluate({ ...makeInputs(0x00, '0', '0'), 18: 'X' }, state, { timeNs: 0 })
    const hi = IC_74LS377.evaluate({ ...makeInputs(0x00, '1', '0'), 18: 'X' }, lo.nextState!, { timeNs: 10 })
    expect(hi.outputs[19]).toBe('X')
    expect(hi.outputs[2]).toBe('0')
  })
})
