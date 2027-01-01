import { describe, expect, it } from 'vitest'
import { EventSimulator } from '../src/engine/EventSimulator'
import { extractNetlist } from '../src/engine/NetlistExtractor'
import { IC_NE555 } from '../src/ics/NE555'
import { DipIC } from '../src/parts/DipIC'
import { RAIL_X, holeKey, type Board } from '../src/ui/Breadboard'
import { verifyICDefinition } from './icContract.helper'

describe('NE555 Astable / Monostable Timer IC', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_NE555)
  })

  it('oscillates in astable mode using nextWakeupNs > timeNs scaled by ctx.param', () => {
    const astableInputs = { 2: 'Z' as const, 4: '1' as const, 5: 'Z' as const, 6: 'Z' as const }

    // Slowest setting (param = 0): half-period = 1000ns.
    let state = IC_NE555.createState!()
    const t0Slow = IC_NE555.evaluate(astableInputs, state, { timeNs: 0, param: 0 })
    expect(t0Slow.outputs[3]).toBe('0')
    expect(t0Slow.outputs[7]).toBe('0')
    expect(t0Slow.nextWakeupNs).toBeGreaterThan(0)
    expect(t0Slow.nextWakeupNs).toBe(1000)

    const t1Slow = IC_NE555.evaluate(astableInputs, t0Slow.nextState!, { timeNs: 1000, param: 0 })
    expect(t1Slow.outputs[3]).toBe('1')
    expect(t1Slow.outputs[7]).toBe('Z')
    expect(t1Slow.nextWakeupNs).toBe(2000)

    // Fastest setting (param = 1): half-period = 100ns.
    state = IC_NE555.createState!()
    const t0Fast = IC_NE555.evaluate(astableInputs, state, { timeNs: 0, param: 1 })
    expect(t0Fast.nextWakeupNs).toBe(100)
    const t1Fast = IC_NE555.evaluate(astableInputs, t0Fast.nextState!, { timeNs: 100, param: 1 })
    expect(t1Fast.outputs[3]).toBe('1')
    expect(t1Fast.outputs[7]).toBe('Z')
    expect(t1Fast.nextWakeupNs).toBe(200)
    expect(t0Fast.nextWakeupNs!).toBeLessThan(t0Slow.nextWakeupNs!)
  })

  it('halts and forces OUT=0, DISCH=0 on active-LOW RESET̅ without scheduling wakeup', () => {
    let state = IC_NE555.createState!()
    state = IC_NE555.evaluate({ 2: '0', 4: 'W1', 6: '0' }, state, { timeNs: 1000, param: 0 }).nextState!
    expect(state.outputHigh).toBe(true)

    const resetRes = IC_NE555.evaluate({ 2: '0', 4: 'W0', 6: '0' }, state, { timeNs: 1100, param: 0 })
    expect(resetRes.outputs[3]).toBe('0')
    expect(resetRes.outputs[7]).toBe('0')
    expect(resetRes.nextWakeupNs).toBeUndefined()
  })

  it('supports monostable TRIG/THRES latch transitions and handles Z/X RESET̅ or contended inputs', () => {
    let state = IC_NE555.createState!()
    // TRIG=0, THRES=1 -> set OUT=1, DISCH=Z.
    const setRes = IC_NE555.evaluate({ 2: '0', 4: '1', 6: '1' }, state, { timeNs: 0 })
    state = setRes.nextState!
    expect(setRes.outputs[3]).toBe('1')
    expect(setRes.outputs[7]).toBe('Z')
    expect(setRes.nextWakeupNs).toBeUndefined()

    // TRIG=1, THRES=0 -> hold OUT=1.
    const holdRes = IC_NE555.evaluate({ 2: '1', 4: '1', 6: '0' }, state, { timeNs: 10 })
    state = holdRes.nextState!
    expect(holdRes.outputs[3]).toBe('1')

    // TRIG=1, THRES=1 -> reset OUT=0, DISCH=0.
    const clrRes = IC_NE555.evaluate({ 2: '1', 4: '1', 6: '1' }, state, { timeNs: 20 })
    state = clrRes.nextState!
    expect(clrRes.outputs[3]).toBe('0')
    expect(clrRes.outputs[7]).toBe('0')

    // Floating RESET̅ or contended TRIG/THRES outputs X with no wakeup.
    const badReset = IC_NE555.evaluate({ 2: '0', 4: 'Z', 6: '0' }, state, { timeNs: 30 })
    expect(badReset.outputs[3]).toBe('X')
    expect(badReset.outputs[7]).toBe('X')
    expect(badReset.nextWakeupNs).toBeUndefined()

    const badTrig = IC_NE555.evaluate({ 2: 'X', 4: '1', 6: '0' }, state, { timeNs: 40 })
    expect(badTrig.outputs[3]).toBe('X')
    expect(badTrig.outputs[7]).toBe('X')
  })

  it('toggles live inside EventSimulator using scheduled wakeups', () => {
    const b: Board = { id: 'b1', x: 0, y: 0, topRail: true, bottomRail: true }
    const timer = new DipIC(IC_NE555, 'u555')
    timer.x = 10
    timer.y = 12
    const nl = extractNetlist({
      boards: [b],
      wires: [
        { pts: [timer.pinHole(8), { x: RAIL_X[5], y: 1.5 }] }, // VCC
        { pts: [timer.pinHole(1), { x: RAIL_X[5], y: 2.5 }] }, // GND
        { pts: [timer.pinHole(4), { x: RAIL_X[6], y: 1.5 }] }, // RESET̅ = HIGH
      ],
      parts: [timer],
      powerSources: [
        { id: 'vcc', pos: { x: RAIL_X[0], y: 1.5 }, level: '1' },
        { id: 'gnd', pos: { x: RAIL_X[0], y: 2.5 }, level: '0' },
      ],
    })
    const sim = new EventSimulator()
    sim.loadNetlist(nl, { icParams: { u555: 1 } }) // halfPeriod = 100ns
    const outKey = holeKey('b1', timer.pinHole(3).x, timer.pinHole(3).y)

    sim.advanceTo(20)
    expect(sim.getHoleState(outKey)).toBe('0')
    sim.advanceTo(120)
    expect(sim.getHoleState(outKey)).toBe('1')
    sim.advanceTo(220)
    expect(sim.getHoleState(outKey)).toBe('0')
  })

  it('works as Ben Eater bistable SPDT switch debouncer (THRES=0, TRIG/RESET pulled HIGH)', () => {
    let state = IC_NE555.createState!()
    // Switch LEFT: TRIG=0, RESET̅=W1, THRES=0 -> latches OUT=1 with no oscillation wakeup
    const left = IC_NE555.evaluate({ 2: '0', 4: 'W1', 6: '0' }, state, { timeNs: 0 })
    expect(left.outputs[3]).toBe('1')
    expect(left.nextWakeupNs).toBeUndefined()
    state = left.nextState!

    // Switch mid-travel (both pulled HIGH): TRIG=W1, RESET̅=W1, THRES=0 -> holds OUT=1
    const holdHigh = IC_NE555.evaluate({ 2: 'W1', 4: 'W1', 6: '0' }, state, { timeNs: 10 })
    expect(holdHigh.outputs[3]).toBe('1')
    state = holdHigh.nextState!

    // Switch RIGHT: TRIG=W1, RESET̅=0, THRES=0 -> resets OUT=0
    const right = IC_NE555.evaluate({ 2: 'W1', 4: '0', 6: '0' }, state, { timeNs: 20 })
    expect(right.outputs[3]).toBe('0')
    expect(right.nextWakeupNs).toBeUndefined()
    state = right.nextState!

    // Switch mid-travel again: holds OUT=0
    const holdLow = IC_NE555.evaluate({ 2: 'W1', 4: 'W1', 6: '0' }, state, { timeNs: 30 })
    expect(holdLow.outputs[3]).toBe('0')
  })
})
