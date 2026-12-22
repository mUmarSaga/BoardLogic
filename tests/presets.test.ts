import { describe, expect, it } from 'vitest'
import { CIRCUIT_PRESETS } from '../src/utils/presets'
import { extractNetlist } from '../src/engine/NetlistExtractor'
import { EventSimulator } from '../src/engine/EventSimulator'
import { potPins } from '../src/parts/BoardComponents'
import type { ResistorInput } from '../src/engine/NetlistExtractor'
import type { DipIC } from '../src/parts/DipIC'

function simulatePreset(id: string) {
  const preset = CIRCUIT_PRESETS.find((p) => p.id === id)
  if (!preset) throw new Error(`Missing preset ${id}`)
  const state = preset.build()

  const resistors: ResistorInput[] = [
    ...state.resistors.map((r) => ({ id: r.id, a: r.a, b: r.b, ohms: r.ohms })),
    ...state.pots.flatMap((pot) => {
      const [pinA, pinW, pinB] = potPins(pot.pos)
      const rAW = Math.max(10, Math.round(pot.maxOhms * pot.wiper))
      const rWB = Math.max(10, Math.round(pot.maxOhms * (1 - pot.wiper)))
      return [
        { id: `${pot.id}:aw`, a: pinA, b: pinW, ohms: rAW },
        { id: `${pot.id}:wb`, a: pinW, b: pinB, ohms: rWB },
      ]
    }),
  ]

  const nl = extractNetlist({
    boards: state.boards,
    wires: state.wires,
    parts: state.parts,
    powerSources: state.powerPins.map((p) => ({ id: p.id, pos: p.pos, level: p.level })),
    resistors,
    leds: state.leds.map((l) => ({ id: l.id, anode: l.anode, cathode: l.cathode })),
    capacitors: state.capacitors.map((c) => ({ id: c.id, a: c.a, b: c.b, value: c.value })),
  })

  const sim = new EventSimulator()
  sim.loadNetlist(nl)
  sim.advanceTo(1_000) // Initial settle (matches App.tsx live loop)
  const snap = sim.getSnapshot()
  return { state, nl, sim, snap }
}

describe('Demo Circuit Presets', () => {
  it('extracts and simulates every preset with zero errors or unpowered ICs', () => {
    for (const preset of CIRCUIT_PRESETS) {
      const { snap } = simulatePreset(preset.id)
      const errors = snap.diagnostics.filter((d) => d.severity === 'error')
      const unpowered = snap.diagnostics.filter((d) => d.code === 'UNPOWERED_IC')
      expect(errors, `Preset "${preset.id}" had errors`).toEqual([])
      expect(unpowered, `Preset "${preset.id}" had unpowered ICs`).toEqual([])
    }
  })

  it('74LS Logic Gates preset drives AND=lit, XOR=off, NAND=off when A=1, B=1', () => {
    const { sim } = simulatePreset('logic-gates')
    expect(sim.getLedState('led-and').status).toBe('lit')
    expect(sim.getLedState('led-xor').status).toBe('off')
    expect(sim.getLedState('led-nand').status).toBe('off')
  })

  it('555 Astable Clock preset schedules oscillation via real RC timing', () => {
    const { sim } = simulatePreset('555-clock')
    const rc = sim.getRCTiming('NE555-clock')
    expect(rc).toBeDefined()
    expect(rc!.frequencyHz).toBeGreaterThan(0.5)
    expect(rc!.frequencyHz).toBeLessThan(5)
    expect(sim.pendingEventCount).toBeGreaterThan(0)

    const before = sim.getLedState('led-clk').status
    sim.advanceTo(sim.currentTimeNs + rc!.tHighNs + 10_000)
    const after = sim.getLedState('led-clk').status
    expect(after).not.toBe(before)
  })

  it('4-Bit Binary Counter preset increments 74LS161 on NE555 clock edges', () => {
    const { sim, state } = simulatePreset('4bit-counter')
    const counter = state.parts.find((p): p is DipIC => 'def' in p && (p as DipIC).def.id === '74LS161')!
    const initial = (sim.getICState(counter.instanceId) as { count: number }).count
    // Advance 3 seconds so multiple rising clock edges increment the counter
    sim.advanceTo(sim.currentTimeNs + 3_000_000_000)
    const after = (sim.getICState(counter.instanceId) as { count: number }).count
    expect(after).toBeGreaterThan(initial)
  })
})
