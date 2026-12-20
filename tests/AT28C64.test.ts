import { describe, expect, it } from 'vitest'
import { IC_AT28C64 } from '../src/ics/AT28C64'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const ADDR_PINS = [10, 9, 8, 7, 6, 5, 4, 3, 25, 24, 21, 23, 2] // A0..A12
const IO_PINS = [11, 12, 13, 15, 16, 17, 18, 19] // I/O0..I/O7

function makeInputs(
  addr: number,
  data: number,
  ceBar: LogicLevel,
  oeBar: LogicLevel,
  weBar: LogicLevel,
): Record<number, LogicLevel> {
  const inputs: Record<number, LogicLevel> = { 20: ceBar, 22: oeBar, 27: weBar }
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

describe('AT28C64 8Kx8 Parallel EEPROM', () => {
  it('passes the standard ICDef contract check and uses wide DIP-28', () => {
    verifyICDefinition(IC_AT28C64)
    expect(IC_AT28C64.rowSpan).toBe(6)
    expect(IC_AT28C64.pinsPerSide).toBe(14)
  })

  it('initializes all 8192 bytes to 0xFF and supports full 13-bit addressing write/read', () => {
    let state = IC_AT28C64.createState!()
    expect(state.memory).toHaveLength(8192)

    const blank = IC_AT28C64.evaluate(makeInputs(0x1a5c, 0, '0', '0', '1'), state, { timeNs: 0 })
    expect(readByte(blank.outputs)).toBe(0xff)

    const samples: [number, number][] = [
      [0x0000, 0x00],
      [0x0001, 0x55],
      [0x1000, 0xaa],
      [0x1a5c, 0x73],
      [0x1fff, 0x42],
    ]

    const initialRef = state
    for (const [addr, val] of samples) {
      const writeRes = IC_AT28C64.evaluate(makeInputs(addr, val, '0', '1', '0'), state, { timeNs: 10 })
      for (const pin of IO_PINS) expect(writeRes.outputs[pin]).toBe('Z')
      state = writeRes.nextState!
    }

    expect(initialRef.memory[0x0000]).toBe(0xff)

    for (const [addr, val] of samples) {
      const readRes = IC_AT28C64.evaluate(makeInputs(addr, 0, 'W0', 'W0', 'W1'), state, { timeNs: 20 })
      expect(readByte(readRes.outputs)).toBe(val)
    }
  })

  it('tri-states I/O pins and blocks writes in Standby, Output Disable, and Write Inhibit modes', () => {
    let state = IC_AT28C64.createState!()
    state = IC_AT28C64.evaluate(makeInputs(0x0120, 0x7e, '0', '1', '0'), state, { timeNs: 0 }).nextState!

    const modes: [LogicLevel, LogicLevel, LogicLevel][] = [
      ['1', '0', '0'],
      ['1', '1', '1'],
      ['0', '1', '1'],
      ['0', '0', '0'],
    ]

    for (const [ce, oe, we] of modes) {
      const res = IC_AT28C64.evaluate(makeInputs(0x0120, 0x00, ce, oe, we), state, { timeNs: 10 })
      for (const pin of IO_PINS) expect(res.outputs[pin]).toBe('Z')
      state = res.nextState!
    }

    const verify = IC_AT28C64.evaluate(makeInputs(0x0120, 0, '0', '0', '1'), state, { timeNs: 20 })
    expect(readByte(verify.outputs)).toBe(0x7e)
  })

  it('handles floating/contended control, address, and data inputs safely', () => {
    let state = IC_AT28C64.createState!()
    state = IC_AT28C64.evaluate(makeInputs(0x0200, 0x12, '0', '1', '0'), state, { timeNs: 0 }).nextState!

    const badWrite = IC_AT28C64.evaluate(
      { ...makeInputs(0x0200, 0x34, '0', '1', '0'), 11: 'Z' },
      state,
      { timeNs: 10 },
    )
    expect(readByte(IC_AT28C64.evaluate(makeInputs(0x0200, 0, '0', '0', '1'), badWrite.nextState!, { timeNs: 20 }).outputs)).toBe(0x12)

    for (const [ce, oe, we] of [
      ['Z', '0', '1'],
      ['0', 'X', '1'],
      ['0', '0', 'Z'],
    ] as [LogicLevel, LogicLevel, LogicLevel][]) {
      const res = IC_AT28C64.evaluate(makeInputs(0x0200, 0, ce, oe, we), state, { timeNs: 30 })
      for (const pin of IO_PINS) expect(res.outputs[pin]).toBe('X')
    }

    const badAddr = IC_AT28C64.evaluate({ ...makeInputs(0x0200, 0, '0', '0', '1'), 2: 'X' }, state, { timeNs: 40 })
    for (const pin of IO_PINS) expect(badAddr.outputs[pin]).toBe('X')
  })

  it('deep-copies Uint8Array memory in cloneState', () => {
    const initial = IC_AT28C64.createState!()
    const cloned = IC_AT28C64.cloneState!(initial)
    expect(cloned).toEqual(initial)
    expect(cloned.memory).not.toBe(initial.memory)
  })
})
