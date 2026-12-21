import { describe, expect, it } from 'vitest'
import { extractNetlist } from '../src/engine/NetlistExtractor'
import { buildSchematicLayout } from '../src/engine/SchematicLayout'
import { DipIC } from '../src/parts/DipIC'
import { IC_74LS04 } from '../src/ics/74LS04'
import { IC_74LS08 } from '../src/ics/74LS08'
import { RAIL_X, type Board } from '../src/ui/Breadboard'

const board = (): Board => ({ id: 'b1', x: 0, y: 0, topRail: true, bottomRail: true })

describe('SchematicLayout (Breadboard -> Kahn Layered Schematic)', () => {
  it('lays out Power -> 74LS04 -> 74LS08 -> LED left-to-right by Kahn topological rank', () => {
    const b = board()
    const uNot = new DipIC(IC_74LS04, 'u1')
    uNot.x = 6
    uNot.y = 12
    const uAnd = new DipIC(IC_74LS08, 'u2')
    uAnd.x = 20
    uAnd.y = 12

    const nl = extractNetlist({
      boards: [b],
      wires: [
        // Power both ICs
        { pts: [uNot.pinHole(14), { x: RAIL_X[2], y: 2.5 }] },
        { pts: [uNot.pinHole(7), { x: RAIL_X[2], y: 1.5 }] },
        { pts: [uAnd.pinHole(14), { x: RAIL_X[4], y: 2.5 }] },
        { pts: [uAnd.pinHole(7), { x: RAIL_X[4], y: 1.5 }] },
        // Signal chain: +5V -> uNot(1A) -> uNot(1Y) -> uAnd(1A) -> uAnd(1Y) -> LED
        { pts: [{ x: uNot.pinHole(1).x, y: 13 }, { x: RAIL_X[6], y: 2.5 }] },
        { pts: [{ x: uNot.pinHole(2).x, y: 13 }, { x: uAnd.pinHole(1).x, y: 13 }] },
        { pts: [{ x: uAnd.pinHole(2).x, y: 13 }, { x: RAIL_X[8], y: 2.5 }] },
      ],
      parts: [uNot, uAnd],
      powerSources: [
        { id: 'vcc', pos: { x: RAIL_X[0], y: 2.5 }, level: '1' },
        { id: 'gnd', pos: { x: RAIL_X[0], y: 1.5 }, level: '0' },
      ],
      leds: [
        { id: 'led1', anode: { x: uAnd.pinHole(3).x, y: 13 }, cathode: { x: RAIL_X[10], y: 1.5 } },
      ],
    })

    const schematic = buildSchematicLayout(nl)
    expect(schematic.hasCycle).toBe(false)

    const col = (id: string) => schematic.nodes.find((n) => n.id === id)?.column
    expect(col('pwr:VCC')).toBe(0)
    expect(col('ic:u1')).toBeGreaterThan(col('pwr:VCC')!)
    expect(col('ic:u2')).toBeGreaterThan(col('ic:u1')!)
    expect(col('led:led1')).toBeGreaterThan(col('ic:u2')!)
  })

  it('detects a feedback cycle when two ICs feed back into each other', () => {
    const b = board()
    const u1 = new DipIC(IC_74LS04, 'u1')
    u1.x = 6
    u1.y = 12
    const u2 = new DipIC(IC_74LS04, 'u2')
    u2.x = 20
    u2.y = 12

    const nl = extractNetlist({
      boards: [b],
      wires: [
        { pts: [{ x: u1.pinHole(2).x, y: 13 }, { x: u2.pinHole(1).x, y: 13 }] }, // u1 1Y -> u2 1A
        { pts: [{ x: u2.pinHole(2).x, y: 13 }, { x: u1.pinHole(1).x, y: 13 }] }, // u2 1Y -> u1 1A
      ],
      parts: [u1, u2],
    })

    const schematic = buildSchematicLayout(nl)
    expect(schematic.hasCycle).toBe(true)
    expect(schematic.cycleNodes).toContain('ic:u1')
    expect(schematic.cycleNodes).toContain('ic:u2')
  })
})
