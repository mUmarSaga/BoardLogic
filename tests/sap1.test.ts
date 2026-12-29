import { describe, expect, it } from 'vitest'
import { buildSap1Preset, DEFAULT_SAP1_PROGRAM } from '../src/utils/sap1Preset'
import { extractNetlist, type ResistorInput } from '../src/engine/NetlistExtractor'
import { EventSimulator } from '../src/engine/EventSimulator'
import { potPins } from '../src/parts/BoardComponents'
import type { State74LS173 } from '../src/ics/74LS173'

function runSap1(program: readonly number[], secondsToRun = 30) {
  const state = buildSap1Preset(program)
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
  sim.advanceTo(1_000)

  // Step in 50ms chunks up to `secondsToRun` seconds
  const stepNs = 50_000_000
  const steps = Math.round((secondsToRun * 1e9) / stepNs)
  for (let i = 0; i < steps; i++) {
    sim.advanceTo(sim.currentTimeNs + stepNs, 4000)
  }

  const readReg8 = (hiId: string, loId: string): number => {
    const hi = sim.getICState<State74LS173>(hiId)?.bits ?? [false, false, false, false]
    const lo = sim.getICState<State74LS173>(loId)?.bits ?? [false, false, false, false]
    let val = 0
    for (let i = 0; i < 4; i++) {
      if (lo[i]) val |= 1 << i
      if (hi[i]) val |= 1 << (i + 4)
    }
    return val
  }

  return { state, nl, sim, snap: sim.getSnapshot(), readReg8 }
}

describe('Ben Eater SAP-1 8-Bit Breadboard Computer', () => {
  it('executes LDA 14; ADD 15; OUT; HLT -> Output = 42 with zero shorts or bus contention', () => {
    const { snap, readReg8, sim } = runSap1(DEFAULT_SAP1_PROGRAM, 20)

    const errors = snap.diagnostics.filter((d) => d.severity === 'error')
    const unpowered = snap.diagnostics.filter((d) => d.code === 'UNPOWERED_IC')
    expect(errors).toEqual([])
    expect(unpowered).toEqual([])

    expect(readReg8('SAP1-REG-A-HI', 'SAP1-REG-A-LO')).toBe(42)
    expect(readReg8('SAP1-REG-B-HI', 'SAP1-REG-B-LO')).toBe(28)
    expect(readReg8('SAP1-OUT-HI', 'SAP1-OUT-LO')).toBe(42)

    // Verify Output LEDs match binary 42 = 00101010 (bits 1, 3, 5 lit)
    for (let bit = 0; bit < 8; bit++) {
      const expected = ((42 >> bit) & 1) === 1 ? 'lit' : 'off'
      expect(sim.getLedState(`led-out-${bit}`).status).toBe(expected)
    }
  })

  it('supports SUB and Zero Flag (JZ conditional jump)', () => {
    // 0: LDA 14 (10)
    // 1: SUB 15 (10) -> A = 0, ZF = 1
    // 2: JZ 5        -> jumps to 5 because ZF = 1!
    // 3: LDI 9       (skipped!)
    // 4: HLT         (skipped!)
    // 5: LDI 7       -> A = 7
    // 6: OUT         -> Output = 7
    // 7: HLT
    const prog = [
      0x1e, 0x3f, 0x85, 0x59,
      0xf0, 0x57, 0xe0, 0xf0,
      0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 10,   10,
    ]
    const { readReg8, sim } = runSap1(prog, 25)
    expect(readReg8('SAP1-OUT-HI', 'SAP1-OUT-LO')).toBe(7)
    const flags = sim.getICState<State74LS173>('SAP1-FLAGS')!.bits
    expect(flags[1]).toBe(true) // ZF = 1
  })
})
