import { describe, expect, it } from 'vitest'
import { EventSimulator } from '../src/engine/EventSimulator'
import { extractNetlist, type WireInput } from '../src/engine/NetlistExtractor'
import { DipIC } from '../src/parts/DipIC'
import { IC_74LS04 } from '../src/ics/74LS04'
import { IC_74LS08 } from '../src/ics/74LS08'
import type { ICDef, LogicLevel } from '../src/ics/types'
import { RAIL_X, holeKey, type Board } from '../src/ui/Breadboard'

const board = (id = 'b1'): Board => ({ id, x: 0, y: 0, topRail: true, bottomRail: true })

const VCC_HOLE = { x: RAIL_X[0], y: 1.5 }
const GND_HOLE = { x: RAIL_X[0], y: 2.5 }

function powerWiresFor(ic: DipIC): WireInput[] {
  const vccPin = ic.def.pins.find((p) => p.role === 'VCC')!
  const gndPin = ic.def.pins.find((p) => p.role === 'GND')!
  return [
    { pts: [ic.pinHole(vccPin.pin), { x: RAIL_X[5], y: 1.5 }] },
    { pts: [ic.pinHole(gndPin.pin), { x: RAIL_X[5], y: 2.5 }] },
  ]
}

describe('EventSimulator', () => {
  it('forces outputs to Z and emits UNPOWERED_IC when power pins are missing', () => {
    const b = board()
    const ic = new DipIC(IC_74LS04, 'u1')
    ic.x = 10
    ic.y = 12

    const nl = extractNetlist({ boards: [b], wires: [], parts: [ic] })
    const sim = new EventSimulator()
    sim.loadNetlist(nl)
    expect(sim.stabilize()).toBe(true)

    const outHole = ic.pinHole(2)
    expect(sim.getHoleState(holeKey('b1', outHole.x, outHole.y))).toBe('Z')
    expect(sim.getDiagnostics().some((d) => d.code === 'UNPOWERED_IC')).toBe(true)
  })

  it('simulates powered 74LS04 inverter with propagation delay', () => {
    const b = board()
    const ic = new DipIC(IC_74LS04, 'u1')
    ic.x = 10
    ic.y = 12

    const wires: WireInput[] = [
      ...powerWiresFor(ic),
      { pts: [{ x: ic.pinHole(1).x, y: 13 }, { x: RAIL_X[10], y: 1.5 }] }, // tie 1A HIGH
    ]
    const nl = extractNetlist({
      boards: [b],
      wires,
      parts: [ic],
      powerSources: [
        { id: 'vcc', pos: VCC_HOLE, level: '1' },
        { id: 'gnd', pos: GND_HOLE, level: '0' },
      ],
    })
    const sim = new EventSimulator()
    sim.loadNetlist(nl)
    // Before stabilization at t=0, output has not propagated yet.
    const outKey = holeKey('b1', ic.pinHole(2).x, ic.pinHole(2).y)
    expect(sim.getHoleState(outKey)).toBe('Z')

    expect(sim.stabilize()).toBe(true)
    expect(sim.currentTimeNs).toBe(IC_74LS04.propagationDelayNs)
    expect(sim.getHoleState(outKey)).toBe('0')
  })

  it('simulates powered 74LS08 AND gate truth table', () => {
    const check = (a: '0' | '1', bVal: '0' | '1', expected: '0' | '1') => {
      const brd = board()
      const ic = new DipIC(IC_74LS08, 'u_and')
      ic.x = 10
      ic.y = 12
      const aRailY = a === '1' ? 1.5 : 2.5
      const bRailY = bVal === '1' ? 1.5 : 2.5
      const nl = extractNetlist({
        boards: [brd],
        wires: [
          ...powerWiresFor(ic),
          { pts: [{ x: ic.pinHole(1).x, y: 13 }, { x: RAIL_X[10], y: aRailY }] },
          { pts: [{ x: ic.pinHole(2).x, y: 13 }, { x: RAIL_X[11], y: bRailY }] },
        ],
        parts: [ic],
        powerSources: [
          { id: 'vcc', pos: VCC_HOLE, level: '1' },
          { id: 'gnd', pos: GND_HOLE, level: '0' },
        ],
      })
      const sim = new EventSimulator()
      sim.loadNetlist(nl)
      expect(sim.stabilize()).toBe(true)
      expect(sim.getHoleState(holeKey('b1', ic.pinHole(3).x, ic.pinHole(3).y))).toBe(expected)
    }

    check('0', '0', '0')
    check('0', '1', '0')
    check('1', '0', '0')
    check('1', '1', '1')
  })

  it('allows strong drivers to override weak pull-up resistors with zero contention', () => {
    const b = board()
    const ic = new DipIC(IC_74LS04, 'u1')
    ic.x = 10
    ic.y = 12

    // Pull-up resistor from +5V rail to 1A (pin 1). No strong driver on 1A -> W1 -> output 0.
    const nlPullUp = extractNetlist({
      boards: [b],
      wires: powerWiresFor(ic),
      parts: [ic],
      powerSources: [
        { id: 'vcc', pos: VCC_HOLE, level: '1' },
        { id: 'gnd', pos: GND_HOLE, level: '0' },
      ],
      resistors: [{ id: 'r1', a: { x: RAIL_X[12], y: 1.5 }, b: { x: ic.pinHole(1).x, y: 13 }, ohms: 10000 }],
    })
    const sim = new EventSimulator()
    sim.loadNetlist(nlPullUp)
    expect(sim.stabilize()).toBe(true)
    expect(sim.getHoleState(holeKey('b1', ic.pinHole(1).x, ic.pinHole(1).y))).toBe('W1')
    expect(sim.getHoleState(holeKey('b1', ic.pinHole(2).x, ic.pinHole(2).y))).toBe('0')
    expect(sim.getDiagnostics().some((d) => d.code === 'BUS_CONTENTION')).toBe(false)

    // Now drive 1A strongly to GND too -> strong '0' beats weak 'W1', still NO contention.
    const nlOverridden = extractNetlist({
      boards: [b],
      wires: [
        ...powerWiresFor(ic),
        { pts: [{ x: ic.pinHole(1).x, y: 14 }, { x: RAIL_X[13], y: 2.5 }] },
      ],
      parts: [ic],
      powerSources: [
        { id: 'vcc', pos: VCC_HOLE, level: '1' },
        { id: 'gnd', pos: GND_HOLE, level: '0' },
      ],
      resistors: [{ id: 'r1', a: { x: RAIL_X[12], y: 1.5 }, b: { x: ic.pinHole(1).x, y: 13 }, ohms: 10000 }],
    })
    sim.loadNetlist(nlOverridden)
    expect(sim.stabilize()).toBe(true)
    expect(sim.getHoleState(holeKey('b1', ic.pinHole(1).x, ic.pinHole(1).y))).toBe('0')
    expect(sim.getHoleState(holeKey('b1', ic.pinHole(2).x, ic.pinHole(2).y))).toBe('1')
    expect(sim.getDiagnostics().some((d) => d.code === 'BUS_CONTENTION')).toBe(false)
  })

  it('detects bus contention when two strong outputs fight on the same net', () => {
    const b = board()
    const ic = new DipIC(IC_74LS04, 'u1')
    ic.x = 10
    ic.y = 12
    // Tie 1A HIGH (1Y -> 0) and 2A LOW (2Y -> 1), then short 1Y to 2Y.
    const nl = extractNetlist({
      boards: [b],
      wires: [
        ...powerWiresFor(ic),
        { pts: [{ x: ic.pinHole(1).x, y: 13 }, { x: RAIL_X[10], y: 1.5 }] },
        { pts: [{ x: ic.pinHole(3).x, y: 13 }, { x: RAIL_X[10], y: 2.5 }] },
        { pts: [{ x: ic.pinHole(2).x, y: 13 }, { x: ic.pinHole(4).x, y: 13 }] },
      ],
      parts: [ic],
      powerSources: [
        { id: 'vcc', pos: VCC_HOLE, level: '1' },
        { id: 'gnd', pos: GND_HOLE, level: '0' },
      ],
    })
    const sim = new EventSimulator()
    sim.loadNetlist(nl)
    expect(sim.stabilize()).toBe(true)
    expect(sim.getHoleState(holeKey('b1', ic.pinHole(2).x, ic.pinHole(2).y))).toBe('X')
    expect(sim.getDiagnostics().some((d) => d.code === 'BUS_CONTENTION')).toBe(true)
  })

  it('triggers combinational loop guard when an inverter feeds back into itself', () => {
    const b = board()
    const ic = new DipIC(IC_74LS04, 'u_osc')
    ic.x = 10
    ic.y = 12
    // Wire 1Y (pin 2) back into 1A (pin 1) with a weak pull-down so it starts at 'W0' and oscillates forever.
    const nl = extractNetlist({
      boards: [b],
      wires: [
        ...powerWiresFor(ic),
        { pts: [{ x: ic.pinHole(1).x, y: 13 }, { x: ic.pinHole(2).x, y: 13 }] },
      ],
      parts: [ic],
      powerSources: [
        { id: 'vcc', pos: VCC_HOLE, level: '1' },
        { id: 'gnd', pos: GND_HOLE, level: '0' },
      ],
      resistors: [{ id: 'r_pd', a: { x: RAIL_X[12], y: 2.5 }, b: { x: ic.pinHole(1).x, y: 14 }, ohms: 10000 }],
    })
    const sim = new EventSimulator()
    sim.loadNetlist(nl, { maxEventsPerStabilize: 50 })
    expect(sim.stabilize()).toBe(false)
    expect(sim.getDiagnostics().some((d) => d.code === 'COMBINATIONAL_LOOP')).toBe(true)
  })

  it('supports NE555-style scheduled wakeups via nextWakeupNs', () => {
    const mockTimer: ICDef<{ high: boolean }> = {
      id: 'MOCK_CLK',
      name: 'Mock Clock Generator',
      category: 'timer',
      pinsPerSide: 2,
      propagationDelayNs: 0,
      pins: [
        { pin: 1, label: 'GND', role: 'GND' },
        { pin: 2, label: 'OUT', role: 'OUTPUT' },
        { pin: 3, label: 'EN', role: 'INPUT' },
        { pin: 4, label: 'VCC', role: 'VCC' },
      ],
      createState: () => ({ high: false }),
      cloneState: (s) => ({ ...s }),
      evaluate(_inputs, state, ctx) {
        const nextHigh = !state.high
        return {
          outputs: { 2: (nextHigh ? '1' : '0') as LogicLevel },
          nextState: { high: nextHigh },
          nextWakeupNs: ctx.timeNs + 100,
        }
      },
    }

    const b = board()
    const clk = new DipIC(mockTimer, 'clk1')
    clk.x = 10
    clk.y = 12
    const nl = extractNetlist({
      boards: [b],
      wires: powerWiresFor(clk),
      parts: [clk],
      powerSources: [
        { id: 'vcc', pos: VCC_HOLE, level: '1' },
        { id: 'gnd', pos: GND_HOLE, level: '0' },
      ],
    })
    const sim = new EventSimulator()
    sim.loadNetlist(nl)
    const outKey = holeKey('b1', clk.pinHole(2).x, clk.pinHole(2).y)

    sim.advanceTo(10)
    expect(sim.getHoleState(outKey)).toBe('1')
    sim.advanceTo(100)
    expect(sim.getHoleState(outKey)).toBe('0')
    sim.advanceTo(200)
    expect(sim.getHoleState(outKey)).toBe('1')
  })

  it('excludes own driver on BIDIRECTIONAL pins to prevent self-contention', () => {
    const mockBiDir: ICDef = {
      id: 'MOCK_BIDIR',
      name: 'Mock Bidirectional Buffer',
      category: 'bus',
      pinsPerSide: 2,
      propagationDelayNs: 5,
      pins: [
        { pin: 1, label: 'GND', role: 'GND' },
        { pin: 2, label: 'IO', role: 'BIDIRECTIONAL' },
        { pin: 3, label: 'OE', role: 'INPUT' },
        { pin: 4, label: 'VCC', role: 'VCC' },
      ],
      evaluate(inputs) {
        // When OE is HIGH, drive IO = '1'; read back inputs[2] (should NOT see our own '1').
        if (inputs[3] === '1') {
          return { outputs: { 2: inputs[2] === 'X' ? 'X' : '1' } }
        }
        return { outputs: { 2: 'Z' } }
      },
    }

    const b = board()
    const ic = new DipIC(mockBiDir, 'bd1')
    ic.x = 10
    ic.y = 12
    const nl = extractNetlist({
      boards: [b],
      wires: [
        ...powerWiresFor(ic),
        { pts: [{ x: ic.pinHole(3).x, y: 8 }, { x: RAIL_X[10], y: 1.5 }] },
      ],
      parts: [ic],
      powerSources: [
        { id: 'vcc', pos: VCC_HOLE, level: '1' },
        { id: 'gnd', pos: GND_HOLE, level: '0' },
      ],
    })
    const sim = new EventSimulator()
    sim.loadNetlist(nl)
    expect(sim.stabilize()).toBe(true)
    expect(sim.getHoleState(holeKey('b1', ic.pinHole(2).x, ic.pinHole(2).y))).toBe('1')
    expect(sim.getDiagnostics().some((d) => d.code === 'BUS_CONTENTION')).toBe(false)
  })
})
