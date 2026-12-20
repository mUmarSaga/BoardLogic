import { describe, expect, it } from 'vitest'
import { IC_74LS147 } from '../src/ics/74LS147'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const IN_PINS: Record<number, number> = { 1: 11, 2: 12, 3: 13, 4: 1, 5: 2, 6: 3, 7: 4, 8: 5, 9: 10 }

function allHigh(): Record<number, LogicLevel> {
  const inputs: Record<number, LogicLevel> = { 15: 'Z' }
  for (const p of Object.values(IN_PINS)) inputs[p] = '1'
  return inputs
}

function readCode(outputs: Readonly<Record<number, LogicLevel>>): number {
  const a = outputs[9] === '0' ? 1 : 0
  const b = outputs[7] === '0' ? 2 : 0
  const c = outputs[6] === '0' ? 4 : 0
  const d = outputs[14] === '0' ? 8 : 0
  return a | b | c | d
}

describe('74LS147 10-to-4 Priority Encoder', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS147)
  })

  it('encodes all 9 active-LOW inputs with highest-digit priority', () => {
    expect(readCode(IC_74LS147.evaluate(allHigh(), undefined, { timeNs: 0 }).outputs)).toBe(0)

    for (let d = 1; d <= 9; d++) {
      const inputs = allHigh()
      inputs[IN_PINS[d]] = 'W0'
      // Assert lower-priority digits too; they must be ignored
      if (d > 1) inputs[IN_PINS[d - 1]] = 'Z'
      const { outputs } = IC_74LS147.evaluate(inputs, undefined, { timeNs: 0 })
      expect(readCode(outputs)).toBe(d)
    }
  })

  it('propagates X when highest unresolved input is Z/X', () => {
    const inputs = { ...allHigh(), 10: 'Z', 11: '0' }
    const { outputs } = IC_74LS147.evaluate(inputs, undefined, { timeNs: 0 })
    expect(outputs[9]).toBe('X')
    expect(outputs[7]).toBe('X')
    expect(outputs[6]).toBe('X')
    expect(outputs[14]).toBe('X')
  })
})
