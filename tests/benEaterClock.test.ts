import { describe, expect, it } from 'vitest'
import { EventSimulator } from '../src/engine/EventSimulator'
import { extractNetlist } from '../src/engine/NetlistExtractor'
import { IC_NE555 } from '../src/ics/NE555'
import { DipIC } from '../src/parts/DipIC'
import { PushButton } from '../src/parts/PushButton'
import { RAIL_X, holeKey, type Board } from '../src/ui/Breadboard'

// Ben Eater clock module on one board: astable 555 (1k, 1k + 100k pot, 1µF) and monostable 555
// (100k, 1µF, push button on TRIG with 1k pull-up). Top rails: + at y=1.5, − at y=2.5.
const VCC = (i: number) => ({ x: RAIL_X[i], y: 1.5 })
const GND = (i: number) => ({ x: RAIL_X[i], y: 2.5 })
const at = (x: number, y: number) => ({ x, y })

const astable = new DipIC(IC_NE555, 'astable') // pins 8,7,6,5 = cols 5..8 top; 1,2,3,4 = cols 5..8 bottom
astable.x = 5
astable.y = 12
const mono = new DipIC(IC_NE555, 'mono') // cols 30..33
mono.x = 30
mono.y = 12
const button = new PushButton() // left column 40 (pins 1,4), right column 41 (pins 2,3); press joins them
button.x = 40
button.y = 12

function netlist() {
  return extractNetlist({
    boards: [{ id: 'b1', x: 0, y: 0, topRail: true, bottomRail: true } satisfies Board],
    parts: [astable, mono, button],
    powerSources: [
      { id: 'vcc', pos: VCC(0), level: '1' },
      { id: 'gnd', pos: GND(0), level: '0' },
    ],
    wires: [
      // Astable: power, RESET̅ high, TRIG <-> THRES, pot end B -> THRES
      { pts: [at(5, 5), VCC(1)] },
      { pts: [at(5, 16), GND(1)] },
      { pts: [at(8, 15), VCC(2)] },
      { pts: [at(6, 14), at(7, 5)] },
      { pts: [at(22, 5), at(7, 6)] },
      // Monostable: power, RESET̅ high, DISCH <-> THRES, button between TRIG and GND
      { pts: [at(30, 5), VCC(20)] },
      { pts: [at(30, 16), GND(20)] },
      { pts: [at(33, 15), VCC(21)] },
      { pts: [at(31, 6), at(32, 6)] },
      { pts: [at(40, 14), at(31, 15)] },
      { pts: [at(41, 6), GND(30)] },
    ],
    resistors: [
      { id: 'r1', a: VCC(3), b: at(6, 6), ohms: 1000 },
      { id: 'r2', a: at(6, 7), b: at(20, 5), ohms: 1000 },
      { id: 'pot_aw', a: at(20, 6), b: at(21, 5), ohms: 30_000 }, // 100k pot, both halves in series
      { id: 'pot_wb', a: at(21, 6), b: at(22, 6), ohms: 70_000 },
      { id: 'r-mono', a: VCC(22), b: at(31, 7), ohms: 100_000 },
      { id: 'r-pullup', a: VCC(23), b: at(31, 16), ohms: 1000 },
    ],
    capacitors: [
      { id: 'c-astable', a: at(7, 7), b: GND(3), value: '1uF' },
      { id: 'c-mono', a: at(32, 7), b: GND(22), value: '1uF' },
    ],
  })
}

const MS = 1_000_000

describe("Ben Eater clock module (astable + monostable NE555)", () => {
  it('runs the astable through a 3-resistor chain and keeps its phase while the button reloads the circuit', () => {
    const sim = new EventSimulator()
    const load = () => sim.loadNetlist(netlist())
    load()
    const astableOut = () => sim.getHoleState(holeKey('b1', 7, 15))
    const monoOut = () => sim.getHoleState(holeKey('b1', 32, 15))

    // R1 = 1k, R2 = 1k + 30k + 70k = 101k, C = 1µF
    expect(sim.getRCTiming('astable')!.tLowNs).toBeCloseTo(Math.LN2 * 101_000 * 1e-6 * 1e9, -4)
    expect(sim.getRCTiming('astable')!.tHighNs).toBeCloseTo(Math.LN2 * 102_000 * 1e-6 * 1e9, -4)
    expect(sim.getRCTiming('mono')!.mode).toBe('monostable')

    sim.advanceTo(5 * MS)
    expect(monoOut()).toBe('0')

    // Press at 5ms (each press/release rebuilds the netlist, like the app does)
    button.pressed = true
    load()
    sim.advanceTo(10 * MS)
    expect(monoOut()).toBe('1')
    button.pressed = false
    load()

    // Pulse = ln(3) * 100k * 1µF ≈ 109.9ms from the press
    sim.advanceTo(100 * MS)
    expect(monoOut()).toBe('1')
    sim.advanceTo(120 * MS)
    expect(monoOut()).toBe('0')

    // Astable never lost its phase: LOW until 70.0ms, HIGH until 70.0 + 70.7ms
    expect(astableOut()).toBe('1')
    sim.advanceTo(139 * MS)
    expect(astableOut()).toBe('1')
    sim.advanceTo(142 * MS)
    expect(astableOut()).toBe('0')

    expect(sim.getDiagnostics().filter((d) => d.severity === 'error')).toEqual([])
  })

  it('warns when a monostable 555 has no timing resistor', () => {
    const nl = netlist()
    const sim = new EventSimulator()
    sim.loadNetlist({ ...nl, resistors: nl.resistors.filter((r) => r.id !== 'r-mono') })
    expect(sim.getDiagnostics().some((d) => d.code === 'TIMER_NO_RC' && d.icIds?.includes('mono'))).toBe(true)
  })
})
