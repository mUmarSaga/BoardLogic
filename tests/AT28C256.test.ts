import { describe, expect, it } from 'vitest'
import { IC_AT28C256 } from '../src/ics/AT28C256'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const ADDR_PINS = [10, 9, 8, 7, 6, 5, 4, 3, 25, 24, 21, 23, 2, 26, 1] // A0..A14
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

describe('AT28C256 32Kx8 Parallel EEPROM', () => {
  it('passes the standard ICDef contract check and uses wide DIP-28', () => {
    verifyICDefinition(IC_AT28C256)
    expect(IC_AT28C256.rowSpan).toBe(6)
    expect(IC_AT28C256.pinsPerSide).toBe(14)
  })

  it('initializes all 32768 bytes to 0xFF and supports full 15-bit addressing write/read', () => {
    let state = IC_AT28C256.createState!()
    expect(state.memory).toHaveLength(32768)

    const blank = IC_AT28C256.evaluate(makeInputs(0x5a5c, 0, '0', '0', '1'), state, { timeNs: 0 })
    expect(readByte(blank.outputs)).toBe(0xff)

    const samples: [number, number][] = [
      [0x0000, 0x00],
      [0x0001, 0x55],
      [0x4000, 0xaa],
      [0x7fff, 0xc3],
    ]

    const initialRef = state
    for (const [addr, val] of samples) {
      const writeRes = IC_AT28C256.evaluate(makeInputs(addr, val, '0', '1', '0'), state, { timeNs: 10 })
      for (const pin of IO_PINS) expect(writeRes.outputs[pin]).toBe('Z')
      state = writeRes.nextState!
    }

    expect(initialRef.memory[0x0000]).toBe(0xff)

    for (const [addr, val] of samples) {
      const readRes = IC_AT28C256.evaluate(makeInputs(addr, 0, 'W0', 'W0', 'W1'), state, { timeNs: 20 })
      expect(readByte(readRes.outputs)).toBe(val)
    }
  })

  it('tri-states I/O pins and blocks writes in Standby, Output Disable, and Write Inhibit modes', () => {
    let state = IC_AT28C256.createState!()
    state = IC_AT28C256.evaluate(makeInputs(0x4120, 0x7e, '0', '1', '0'), state, { timeNs: 0 }).nextState!

    for (const [ce, oe, we] of [
      ['1', '0', '0'],
      ['0', '1', '1'],
      ['0', '0', '0'],
    ] as [LogicLevel, LogicLevel, LogicLevel][]) {
      const res = IC_AT28C256.evaluate(makeInputs(0x4120, 0x00, ce, oe, we), state, { timeNs: 10 })
      for (const pin of IO_PINS) expect(res.outputs[pin]).toBe('Z')
      state = res.nextState!
    }

    expect(readByte(IC_AT28C256.evaluate(makeInputs(0x4120, 0, '0', '0', '1'), state, { timeNs: 20 }).outputs)).toBe(0x7e)
  })

  it('handles floating/contended inputs safely and deep-copies memory in cloneState', () => {
    let state = IC_AT28C256.createState!()
    state = IC_AT28C256.evaluate(makeInputs(0x6200, 0x12, '0', '1', '0'), state, { timeNs: 0 }).nextState!

    const badWrite = IC_AT28C256.evaluate(
      { ...makeInputs(0x6200, 0x34, '0', '1', '0'), 11: 'Z' },
      state,
      { timeNs: 10 },
    )
    expect(readByte(IC_AT28C256.evaluate(makeInputs(0x6200, 0, '0', '0', '1'), badWrite.nextState!, { timeNs: 20 }).outputs)).toBe(0x12)

    const badCtrl = IC_AT28C256.evaluate(makeInputs(0x6200, 0, 'Z', '0', '1'), state, { timeNs: 30 })
    for (const pin of IO_PINS) expect(badCtrl.outputs[pin]).toBe('X')

    const badAddr = IC_AT28C256.evaluate({ ...makeInputs(0x6200, 0, '0', '0', '1'), 1: 'X' }, state, { timeNs: 40 })
    for (const pin of IO_PINS) expect(badAddr.outputs[pin]).toBe('X')

    const cloned = IC_AT28C256.cloneState!(state)
    expect(cloned).toEqual(state)
    expect(cloned.memory).not.toBe(state.memory)
  })
})
