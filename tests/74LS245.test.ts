import { describe, expect, it } from 'vitest'
import { IC_74LS245 } from '../src/ics/74LS245'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const PAIRS: readonly (readonly [number, number])[] = [
  [2, 18], [3, 17], [4, 16], [5, 15],
  [6, 14], [7, 13], [8, 12], [9, 11],
]

describe('74LS245 Octal Bus Transceiver', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS245)
  })

  it('transmits A -> B when DIR=HIGH and OE̅=LOW, driving Z on A', () => {
    const aVals: LogicLevel[] = ['1', '0', 'W1', 'W0', '1', '0', 'Z', 'X']
    const expectedB: LogicLevel[] = ['1', '0', '1', '0', '1', '0', 'X', 'X']
    const inputs: Record<number, LogicLevel> = { 1: '1', 19: '0' }
    PAIRS.forEach(([aPin, bPin], i) => {
      inputs[aPin] = aVals[i]
      inputs[bPin] = 'Z'
    })

    const { outputs } = IC_74LS245.evaluate(inputs, undefined, { timeNs: 0 })
    PAIRS.forEach(([aPin, bPin], i) => {
      expect(outputs[aPin]).toBe('Z')
      expect(outputs[bPin]).toBe(expectedB[i])
    })
  })

  it('transmits B -> A when DIR=LOW and OE̅=LOW, driving Z on B', () => {
    const bVals: LogicLevel[] = ['0', '1', 'W0', 'W1', '0', '1', 'X', 'Z']
    const expectedA: LogicLevel[] = ['0', '1', '0', '1', '0', '1', 'X', 'X']
    const inputs: Record<number, LogicLevel> = { 1: 'W0', 19: 'W0' }
    PAIRS.forEach(([aPin, bPin], i) => {
      inputs[aPin] = 'Z'
      inputs[bPin] = bVals[i]
    })

    const { outputs } = IC_74LS245.evaluate(inputs, undefined, { timeNs: 0 })
    PAIRS.forEach(([aPin, bPin], i) => {
      expect(outputs[bPin]).toBe('Z')
      expect(outputs[aPin]).toBe(expectedA[i])
    })
  })

  it('tri-states both A and B sides to Z when OE̅ is HIGH', () => {
    const inputs: Record<number, LogicLevel> = { 1: 'Z', 19: '1' }
    for (const [aPin, bPin] of PAIRS) {
      inputs[aPin] = '1'
      inputs[bPin] = '0'
    }

    const { outputs } = IC_74LS245.evaluate(inputs, undefined, { timeNs: 0 })
    for (const [aPin, bPin] of PAIRS) {
      expect(outputs[aPin]).toBe('Z')
      expect(outputs[bPin]).toBe('Z')
    }
  })

  it('outputs X on both sides when OE̅ or DIR is floating/contended', () => {
    const inputs: Record<number, LogicLevel> = { 1: 'X', 19: '0' }
    for (const [aPin, bPin] of PAIRS) {
      inputs[aPin] = '1'
      inputs[bPin] = '0'
    }
    const resDir = IC_74LS245.evaluate(inputs, undefined, { timeNs: 0 })
    for (const [aPin, bPin] of PAIRS) {
      expect(resDir.outputs[aPin]).toBe('X')
      expect(resDir.outputs[bPin]).toBe('X')
    }

    // When DIR=HIGH (A->B) and OE̅ is floating, A stays high-Z (input) while B is unknown ('X')
    const resOe = IC_74LS245.evaluate({ ...inputs, 1: '1', 19: 'Z' }, undefined, { timeNs: 0 })
    for (const [aPin, bPin] of PAIRS) {
      expect(resOe.outputs[aPin]).toBe('Z')
      expect(resOe.outputs[bPin]).toBe('X')
    }
  })
})
