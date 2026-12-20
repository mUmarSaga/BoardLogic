import { describe, expect, it } from 'vitest'
import { IC_74LS166, type State74LS166 } from '../src/ics/74LS166'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const PARALLEL_PINS = [2, 3, 4, 5, 10, 11, 12, 14] // A..H

function makeByte(byte: number, shLdBar: LogicLevel, clk: LogicLevel, ser: LogicLevel = '0', clkInh: LogicLevel = '0'): Record<number, LogicLevel> {
  const inputs: Record<number, LogicLevel> = { 1: ser, 6: clkInh, 7: clk, 9: '1', 15: shLdBar }
  PARALLEL_PINS.forEach((p, i) => {
    inputs[p] = byte & (1 << i) ? '1' : '0'
  })
  return inputs
}

function pulse(state: State74LS166, byte: number, shLdBar: LogicLevel, ser: LogicLevel = '0', clkInh: LogicLevel = '0') {
  const lo = IC_74LS166.evaluate(makeByte(byte, shLdBar, '0', ser, clkInh), state, { timeNs: 0 })
  return IC_74LS166.evaluate(makeByte(byte, shLdBar, '1', ser, clkInh), lo.nextState!, { timeNs: 10 })
}

describe('74LS166 8-Bit Parallel-Load Shift Register', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS166)
  })

  it('loads synchronously on rising edge and shifts out MSB first (H..A)', () => {
    const val = 0b11001010
    const loaded = pulse(IC_74LS166.createState!(), val, '0')
    let state = loaded.nextState!
    const bits: string[] = [loaded.outputs[13]]
    for (let i = 0; i < 7; i++) {
      const res = pulse(state, 0, '1', 'W0')
      state = res.nextState!
      bits.push(res.outputs[13])
    }
    expect(bits.join('')).toBe('11001010')
  })

  it('clears asynchronously, inhibits with CLK_INH=1, and propagates X', () => {
    const loaded = pulse(IC_74LS166.createState!(), 0x80, '0', '0', '0')
    const hiInh = IC_74LS166.evaluate(makeByte(0x80, '1', '1', '0', '1'), loaded.nextState!, { timeNs: 15 })
    const inhibited = pulse(hiInh.nextState!, 0x00, '1', '0', '1')
    expect(inhibited.outputs[13]).toBe('1')

    const clr = IC_74LS166.evaluate({ ...makeByte(0xff, '1', '1'), 9: '0' }, inhibited.nextState!, { timeNs: 20 })
    expect(clr.outputs[13]).toBe('0')

    const bad = IC_74LS166.evaluate({ ...makeByte(0, '1', '0'), 9: 'Z' }, clr.nextState!, { timeNs: 30 })
    expect(bad.outputs[13]).toBe('X')
  })
})
