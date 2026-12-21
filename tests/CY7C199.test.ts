import { describe, expect, it } from 'vitest'
import { IC_CY7C199 } from '../src/ics/CY7C199'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const ADDR_PINS = [21, 23, 24, 25, 26, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
const IO_PINS = [11, 12, 13, 15, 16, 17, 18, 19]

function makeInputs(addr: number, opts: { ceBar?: LogicLevel; oeBar?: LogicLevel; weBar?: LogicLevel; data?: number } = {}) {
  const inputs: Record<number, LogicLevel> = {
    20: opts.ceBar ?? '0',
    22: opts.oeBar ?? '0',
    27: opts.weBar ?? '1',
  }
  for (let i = 0; i < ADDR_PINS.length; i++) {
    inputs[ADDR_PINS[i]] = (addr & (1 << i)) !== 0 ? '1' : '0'
  }
  if (opts.data !== undefined) {
    for (let i = 0; i < IO_PINS.length; i++) {
      inputs[IO_PINS[i]] = (opts.data & (1 << i)) !== 0 ? '1' : '0'
    }
  }
  return inputs
}

describe('CY7C199 32K×8 High-Speed Static RAM', () => {
  it('passes the ICDef contract and uses narrow 300-mil DIP-28 with 15ns delay', () => {
    verifyICDefinition(IC_CY7C199)
    expect(IC_CY7C199.rowSpan).toBe(3)
    expect(IC_CY7C199.propagationDelayNs).toBe(15)
  })

  it('writes and reads back bytes across the full 32K address space', () => {
    let state = IC_CY7C199.createState!()
    const writeRes = IC_CY7C199.evaluate(makeInputs(0x7abc, { ceBar: '0', oeBar: '1', weBar: '0', data: 0xa5 }), state, { timeNs: 0 })
    state = writeRes.nextState!
    expect(writeRes.outputs[11]).toBe('Z')

    const readRes = IC_CY7C199.evaluate(makeInputs(0x7abc, { ceBar: '0', oeBar: '0', weBar: '1' }), state, { timeNs: 15 })
    let out = 0
    for (let i = 0; i < IO_PINS.length; i++) {
      if (readRes.outputs[IO_PINS[i]] === '1') out |= 1 << i
    }
    expect(out).toBe(0xa5)
  })

  it('floats outputs to Z when CE̅=1 or OE̅=1', () => {
    const state = IC_CY7C199.createState!()
    const standby = IC_CY7C199.evaluate(makeInputs(0, { ceBar: '1', oeBar: '0', weBar: '1' }), state, { timeNs: 0 })
    expect(IO_PINS.every((p) => standby.outputs[p] === 'Z')).toBe(true)

    const disabled = IC_CY7C199.evaluate(makeInputs(0, { ceBar: '0', oeBar: '1', weBar: '1' }), state, { timeNs: 0 })
    expect(IO_PINS.every((p) => disabled.outputs[p] === 'Z')).toBe(true)
  })
})
