import { describe, expect, it } from 'vitest'
import { IC_74189 } from '../src/ics/74189'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const ADDR_PINS = [1, 15, 14, 13] // A0..A3
const D_PINS = [4, 6, 10, 12] // D1..D4
const O_PINS = [5, 7, 9, 11] // O1̅..O4̅

function makeInputs(addr: number, data: number, csBar: LogicLevel, weBar: LogicLevel): Record<number, LogicLevel> {
  const inputs: Record<number, LogicLevel> = { 2: csBar, 3: weBar }
  ADDR_PINS.forEach((p, i) => {
    inputs[p] = addr & (1 << i) ? '1' : '0'
  })
  D_PINS.forEach((p, i) => {
    inputs[p] = data & (1 << i) ? '1' : '0'
  })
  return inputs
}

function readWord(outputs: Readonly<Record<number, LogicLevel>>): number {
  let val = 0
  O_PINS.forEach((p, i) => {
    if (outputs[p] === '1') val |= 1 << i
  })
  return val
}

describe('74189 64-Bit (16x4) RAM with Inverted Outputs', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74189)
  })

  it('writes to all 16 addresses (outputs Z during write) and reads back inverted data', () => {
    let state = IC_74189.createState!()
    const initialRef = state

    for (let addr = 0; addr < 16; addr++) {
      const value = (addr * 5 + 3) & 0x0f
      const writeRes = IC_74189.evaluate(makeInputs(addr, value, '0', '0'), state, { timeNs: addr * 10 })
      for (const pin of O_PINS) expect(writeRes.outputs[pin]).toBe('Z')
      state = writeRes.nextState!
    }

    // Initial state must remain unmodified (pure evaluate).
    expect(initialRef.data.every((b) => b === 0)).toBe(true)

    // Read back all 16 addresses; outputs must be bitwise complement (~value & 0x0f).
    for (let addr = 0; addr < 16; addr++) {
      const expected = (~(addr * 5 + 3)) & 0x0f
      const readRes = IC_74189.evaluate(makeInputs(addr, 0, '0', '1'), state, { timeNs: 200 + addr })
      expect(readWord(readRes.outputs)).toBe(expected)
    }
  })

  it('tri-states outputs to Z when CS̅=1 and ignores writes', () => {
    let state = IC_74189.createState!()
    state = IC_74189.evaluate(makeInputs(5, 0b1010, '0', '0'), state, { timeNs: 0 }).nextState!

    const desel = IC_74189.evaluate(makeInputs(5, 0b0101, '1', '0'), state, { timeNs: 10 })
    for (const pin of O_PINS) expect(desel.outputs[pin]).toBe('Z')

    const readAfter = IC_74189.evaluate(makeInputs(5, 0, 'W0', 'W1'), desel.nextState!, { timeNs: 20 })
    expect(readWord(readAfter.outputs)).toBe(0b0101) // inverted 0b1010
  })

  it('tracks unknown bits written from floating/contended data and returns X for unknown control/address', () => {
    let state = IC_74189.createState!()
    const writeBad = IC_74189.evaluate(
      { ...makeInputs(2, 0b0101, '0', '0'), 6: 'Z', 12: 'X' },
      state,
      { timeNs: 0 },
    )
    state = writeBad.nextState!

    const readBad = IC_74189.evaluate(makeInputs(2, 0, '0', '1'), state, { timeNs: 10 })
    expect(O_PINS.map((p) => readBad.outputs[p])).toEqual(['0', 'X', '0', 'X'])

    const badCs = IC_74189.evaluate(makeInputs(2, 0, 'Z', '1'), state, { timeNs: 20 })
    for (const p of O_PINS) expect(badCs.outputs[p]).toBe('X')

    const badWe = IC_74189.evaluate(makeInputs(2, 0, '0', 'X'), state, { timeNs: 30 })
    for (const p of O_PINS) expect(badWe.outputs[p]).toBe('X')

    const badAddr = IC_74189.evaluate({ ...makeInputs(2, 0, '0', '1'), 1: 'Z' }, state, { timeNs: 40 })
    for (const p of O_PINS) expect(badAddr.outputs[p]).toBe('X')
  })

  it('deep-copies Uint8Array buffers in cloneState', () => {
    const initial = IC_74189.createState!()
    const cloned = IC_74189.cloneState!(initial)
    expect(cloned).toEqual(initial)
    expect(cloned.data).not.toBe(initial.data)
    expect(cloned.xMask).not.toBe(initial.xMask)
  })
})
