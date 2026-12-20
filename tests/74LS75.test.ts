import { describe, expect, it } from 'vitest'
import { IC_74LS75 } from '../src/ics/74LS75'
import { verifyICDefinition } from './icContract.helper'

describe('74LS75 4-Bit Bistable D Latch', () => {
  it('passes the standard ICDef contract check and uses non-standard VCC=5, GND=12', () => {
    verifyICDefinition(IC_74LS75)
    expect(IC_74LS75.pins.find((p) => p.pin === 5)?.role).toBe('VCC')
    expect(IC_74LS75.pins.find((p) => p.pin === 12)?.role).toBe('GND')
  })

  it('tracks D transparently when enable is HIGH and holds independently when LOW', () => {
    let state = IC_74LS75.createState!()
    const res1 = IC_74LS75.evaluate(
      { 13: '1', 4: '0', 2: 'W1', 3: 'W0', 6: '1', 7: '1' },
      state,
      { timeNs: 0 },
    )
    expect(res1.outputs[16]).toBe('1')
    expect(res1.outputs[1]).toBe('0')
    expect(res1.outputs[15]).toBe('0')
    expect(res1.outputs[14]).toBe('1')
    expect(res1.outputs[10]).toBe('0')
    expect(res1.outputs[9]).toBe('0')

    // Latch pair 1&2, enable pair 3&4
    const res2 = IC_74LS75.evaluate(
      { 13: '0', 4: '1', 2: '0', 3: '1', 6: '1', 7: '0' },
      res1.nextState!,
      { timeNs: 10 },
    )
    expect(res2.outputs[16]).toBe('1')
    expect(res2.outputs[15]).toBe('0')
    expect(res2.outputs[10]).toBe('1')
    expect(res2.outputs[11]).toBe('0')
    expect(res2.outputs[9]).toBe('0')
    expect(res2.outputs[8]).toBe('1')
  })

  it('propagates X on floating enable or transparent D input', () => {
    const state = IC_74LS75.createState!()
    const res = IC_74LS75.evaluate(
      { 13: 'Z', 4: '1', 2: '0', 3: '0', 6: 'X', 7: '1' },
      state,
      { timeNs: 0 },
    )
    expect(res.outputs[16]).toBe('X')
    expect(res.outputs[1]).toBe('X')
    expect(res.outputs[10]).toBe('X')
    expect(res.outputs[9]).toBe('1')
  })
})
