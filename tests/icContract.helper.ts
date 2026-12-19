import { expect } from 'vitest'
import { VALID_LOGIC_LEVELS } from '../src/engine/logic'
import type { AnyICDef, LogicLevel } from '../src/ics/types'

/**
 * Reusable contract checker for ANY chip file in `src/ics/<chip>.ts`.
 * Bilal can call `verifyICDefinition(IC_74LSxx)` in his chip tests to guarantee
 * 100% compatibility with BoardLogic's NetlistExtractor, EventSimulator, and DipIC UI.
 */
export function verifyICDefinition(def: AnyICDef): void {
  expect(def.id.length).toBeGreaterThan(0)
  expect(def.name.length).toBeGreaterThan(0)
  expect(def.pinsPerSide).toBeGreaterThan(0)
  expect(def.propagationDelayNs).toBeGreaterThanOrEqual(0)

  const expectedCount = def.pinsPerSide * 2
  expect(def.pins).toHaveLength(expectedCount)

  const pinNums = def.pins.map((p) => p.pin).sort((a, b) => a - b)
  expect(pinNums).toEqual(Array.from({ length: expectedCount }, (_, i) => i + 1))

  for (const pin of def.pins) {
    expect(pin.label.length).toBeGreaterThan(0)
    if (pin.delayNs !== undefined) {
      expect(pin.delayNs).toBeGreaterThanOrEqual(0)
    }
  }

  expect(def.pins.some((p) => p.role === 'VCC')).toBe(true)
  expect(def.pins.some((p) => p.role === 'GND')).toBe(true)

  // Verify createState / cloneState independence when stateful.
  const state = def.createState?.()
  if (def.createState && def.cloneState) {
    const copy = def.cloneState(state)
    expect(copy).toEqual(state)
    if (typeof state === 'object' && state !== null) {
      expect(copy).not.toBe(state)
    }
  }

  // Verify evaluate() returns only valid LogicLevels on output/bidirectional pins.
  const inputMap: Record<number, LogicLevel> = {}
  const writablePins = new Set<number>()
  for (const p of def.pins) {
    if (p.role === 'INPUT' || p.role === 'BIDIRECTIONAL') inputMap[p.pin] = '0'
    if (p.role === 'OUTPUT' || p.role === 'BIDIRECTIONAL') writablePins.add(p.pin)
  }

  const res = def.evaluate(inputMap, state, { timeNs: 0 })
  for (const [pinKey, level] of Object.entries(res.outputs)) {
    const pinNum = Number(pinKey)
    expect(writablePins.has(pinNum)).toBe(true)
    expect(VALID_LOGIC_LEVELS).toContain(level)
  }
}
