import { describe, expect, it } from 'vitest'
import { boardBounds, holeAt, RAIL_X, snapBoard, type Board } from '../src/ui/Breadboard'
import { extractNetlist } from '../src/engine/NetlistExtractor'
import { deserializeCircuit, serializeCircuit } from '../src/utils/circuitIO'

describe('Standalone Rotatable Bus / Power Rail Strips', () => {
  it('connects all 50 holes along each vertical (90°) bus strip independently', () => {
    const bus: Board = { id: 'bus1', x: 66, y: 0, topRail: true, bottomRail: false, kind: 'rail', rotation: 90 }
    expect(boardBounds(bus)).toEqual({ left: 66, right: 70, top: 0, bottom: 66 })

    const topA = holeAt({ x: 67.5, y: RAIL_X[0] }, [bus])
    const botA = holeAt({ x: 67.5, y: RAIL_X[49] }, [bus])
    const topB = holeAt({ x: 68.5, y: RAIL_X[0] }, [bus])
    expect(topA).not.toBeNull()
    expect(botA).not.toBeNull()
    expect(topB).not.toBeNull()

    const nl = extractNetlist({ boards: [bus], wires: [], parts: [] })
    expect(nl.holeToNet.get(topA!.key)).toBe(nl.holeToNet.get(botA!.key))
    expect(nl.holeToNet.get(topA!.key)).not.toBe(nl.holeToNet.get(topB!.key))
  })

  it('magnetically snaps vertical bus strips flush beside a breadboard and beside each other', () => {
    const main: Board = { id: 'b1', x: 0, y: 0, topRail: true, bottomRail: true }
    const snapped1 = snapBoard({ x: 67, y: 1 }, { topRail: true, bottomRail: false, kind: 'rail', rotation: 90 }, [main])
    expect(snapped1.pos).toEqual({ x: 66, y: 0 })

    const bus1: Board = { id: 'bus1', x: 66, y: 0, topRail: true, bottomRail: false, kind: 'rail', rotation: 90 }
    const snapped2 = snapBoard({ x: 71, y: 1 }, { topRail: true, bottomRail: false, kind: 'rail', rotation: 90 }, [main, bus1])
    expect(snapped2.pos).toEqual({ x: 70, y: 0 })
  })

  it('preserves kind and 90° rotation across JSON save/load', () => {
    const bus: Board = { id: 'bus1', x: 66, y: 0, topRail: true, bottomRail: false, kind: 'rail', rotation: 90 }
    const json = serializeCircuit({
      boards: [bus],
      wires: [],
      parts: [],
      powerPins: [],
      resistors: [],
      capacitors: [],
      pots: [],
      slideSwitches: [],
      leds: [],
    })
    const { state } = deserializeCircuit(json)
    expect(state.boards[0].kind).toBe('rail')
    expect(state.boards[0].rotation).toBe(90)
  })
})
