import { describe, expect, it } from 'vitest'
import { EventSimulator } from '../src/engine/EventSimulator'
import { extractNetlist, type WireInput } from '../src/engine/NetlistExtractor'
import { DipIC } from '../src/parts/DipIC'
import { IC_74LS04 } from '../src/ics/74LS04'
import { IC_74LS08 } from '../src/ics/74LS08'
import { IC_NE555 } from '../src/ics/NE555'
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

  it('computes real-world NE555 astable RC timing from R1, R2 (including series pot), and C', () => {
    const b = board()
    const tmr = new DipIC(IC_NE555, 'u555')
    tmr.x = 10
    tmr.y = 12

    // Ben Eater clock wiring:
    // pin 8 (VCC) -> R1 (1kΩ) -> pin 7 (DISCH)
    // pin 7 (DISCH) -> R2 (100kΩ) -> pin 6/2 (THRES/TRIG tied together)
    // pin 6/2 -> C (1µF) -> pin 1 (GND)
    // pin 4 (RESET̅) -> VCC
    const nl = extractNetlist({
      boards: [b],
      wires: [
        ...powerWiresFor(tmr),
        { pts: [{ x: tmr.pinHole(4).x, y: 13 }, { x: RAIL_X[8], y: 1.5 }] }, // RESET̅ = HIGH
        { pts: [{ x: tmr.pinHole(2).x, y: 13 }, { x: tmr.pinHole(6).x, y: 8 }] }, // TRIG <-> THRES
      ],
      parts: [tmr],
      powerSources: [
        { id: 'vcc', pos: VCC_HOLE, level: '1' },
        { id: 'gnd', pos: GND_HOLE, level: '0' },
      ],
      resistors: [
        { id: 'r1', a: { x: RAIL_X[10], y: 1.5 }, b: { x: tmr.pinHole(7).x, y: 7 }, ohms: 1000 },
        { id: 'r2', a: { x: tmr.pinHole(7).x, y: 6 }, b: { x: tmr.pinHole(6).x, y: 7 }, ohms: 100000 },
      ],
      capacitors: [
        { id: 'c1', a: { x: tmr.pinHole(2).x, y: 14 }, b: { x: RAIL_X[10], y: 2.5 }, value: '1uF' },
      ],
    })

    const sim = new EventSimulator()
    sim.loadNetlist(nl)
    const timing = sim.getRCTiming('u555')
    expect(timing).toBeDefined()
    // tHigh = ln(2) * 101k * 1uF ≈ 70.008ms, tLow = ln(2) * 100k * 1uF ≈ 69.315ms, f ≈ 7.178 Hz
    expect(timing!.tHighNs).toBeCloseTo(Math.LN2 * 101_000 * 1e-6 * 1e9, -4)
    expect(timing!.tLowNs).toBeCloseTo(Math.LN2 * 100_000 * 1e-6 * 1e9, -4)
    expect(timing!.frequencyHz).toBeGreaterThan(7.1)
    expect(timing!.frequencyHz).toBeLessThan(7.3)

    // Verify output toggles at the real RC periods (~70ms).
    const outKey = holeKey('b1', tmr.pinHole(3).x, tmr.pinHole(3).y)
    sim.advanceTo(10_000_000) // 10ms -> still initial LOW
    expect(sim.getHoleState(outKey)).toBe('0')
    sim.advanceTo(80_000_000) // 80ms (> 69.3ms tLow) -> toggled HIGH
    expect(sim.getHoleState(outKey)).toBe('1')
    sim.advanceTo(155_000_000) // 155ms (> 69.3ms + 70.0ms) -> toggled back LOW
    expect(sim.getHoleState(outKey)).toBe('0')
  })

  it('computes LED brightness from series resistance and burns out when unresisted', () => {
    const b = board()
    // 4 LEDs across columns 2, 4, 6, 8:
    // - led_burn: directly between +5V and GND (0Ω -> burned!)
    // - led_bright: 220Ω series resistor (~13.6mA -> bright)
    // - led_dim: 10kΩ series resistor (~0.3mA -> dim)
    // - led_off: 1MΩ series resistor (~0.003mA -> off)
    const nl = extractNetlist({
      boards: [b],
      wires: [],
      parts: [],
      powerSources: [
        { id: 'vcc', pos: VCC_HOLE, level: '1' },
        { id: 'gnd', pos: GND_HOLE, level: '0' },
      ],
      resistors: [
        { id: 'r_220', a: { x: RAIL_X[2], y: 1.5 }, b: { x: 4, y: 5 }, ohms: 220 },
        { id: 'r_10k', a: { x: RAIL_X[4], y: 1.5 }, b: { x: 6, y: 5 }, ohms: 10000 },
        { id: 'r_1m', a: { x: RAIL_X[6], y: 1.5 }, b: { x: 8, y: 5 }, ohms: 1000000 },
      ],
      leds: [
        { id: 'led_burn', anode: { x: RAIL_X[1], y: 1.5 }, cathode: { x: RAIL_X[1], y: 2.5 } },
        { id: 'led_bright', anode: { x: 4, y: 6 }, cathode: { x: RAIL_X[2], y: 2.5 } },
        { id: 'led_dim', anode: { x: 6, y: 6 }, cathode: { x: RAIL_X[4], y: 2.5 } },
        { id: 'led_off', anode: { x: 8, y: 6 }, cathode: { x: RAIL_X[6], y: 2.5 } },
      ],
    })

    const sim = new EventSimulator()
    sim.loadNetlist(nl)
    sim.stabilize()

    expect(sim.getLedState('led_burn').status).toBe('burned')
    expect(sim.getLedState('led_bright').status).toBe('lit')
    expect(sim.getLedState('led_dim').status).toBe('lit')
    expect(sim.getLedState('led_bright').brightness).toBeGreaterThan(sim.getLedState('led_dim').brightness)
    expect(sim.getLedState('led_off').status).toBe('off')
  })

  it('fuses fast (~480 Hz) LED blinking into a steady glow and captures true sub-frame waveform samples', () => {
    const b = board()
    const tmr = new DipIC(IC_NE555, 'u555_fast')
    tmr.x = 10
    tmr.y = 12
    const nl = extractNetlist({
      boards: [b],
      wires: [
        ...powerWiresFor(tmr),
        // RESET (pin 4) -> VCC, TRIG (pin 2) <-> THRES (pin 6)
        { pts: [{ x: tmr.pinHole(4).x, y: 15 }, { x: RAIL_X[15], y: 1.5 }] },
        { pts: [{ x: tmr.pinHole(2).x, y: 14 }, { x: tmr.pinHole(6).x, y: 7 }] },
      ],
      parts: [tmr],
      powerSources: [
        { id: 'vcc', pos: VCC_HOLE, level: '1' },
        { id: 'gnd', pos: GND_HOLE, level: '0' },
      ],
      resistors: [
        // R1 = 1kΩ, R2 = 1kΩ, C = 1µF -> ~480.9 Hz
        { id: 'r1', a: { x: RAIL_X[8], y: 1.5 }, b: { x: tmr.pinHole(7).x, y: 6 }, ohms: 1000 },
        { id: 'r2', a: { x: tmr.pinHole(7).x, y: 7 }, b: { x: tmr.pinHole(6).x, y: 6 }, ohms: 1000 },
        { id: 'rled', a: { x: tmr.pinHole(3).x, y: 14 }, b: { x: 20, y: 14 }, ohms: 470 },
      ],
      capacitors: [
        { id: 'c1', a: { x: tmr.pinHole(2).x, y: 15 }, b: { x: RAIL_X[8], y: 2.5 }, value: '1uF' },
      ],
      leds: [
        { id: 'led_fast', anode: { x: 20, y: 15 }, cathode: { x: RAIL_X[16], y: 2.5 } },
      ],
    })

    const sim = new EventSimulator()
    sim.loadNetlist(nl)
    sim.advanceTo(1000)

    const outNet = nl.ics[0].pinToNet[3]!
    const sampled: string[] = []
    // Advance 30ms with 250µs sub-frame sampling (~8 samples per 2.08ms period)
    sim.advanceTo(30_001_000, 10_000, {
      intervalNs: 250_000,
      onSample: (_t, states) => sampled.push(states.get(outNet) ?? 'Z'),
    })

    // LED should fuse into a steady lit glow across the 30ms frame (not randomly off!)
    expect(sim.getLedState('led_fast').status).toBe('lit')
    expect(sim.getLedState('led_fast').brightness).toBeGreaterThan(0.2)

    // Sub-frame sampler captured ~120 exact points with genuine HIGH/LOW transitions (~480 Hz)
    expect(sampled.length).toBeGreaterThan(80)
    let edges = 0
    for (let i = 1; i < sampled.length; i++) {
      if (sampled[i] !== sampled[i - 1]) edges++
    }
    expect(edges).toBeGreaterThan(20)
  })

  it('keeps the +5V rail valid when a chip output is wired straight to it, and names the shorted pin', () => {
    const b = board()
    const inv = new DipIC(IC_74LS04, 'inv') // pin 1 = 1A, pin 2 = 1Y
    inv.x = 10
    inv.y = 12
    const and = new DipIC(IC_74LS08, 'and')
    and.x = 30
    and.y = 12
    const nl = extractNetlist({
      boards: [b],
      wires: [
        ...powerWiresFor(inv),
        { pts: [and.pinHole(14), { x: RAIL_X[20], y: 1.5 }] },
        { pts: [and.pinHole(7), { x: RAIL_X[20], y: 2.5 }] },
        { pts: [{ x: inv.pinHole(1).x, y: 14 }, { x: RAIL_X[8], y: 1.5 }] }, // 1A = HIGH -> 1Y drives LOW
        { pts: [{ x: inv.pinHole(2).x, y: 14 }, { x: RAIL_X[9], y: 1.5 }] }, // 1Y wired to +5V: shorted output
      ],
      parts: [inv, and],
      powerSources: [
        { id: 'vcc', pos: VCC_HOLE, level: '1' },
        { id: 'gnd', pos: GND_HOLE, level: '0' },
      ],
    })
    const sim = new EventSimulator()
    sim.loadNetlist(nl)
    sim.advanceTo(1_000_000)

    expect(sim.getHoleState(holeKey('b1', RAIL_X[9], 1.5))).toBe('1')
    const diags = sim.getDiagnostics()
    expect(diags.some((d) => d.code === 'UNPOWERED_IC')).toBe(false)
    expect(diags.some((d) => d.code === 'COMBINATIONAL_LOOP')).toBe(false)
    const short = diags.find((d) => d.code === 'BUS_CONTENTION')
    expect(short?.icIds).toEqual(['inv'])
    expect(short?.message).toContain('inv pin 2')
  })

  it('reads floating 74LS inputs as HIGH (with a warning) and lets a 74LS output drive an LED directly', () => {
    const b = board()
    const inv = new DipIC(IC_74LS04, 'inv') // 1A pin 1 floating; 2A pin 3 tied LOW -> 2Y pin 4 HIGH
    inv.x = 10
    inv.y = 12
    const nl = extractNetlist({
      boards: [b],
      wires: [...powerWiresFor(inv), { pts: [{ x: inv.pinHole(3).x, y: 14 }, { x: RAIL_X[9], y: 2.5 }] }],
      parts: [inv],
      powerSources: [
        { id: 'vcc', pos: VCC_HOLE, level: '1' },
        { id: 'gnd', pos: GND_HOLE, level: '0' },
      ],
      leds: [{ id: 'led', anode: { x: inv.pinHole(4).x, y: 14 }, cathode: { x: RAIL_X[12], y: 2.5 } }],
    })
    const sim = new EventSimulator()
    sim.loadNetlist(nl)
    sim.advanceTo(1_000)

    expect(sim.getHoleState(holeKey('b1', inv.pinHole(2).x, inv.pinHole(2).y))).toBe('0') // NOT(floating HIGH)
    expect(sim.getDiagnostics().find((d) => d.code === 'FLOATING_INPUT')?.message).toContain('pin 1 (1A)')
    expect(sim.getLedState('led').status).toBe('lit') // ~20mA from the 74LS output, not burned
  })
})
