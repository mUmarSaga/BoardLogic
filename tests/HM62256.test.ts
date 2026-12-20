import { describe, expect, it } from 'vitest'
import { IC_HM62256 } from '../src/ics/HM62256'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const ADDR_PINS = [10, 9, 8, 7, 6, 5, 4, 3, 25, 24, 21, 23, 2, 26, 1] // A0..A14
const IO_PINS = [11, 12, 13, 15, 16, 17, 18, 19] // I/O0..I/O7

function makeInputs(
  addr: number,
  data: number,
  csBar: LogicLevel,
  oeBar: LogicLevel,
  weBar: LogicLevel,
): Record<number, LogicLevel> {
  const inputs: Record<number, LogicLevel> = { 20: csBar, 22: oeBar, 27: weBar }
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

describe('HM62256 (62256) 32Kx8 Static RAM', () => {
  it('passes the standard ICDef contract check and uses wide DIP-28', () => {
    verifyICDefinition(IC_HM62256)
    expect(IC_HM62256.rowSpan).toBe(6)
    expect(IC_HM62256.pinsPerSide).toBe(14)
  })

  it('initializes all 32768 bytes to 0x00 and supports full 15-bit read/write', () => {
    let state = IC_HM62256.createState!()
    expect(state.memory).toHaveLength(32768)
    expect(readByte(IC_HM62256.evaluate(makeInputs(0x4321, 0, '0', '0', '1'), state, { timeNs: 0 }).outputs)).toBe(0x00)

    const initialRef = state
    const writeRes = IC_HM62256.evaluate(makeInputs(0x7fff, 0xb7, 'W0', '0', 'W0'), state, { timeNs: 10 })
    for (const pin of IO_PINS) expect(writeRes.outputs[pin]).toBe('Z')
    state = writeRes.nextState!

    expect(initialRef.memory[0x7fff]).toBe(0x00)
    expect(readByte(IC_HM62256.evaluate(makeInputs(0x7fff, 0, '0', '0', '1'), state, { timeNs: 20 }).outputs)).toBe(0xb7)
  })

  it('tri-states I/O pins and blocks writes in Standby and Output Disable modes', () => {
    let state = IC_HM62256.createState!()
    state = IC_HM62256.evaluate(makeInputs(0x0088, 0x5a, '0', '1', '0'), state, { timeNs: 0 }).nextState!

    for (const [cs, oe, we] of [
      ['1', '0', '0'],
      ['1', '1', '1'],
      ['0', '1', '1'],
    ] as [LogicLevel, LogicLevel, LogicLevel][]) {
      const res = IC_HM62256.evaluate(makeInputs(0x0088, 0xff, cs, oe, we), state, { timeNs: 10 })
      for (const pin of IO_PINS) expect(res.outputs[pin]).toBe('Z')
      state = res.nextState!
    }

    expect(readByte(IC_HM62256.evaluate(makeInputs(0x0088, 0, '0', '0', '1'), state, { timeNs: 20 }).outputs)).toBe(0x5a)
  })

  it('handles floating/contended inputs safely and deep-copies memory in cloneState', () => {
    let state = IC_HM62256.createState!()
    state = IC_HM62256.evaluate(makeInputs(0x2100, 0x89, '0', '1', '0'), state, { timeNs: 0 }).nextState!

    const badWrite = IC_HM62256.evaluate({ ...makeInputs(0x2100, 0x11, '0', '1', '0'), 19: 'Z' }, state, { timeNs: 10 })
    expect(readByte(IC_HM62256.evaluate(makeInputs(0x2100, 0, '0', '0', '1'), badWrite.nextState!, { timeNs: 20 }).outputs)).toBe(0x89)

    const badCtrl = IC_HM62256.evaluate(makeInputs(0x2100, 0, 'X', '0', '1'), state, { timeNs: 30 })
    for (const pin of IO_PINS) expect(badCtrl.outputs[pin]).toBe('X')

    const badOe = IC_HM62256.evaluate(makeInputs(0x2100, 0, '0', 'Z', '1'), state, { timeNs: 35 })
    for (const pin of IO_PINS) expect(badOe.outputs[pin]).toBe('X')

    const badAddr = IC_HM62256.evaluate({ ...makeInputs(0x2100, 0, '0', '0', '1'), 1: 'X' }, state, { timeNs: 40 })
    for (const pin of IO_PINS) expect(badAddr.outputs[pin]).toBe('X')

    const cloned = IC_HM62256.cloneState!(state)
    expect(cloned).toEqual(state)
    expect(cloned.memory).not.toBe(state.memory)
  })
})
