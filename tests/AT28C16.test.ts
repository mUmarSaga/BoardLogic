import { describe, expect, it } from 'vitest'
import { IC_AT28C16 } from '../src/ics/AT28C16'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const ADDR_PINS = [8, 7, 6, 5, 4, 3, 2, 1, 23, 22, 19] // A0..A10
const IO_PINS = [9, 10, 11, 13, 14, 15, 16, 17] // I/O0..I/O7

function makeInputs(
  addr: number,
  data: number,
  ceBar: LogicLevel,
  oeBar: LogicLevel,
  weBar: LogicLevel,
): Record<number, LogicLevel> {
  const inputs: Record<number, LogicLevel> = { 18: ceBar, 20: oeBar, 21: weBar }
  ADDR_PINS.forEach((p, i) => {
    inputs[p] = addr & (1 << i) ? '1' : '0'
  })
  IO_PINS.forEach((p, i) => {
    inputs[p] = data & (1 << i) ? '1' : '0'
  })
  return inputs
}

function readByte(outputs: Readonly<Record<number, LogicLevel>>): number {
  let val = 0
  IO_PINS.forEach((p, i) => {
    if (outputs[p] === '1') val |= 1 << i
  })
  return val
}

describe('AT28C16 2Kx8 Programmable EEPROM', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_AT28C16)
  })

  it('initializes all 2048 bytes to 0xFF and supports full 11-bit addressing write/read', () => {
    let state = IC_AT28C16.createState!()
    expect(state.memory).toHaveLength(2048)

    // Blank read yields 0xFF.
    const blank = IC_AT28C16.evaluate(makeInputs(0x3a5, 0, '0', '0', '1'), state, { timeNs: 0 })
    expect(readByte(blank.outputs)).toBe(0xff)

    const samples: [number, number][] = [
      [0x000, 0x00],
      [0x001, 0x55],
      [0x3a5, 0xa3],
      [0x7ff, 0x42],
    ]

    const initialRef = state
    for (const [addr, val] of samples) {
      const writeRes = IC_AT28C16.evaluate(makeInputs(addr, val, '0', '1', '0'), state, { timeNs: 10 })
      for (const pin of IO_PINS) expect(writeRes.outputs[pin]).toBe('Z')
      state = writeRes.nextState!
    }

    // Purity check: initial blank state was never mutated.
    expect(initialRef.memory[0x000]).toBe(0xff)

    for (const [addr, val] of samples) {
      const readRes = IC_AT28C16.evaluate(makeInputs(addr, 0, 'W0', 'W0', 'W1'), state, { timeNs: 20 })
      expect(readByte(readRes.outputs)).toBe(val)
    }
  })

  it('tri-states I/O pins and blocks writes in Standby, Output Disable, and Write Inhibit modes', () => {
    let state = IC_AT28C16.createState!()
    state = IC_AT28C16.evaluate(makeInputs(0x10, 0x7e, '0', '1', '0'), state, { timeNs: 0 }).nextState!

    const modes: [LogicLevel, LogicLevel, LogicLevel][] = [
      ['1', '0', '0'], // Standby (CE̅=1)
      ['1', '1', '1'], // Standby
      ['0', '1', '1'], // Output Disable
      ['0', '0', '0'], // Write Inhibit (OE̅=0 & WE̅=0)
    ]

    for (const [ce, oe, we] of modes) {
      const res = IC_AT28C16.evaluate(makeInputs(0x10, 0x00, ce, oe, we), state, { timeNs: 10 })
      for (const pin of IO_PINS) expect(res.outputs[pin]).toBe('Z')
      state = res.nextState!
    }

    const verify = IC_AT28C16.evaluate(makeInputs(0x10, 0, '0', '0', '1'), state, { timeNs: 20 })
    expect(readByte(verify.outputs)).toBe(0x7e)
  })

  it('handles floating/contended control, address, and data inputs safely', () => {
    let state = IC_AT28C16.createState!()
    state = IC_AT28C16.evaluate(makeInputs(0x20, 0x12, '0', '1', '0'), state, { timeNs: 0 }).nextState!

    // Floating data bit during write does not corrupt stored byte.
    const badWrite = IC_AT28C16.evaluate(
      { ...makeInputs(0x20, 0x34, '0', '1', '0'), 9: 'Z' },
      state,
      { timeNs: 10 },
    )
    expect(readByte(IC_AT28C16.evaluate(makeInputs(0x20, 0, '0', '0', '1'), badWrite.nextState!, { timeNs: 20 }).outputs)).toBe(0x12)

    // Unknown control signals output X.
    for (const [ce, oe, we] of [
      ['Z', '0', '1'],
      ['0', 'X', '1'],
      ['0', '0', 'Z'],
    ] as [LogicLevel, LogicLevel, LogicLevel][]) {
      const res = IC_AT28C16.evaluate(makeInputs(0x20, 0, ce, oe, we), state, { timeNs: 30 })
      for (const pin of IO_PINS) expect(res.outputs[pin]).toBe('X')
    }

    // Floating address during read outputs X.
    const badAddr = IC_AT28C16.evaluate({ ...makeInputs(0x20, 0, '0', '0', '1'), 19: 'X' }, state, { timeNs: 40 })
    for (const pin of IO_PINS) expect(badAddr.outputs[pin]).toBe('X')
  })

  it('deep-copies Uint8Array memory in cloneState', () => {
    const initial = IC_AT28C16.createState!()
    const cloned = IC_AT28C16.cloneState!(initial)
    expect(cloned).toEqual(initial)
    expect(cloned.memory).not.toBe(initial.memory)
  })
})
