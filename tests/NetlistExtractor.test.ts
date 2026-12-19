import { describe, expect, it } from 'vitest'
import { extractNetlist } from '../src/engine/NetlistExtractor'
import { DipSwitch } from '../src/parts/DipSwitch'
import { DipIC } from '../src/parts/DipIC'
import { IC_74LS04 } from '../src/ics/74LS04'
import { BOARD_H, RAIL_X, holeKey, type Board } from '../src/ui/Breadboard'

const board = (id: string, x = 0, y = 0, topRail = true, bottomRail = true): Board => ({
  id,
  x,
  y,
  topRail,
  bottomRail,
})

describe('NetlistExtractor', () => {
  it('merges 5-hole vertical tie-strips and isolates across the ravine', () => {
    const b = board('b1')
    const nl = extractNetlist({ boards: [b], wires: [], parts: [] })

    // Column 0 (x=2): rows a..e are y=5..9; rows f..j are y=12..16.
    const topA = nl.holeToNet.get(holeKey('b1', 2, 5))
    const topE = nl.holeToNet.get(holeKey('b1', 2, 9))
    const botF = nl.holeToNet.get(holeKey('b1', 2, 12))
    const botJ = nl.holeToNet.get(holeKey('b1', 2, 16))

    expect(topA).toBeDefined()
    expect(topA).toBe(topE)
    expect(botF).toBeDefined()
    expect(botF).toBe(botJ)
    expect(topA).not.toBe(botF)
  })

  it('treats active 50-hole power rails as one continuous strip and excludes removed rails', () => {
    const b1 = board('b1', 0, 0, true, false)
    const nl = extractNetlist({ boards: [b1], wires: [], parts: [] })

    const firstTopPlus = nl.holeToNet.get(holeKey('b1', RAIL_X[0], 1.5))
    const lastTopPlus = nl.holeToNet.get(holeKey('b1', RAIL_X[RAIL_X.length - 1], 1.5))
    const topMinus = nl.holeToNet.get(holeKey('b1', RAIL_X[0], 2.5))

    expect(firstTopPlus).toBeDefined()
    expect(firstTopPlus).toBe(lastTopPlus)
    expect(firstTopPlus).not.toBe(topMinus)

    // Bottom rail was removed -> holes should not exist in netlist.
    expect(nl.holeToNet.get(holeKey('b1', RAIL_X[0], 19.5))).toBeUndefined()
  })

  it('merges nets across multiple boards via jumper wires and stays invariant when moved', () => {
    const b1 = board('b1', 0, 0)
    const b2 = board('b2', 0, BOARD_H)
    const nl1 = extractNetlist({
      boards: [b1, b2],
      wires: [{ pts: [{ x: 2, y: 5 }, { x: 2, y: BOARD_H + 5 }] }],
      parts: [],
    })
    expect(nl1.holeToNet.get(holeKey('b1', 2, 5))).toBe(nl1.holeToNet.get(holeKey('b2', 2, 5)))

    // Move b2 far away along with its wire endpoint -> canonical hole keys still match.
    const b2Moved = board('b2', 100, 80)
    const nl2 = extractNetlist({
      boards: [b1, b2Moved],
      wires: [{ pts: [{ x: 2, y: 5 }, { x: 102, y: 85 }] }],
      parts: [],
    })
    expect(nl2.holeToNet.get(holeKey('b1', 2, 5))).toBe(nl2.holeToNet.get(holeKey('b2', 2, 5)))
  })

  it('merges closed DipSwitch contacts and isolates open contacts', () => {
    const b = board('b1')
    const sw = new DipSwitch(2)
    sw.x = 5
    sw.y = 12
    sw.on[0] = true // closes pin 1 (5,12) <-> pin 4 (5,9)
    sw.on[1] = false // open pin 2 (6,12) <-> pin 3 (6,9)

    const nl = extractNetlist({ boards: [b], wires: [], parts: [sw] })
    expect(nl.holeToNet.get(holeKey('b1', 5, 12))).toBe(nl.holeToNet.get(holeKey('b1', 5, 9)))
    expect(nl.holeToNet.get(holeKey('b1', 6, 12))).not.toBe(nl.holeToNet.get(holeKey('b1', 6, 9)))
  })

  it('detects direct VCC-to-GND short circuits and LED overcurrent', () => {
    const b = board('b1')
    const nlShort = extractNetlist({
      boards: [b],
      wires: [{ pts: [{ x: RAIL_X[0], y: 1.5 }, { x: RAIL_X[0], y: 2.5 }] }],
      parts: [],
      powerSources: [
        { id: 'vcc', pos: { x: RAIL_X[1], y: 1.5 }, level: '1' },
        { id: 'gnd', pos: { x: RAIL_X[1], y: 2.5 }, level: '0' },
      ],
    })
    expect(nlShort.diagnostics.some((d) => d.code === 'SHORT_VCC_GND')).toBe(true)

    const nlLed = extractNetlist({
      boards: [b],
      wires: [],
      parts: [],
      powerSources: [
        { id: 'vcc', pos: { x: RAIL_X[0], y: 1.5 }, level: '1' },
        { id: 'gnd', pos: { x: RAIL_X[0], y: 2.5 }, level: '0' },
      ],
      leds: [{ id: 'led1', anode: { x: RAIL_X[2], y: 1.5 }, cathode: { x: RAIL_X[2], y: 2.5 } }],
    })
    expect(nlLed.diagnostics.some((d) => d.code === 'LED_OVERCURRENT')).toBe(true)
  })

  it('automatically detects DipIC instances inside parts[] and warns on missing power pins', () => {
    const b = board('b1')
    const ic = new DipIC(IC_74LS04, 'u1')
    ic.x = 10
    ic.y = 12

    const nl = extractNetlist({ boards: [b], wires: [], parts: [ic] })
    expect(nl.ics).toHaveLength(1)
    expect(nl.ics[0].instanceId).toBe('u1')
    expect(nl.diagnostics.filter((d) => d.code === 'UNCONNECTED_POWER_PIN')).toHaveLength(2)
  })
})
