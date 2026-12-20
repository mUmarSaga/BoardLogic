import { describe, expect, it } from 'vitest'
import { IC_74LS148 } from '../src/ics/74LS148'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

const IN_PINS = [10, 11, 12, 13, 1, 2, 3, 4] // 0̅..7̅

function allHigh(eiBar: LogicLevel = '0'): Record<number, LogicLevel> {
  const inputs: Record<number, LogicLevel> = { 5: eiBar }
  for (const p of IN_PINS) inputs[p] = '1'
  return inputs
}

function readCode(outputs: Readonly<Record<number, LogicLevel>>): number {
  return (outputs[9] === '0' ? 1 : 0) | (outputs[7] === '0' ? 2 : 0) | (outputs[6] === '0' ? 4 : 0)
}

describe('74LS148 8-to-3 Priority Encoder', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS148)
  })

  it('handles disabled (EI̅=1) and idle (EI̅=0, all inputs HIGH) states', () => {
    const dis = IC_74LS148.evaluate(allHigh('1'), undefined, { timeNs: 0 }).outputs
    expect([dis[6], dis[7], dis[9], dis[14], dis[15]]).toEqual(['1', '1', '1', '1', '1'])

    const idle = IC_74LS148.evaluate(allHigh('0'), undefined, { timeNs: 0 }).outputs
    expect([idle[6], idle[7], idle[9], idle[14], idle[15]]).toEqual(['1', '1', '1', '1', '0'])
  })

  it('encodes all 8 active-LOW inputs with highest-index priority', () => {
    for (let i = 0; i < 8; i++) {
      const inputs = allHigh('W0')
      inputs[IN_PINS[i]] = 'W0'
      if (i > 0) inputs[IN_PINS[i - 1]] = 'Z'
      const { outputs } = IC_74LS148.evaluate(inputs, undefined, { timeNs: 0 })
      expect(readCode(outputs)).toBe(i)
      expect(outputs[14]).toBe('0') // GS̅
      expect(outputs[15]).toBe('1') // EO̅
    }
  })

  it('propagates X on floating EI̅ or unresolved highest input', () => {
    const badEi = IC_74LS148.evaluate(allHigh('Z'), undefined, { timeNs: 0 }).outputs
    expect([badEi[6], badEi[7], badEi[9], badEi[14], badEi[15]]).toEqual(['X', 'X', 'X', 'X', 'X'])

    const badIn = IC_74LS148.evaluate({ ...allHigh('0'), 4: 'X', 10: '0' }, undefined, { timeNs: 0 }).outputs
    expect([badIn[6], badIn[7], badIn[9], badIn[14], badIn[15]]).toEqual(['X', 'X', 'X', 'X', 'X'])
  })
})
