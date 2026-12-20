import { describe, expect, it } from 'vitest'
import { IC_HM6264 } from '../src/ics/HM6264'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const ADDR_PINS = [10, 9, 8, 7, 6, 5, 4, 3, 25, 24, 21, 23, 2] // A0..A12
const IO_PINS = [11, 12, 13, 15, 16, 17, 18, 19] // I/O0..I/O7

function makeInputs(
  addr: number,
  data: number,
  cs1Bar: LogicLevel,
  cs2: LogicLevel,
  oeBar: LogicLevel,
  weBar: LogicLevel,
): Record<number, LogicLevel> {
  const inputs: Record<number, LogicLevel> = { 20: cs1Bar, 26: cs2, 22: oeBar, 27: weBar }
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

describe('HM6264 (6264) 8Kx8 Static RAM', () => {
  it('passes the standard ICDef contract check and uses wide DIP-28', () => {
    verifyICDefinition(IC_HM6264)
    expect(IC_HM6264.rowSpan).toBe(6)
    expect(IC_HM6264.pinsPerSide).toBe(14)
  })

  it('initializes all 8192 bytes to 0x00 and supports full 13-bit read/write with dual chip select', () => {
    let state = IC_HM6264.createState!()
    expect(state.memory).toHaveLength(8192)
    expect(readByte(IC_HM6264.evaluate(makeInputs(0x1234, 0, '0', '1', '0', '1'), state, { timeNs: 0 }).outputs)).toBe(0x00)

    const initialRef = state
    const writeRes = IC_HM6264.evaluate(makeInputs(0x1fff, 0xa5, 'W0', 'W1', '0', 'W0'), state, { timeNs: 10 })
    for (const pin of IO_PINS) expect(writeRes.outputs[pin]).toBe('Z')
    state = writeRes.nextState!

    expect(initialRef.memory[0x1fff]).toBe(0x00)
    expect(readByte(IC_HM6264.evaluate(makeInputs(0x1fff, 0, '0', '1', '0', '1'), state, { timeNs: 20 }).outputs)).toBe(0xa5)
  })

  it('tri-states I/O pins and blocks writes in Standby and Output Disable modes', () => {
    let state = IC_HM6264.createState!()
    state = IC_HM6264.evaluate(makeInputs(0x0042, 0x3c, '0', '1', '1', '0'), state, { timeNs: 0 }).nextState!

    for (const [cs1, cs2, oe, we] of [
      ['1', '1', '0', '0'],
      ['0', '0', '0', '0'],
      ['1', 'Z', '0', '1'],
      ['Z', '0', '0', '1'],
      ['0', '1', '1', '1'],
    ] as [LogicLevel, LogicLevel, LogicLevel, LogicLevel][]) {
      const res = IC_HM6264.evaluate(makeInputs(0x0042, 0xff, cs1, cs2, oe, we), state, { timeNs: 10 })
      for (const pin of IO_PINS) expect(res.outputs[pin]).toBe('Z')
      state = res.nextState!
    }

    expect(readByte(IC_HM6264.evaluate(makeInputs(0x0042, 0, '0', '1', '0', '1'), state, { timeNs: 20 }).outputs)).toBe(0x3c)
  })

  it('handles floating/contended inputs safely and deep-copies memory in cloneState', () => {
    let state = IC_HM6264.createState!()
    state = IC_HM6264.evaluate(makeInputs(0x0100, 0x67, '0', '1', '1', '0'), state, { timeNs: 0 }).nextState!

    const badWrite = IC_HM6264.evaluate({ ...makeInputs(0x0100, 0x99, '0', '1', '1', '0'), 11: 'X' }, state, { timeNs: 10 })
    expect(readByte(IC_HM6264.evaluate(makeInputs(0x0100, 0, '0', '1', '0', '1'), badWrite.nextState!, { timeNs: 20 }).outputs)).toBe(0x67)

    const badCtrl = IC_HM6264.evaluate(makeInputs(0x0100, 0, 'Z', '1', '0', '1'), state, { timeNs: 30 })
    for (const pin of IO_PINS) expect(badCtrl.outputs[pin]).toBe('X')

    const badOe = IC_HM6264.evaluate(makeInputs(0x0100, 0, '0', '1', 'X', '1'), state, { timeNs: 35 })
    for (const pin of IO_PINS) expect(badOe.outputs[pin]).toBe('X')

    const badAddr = IC_HM6264.evaluate({ ...makeInputs(0x0100, 0, '0', '1', '0', '1'), 2: 'Z' }, state, { timeNs: 40 })
    for (const pin of IO_PINS) expect(badAddr.outputs[pin]).toBe('X')

    const cloned = IC_HM6264.cloneState!(state)
    expect(cloned).toEqual(state)
    expect(cloned.memory).not.toBe(state.memory)
  })
})
