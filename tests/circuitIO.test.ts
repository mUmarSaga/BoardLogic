import { describe, expect, it } from 'vitest'
import { deserializeCircuit, serializeCircuit, type CircuitState } from '../src/utils/circuitIO'
import { DipIC } from '../src/parts/DipIC'
import { DipSwitch } from '../src/parts/DipSwitch'
import { PushButton } from '../src/parts/PushButton'
import { SevenSegDisplay } from '../src/parts/SevenSegDisplay'
import { IC_AT28C16 } from '../src/ics/AT28C16'
import { IC_CY7C199 } from '../src/ics/CY7C199'
import { IC_74LS08 } from '../src/ics/74LS08'

describe('circuitIO (Export / Import)', () => {
  it('round-trips a full multi-board circuit including programmed EEPROM/SRAM bytes', () => {
    const rom = new DipIC(IC_AT28C16, 'rom-1')
    rom.x = 10
    rom.y = 13
    const romMem = new Uint8Array(2048).fill(0xff)
    romMem[0x000] = 0x7e
    romMem[0x123] = 0x42
    romMem[0x7ff] = 0x99
    rom.programmedState = { memory: romMem }

    const sram = new DipIC(IC_CY7C199, 'ram-1')
    sram.x = 30
    sram.y = 12
    const ramMem = new Uint8Array(32768)
    ramMem[0x5555] = 0xab
    sram.programmedState = { memory: ramMem }

    const gate = new DipIC(IC_74LS08, 'u-and')
    gate.x = 5
    gate.y = 30

    const sw = new DipSwitch(4)
    sw.x = 20
    sw.y = 30
    sw.on[1] = true
    sw.on[3] = true

    const btn = new PushButton()
    btn.x = 28
    btn.y = 30

    const segCC = new SevenSegDisplay('CC')
    segCC.x = 40
    segCC.y = 13

    const segCA = new SevenSegDisplay('CA')
    segCA.x = 48
    segCA.y = 13

    const original: CircuitState = {
      boards: [
        { id: 'b1', x: 0, y: 0, topRail: true, bottomRail: false },
        { id: 'b2', x: 0, y: 18, topRail: true, bottomRail: true },
      ],
      wires: [{ color: '#e53935', pts: [{ x: 4, y: 2.5 }, { x: 4, y: 5 }, { x: 10, y: 5 }] }],
      parts: [rom, sram, gate, sw, btn, segCC, segCA],
      powerPins: [
        { id: 'pwr1', pos: { x: 4, y: 2.5 }, level: '1' },
        { id: 'pwr2', pos: { x: 4, y: 1.5 }, level: '0' },
      ],
      resistors: [{ id: 'r1', a: { x: 12, y: 5 }, b: { x: 12, y: 8 }, ohms: 470 }],
      capacitors: [{ id: 'c1', a: { x: 15, y: 5 }, b: { x: 15, y: 1.5 }, value: '0.1uF' }],
      pots: [{ id: 'pot1', pos: { x: 25, y: 6 }, maxOhms: 1000000, wiper: 0.72 }],
      slideSwitches: [{ id: 'sw1', pos: { x: 35, y: 6 }, side: 'right' }],
      leds: [{ id: 'led1', anode: { x: 12, y: 9 }, cathode: { x: 12, y: 1.5 }, color: 'green' }],
    }

    const json = serializeCircuit(original)
    const { state, warnings } = deserializeCircuit(json)

    expect(warnings).toEqual([])
    expect(state.boards).toEqual(original.boards)
    expect(state.wires).toEqual(original.wires)
    expect(state.powerPins).toEqual(original.powerPins)
    expect(state.resistors).toEqual(original.resistors)
    expect(state.capacitors).toEqual(original.capacitors)
    expect(state.pots).toEqual(original.pots)
    expect(state.slideSwitches).toEqual(original.slideSwitches)
    expect(state.leds).toEqual(original.leds)
    expect(state.parts).toHaveLength(7)

    const loadedRom = state.parts[0] as DipIC
    expect(loadedRom).toBeInstanceOf(DipIC)
    expect(loadedRom.def.id).toBe('AT28C16')
    const loadedRomMem = (loadedRom.programmedState as { memory: Uint8Array }).memory
    expect(loadedRomMem[0x000]).toBe(0x7e)
    expect(loadedRomMem[0x123]).toBe(0x42)
    expect(loadedRomMem[0x7ff]).toBe(0x99)
    expect(loadedRomMem[0x001]).toBe(0xff)

    const loadedRam = state.parts[1] as DipIC
    const loadedRamMem = (loadedRam.programmedState as { memory: Uint8Array }).memory
    expect(loadedRamMem[0x5555]).toBe(0xab)
    expect(loadedRamMem[0x0000]).toBe(0x00)

    const loadedSw = state.parts[3] as DipSwitch
    expect(loadedSw).toBeInstanceOf(DipSwitch)
    expect(loadedSw.on).toEqual([false, true, false, true])

    expect(state.parts[4]).toBeInstanceOf(PushButton)
    expect((state.parts[5] as SevenSegDisplay).kind).toBe('CC')
    expect((state.parts[6] as SevenSegDisplay).kind).toBe('CA')
  })

  it('rejects invalid or non-BoardLogic JSON cleanly', () => {
    expect(() => deserializeCircuit('not json')).toThrow(/Invalid JSON/)
    expect(() => deserializeCircuit(JSON.stringify({ format: 'other', version: 1 }))).toThrow(/Not a BoardLogic/)
    expect(() => deserializeCircuit(JSON.stringify({ format: 'boardlogic', version: 99 }))).toThrow(/Unsupported/)
  })

  it('gives chips unique ids: duplicates in old files are renamed and new chips never reuse a loaded id', () => {
    const json = JSON.stringify({
      format: 'boardlogic', version: 1, boards: [], wires: [], powerPins: [], resistors: [], leds: [],
      parts: [
        { kind: 'ic', defId: '74LS08', instanceId: '74LS08-7', x: 5, y: 12 },
        { kind: 'ic', defId: '74LS08', instanceId: '74LS08-7', x: 20, y: 12 },
      ],
    })
    const ids = deserializeCircuit(json).state.parts.map((p) => (p as DipIC).instanceId)
    expect(new Set(ids).size).toBe(2)
    expect(ids).not.toContain(new DipIC(IC_74LS08).instanceId)
  })
})
