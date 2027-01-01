import { DisjointSet } from '../dsa/DisjointSet'
import { Queue } from '../dsa/Queue'
import {
  BOTTOM_RAILS,
  COLS,
  RAIL_X,
  TOP_RAILS,
  colX,
  holeAt,
  holeKey,
  rowY,
  type Board,
  type Pt,
} from '../ui/Breadboard'
import type { DipPart } from '../parts/DipPart'
import type { AnyICDef, LogicLevel } from '../ics/types'

export type NetId = string

export interface WireInput {
  readonly pts: readonly Pt[]
  readonly color?: string
}

export interface PowerSourceInput {
  readonly id: string
  /** World point plugged into a breadboard hole. */
  readonly pos: Pt
  /** Strong logic level supplied ('1' for +5V, '0' for GND). */
  readonly level: '0' | '1'
}

export interface ResistorInput {
  readonly id: string
  readonly a: Pt
  readonly b: Pt
  readonly ohms: number
}

export interface LedInput {
  readonly id: string
  readonly anode: Pt
  readonly cathode: Pt
}

export interface CapacitorInput {
  readonly id: string
  readonly a: Pt
  readonly b: Pt
  readonly value: string
}

/** Minimal interface implemented by any placed IC (satisfied by DipIC and headless test mocks). */
export interface ICInstanceLike {
  readonly instanceId: string
  readonly def: AnyICDef
  readonly programmedState?: unknown
  pinHole(pin: number): Pt
}

export interface NetlistInput {
  readonly boards: readonly Board[]
  readonly wires: readonly WireInput[]
  readonly parts: readonly DipPart[]
  readonly ics?: readonly ICInstanceLike[]
  readonly powerSources?: readonly PowerSourceInput[]
  readonly resistors?: readonly ResistorInput[]
  readonly leds?: readonly LedInput[]
  readonly capacitors?: readonly CapacitorInput[]
}

export interface ExtractedIC {
  readonly instanceId: string
  readonly def: AnyICDef
  readonly initialState?: unknown
  /** 1-based physical pin number -> NetId (or undefined if not seated on a valid hole). */
  readonly pinToNet: Readonly<Record<number, NetId | undefined>>
}

export interface ExtractedPowerSource {
  readonly id: string
  readonly netId: NetId
  readonly level: '0' | '1'
}

export interface ExtractedResistor {
  readonly id: string
  readonly netA: NetId
  readonly netB: NetId
  readonly ohms: number
}

export interface ExtractedLed {
  readonly id: string
  readonly anodeNet: NetId
  readonly cathodeNet: NetId
}

export interface ExtractedCapacitor {
  readonly id: string
  readonly netA: NetId
  readonly netB: NetId
  readonly value: string
}

export type DiagnosticCode =
  | 'SHORT_VCC_GND'
  | 'BUS_CONTENTION'
  | 'UNPOWERED_IC'
  | 'UNCONNECTED_POWER_PIN'
  | 'LED_OVERCURRENT'
  | 'COMBINATIONAL_LOOP'
  | 'TIMER_NO_RC'
  | 'FLOATING_INPUT'

export interface Diagnostic {
  readonly code: DiagnosticCode
  readonly severity: 'error' | 'warning'
  readonly message: string
  readonly netIds?: readonly NetId[]
  readonly icIds?: readonly string[]
  readonly componentId?: string
}

export interface Netlist {
  readonly holeToNet: ReadonlyMap<string, NetId>
  readonly netToHoles: ReadonlyMap<NetId, readonly string[]>
  readonly ics: readonly ExtractedIC[]
  readonly powerSources: readonly ExtractedPowerSource[]
  readonly resistors: readonly ExtractedResistor[]
  readonly leds: readonly ExtractedLed[]
  readonly capacitors: readonly ExtractedCapacitor[]
  readonly diagnostics: readonly Diagnostic[]
}

/**
 * Type guard identifying placed IC instances without requiring React/DipIC imports at runtime.
 */
function isICLike(part: DipPart): part is DipPart & ICInstanceLike {
  return (
    typeof (part as Partial<ICInstanceLike>).instanceId === 'string' &&
    typeof (part as Partial<ICInstanceLike>).def === 'object' &&
    (part as Partial<ICInstanceLike>).def !== null
  )
}

/**
 * Extract a unified electrical Netlist from physical breadboards, jumper wires,
 * DIP parts (including closed switches), ICs, power sources, resistors, and LEDs.
 *
 * Uses DisjointSet (Union-Find) keyed by board-local coordinates `${boardId}:${localX}:${localY}`,
 * so moving or snapping boards never changes electrical connectivity.
 */
export function extractNetlist(input: NetlistInput): Netlist {
  const { boards, wires, parts, powerSources = [], resistors = [], leds = [], capacitors = [] } = input
  const dsu = new DisjointSet<string>()

  // 1. Union internal breadboard metal strips.
  for (const board of boards) {
    // Standalone rotatable power/bus rail strip (2 continuous 50-hole strips, horizontal or vertical)
    if (board.kind === 'rail') {
      if (board.rotation === 90) {
        for (const rx of [1.5, 2.5]) {
          const anchor = holeKey(board.id, rx, RAIL_X[0])
          dsu.makeSet(anchor)
          for (let i = 1; i < RAIL_X.length; i++) {
            dsu.union(anchor, holeKey(board.id, rx, RAIL_X[i]))
          }
        }
      } else {
        for (const ry of [1.5, 2.5]) {
          const anchor = holeKey(board.id, RAIL_X[0], ry)
          dsu.makeSet(anchor)
          for (let i = 1; i < RAIL_X.length; i++) {
            dsu.union(anchor, holeKey(board.id, RAIL_X[i], ry))
          }
        }
      }
      continue
    }

    // Terminal strips: 5-hole vertical tie-strips a–e (rows 0..4) and f–j (rows 5..9).
    for (let c = 0; c < COLS; c++) {
      const x = colX(c)
      const topAnchor = holeKey(board.id, x, rowY(0))
      dsu.makeSet(topAnchor)
      for (let r = 1; r < 5; r++) {
        dsu.union(topAnchor, holeKey(board.id, x, rowY(r)))
      }

      const botAnchor = holeKey(board.id, x, rowY(5))
      dsu.makeSet(botAnchor)
      for (let r = 6; r < 10; r++) {
        dsu.union(botAnchor, holeKey(board.id, x, rowY(r)))
      }
    }

    // Continuous 50-hole power rail rows (only for rails that have not been removed).
    if (board.topRail) {
      for (const rail of TOP_RAILS) {
        const anchor = holeKey(board.id, RAIL_X[0], rail.y)
        dsu.makeSet(anchor)
        for (let i = 1; i < RAIL_X.length; i++) {
          dsu.union(anchor, holeKey(board.id, RAIL_X[i], rail.y))
        }
      }
    }

    if (board.bottomRail) {
      for (const rail of BOTTOM_RAILS) {
        const anchor = holeKey(board.id, RAIL_X[0], rail.y)
        dsu.makeSet(anchor)
        for (let i = 1; i < RAIL_X.length; i++) {
          dsu.union(anchor, holeKey(board.id, RAIL_X[i], rail.y))
        }
      }
    }
  }

  // 2. Union jumper wire endpoints.
  for (const wire of wires) {
    if (wire.pts.length < 2) continue
    const start = holeAt(wire.pts[0], boards as Board[])
    const end = holeAt(wire.pts[wire.pts.length - 1], boards as Board[])
    if (start && end) {
      dsu.union(start.key, end.key)
    }
  }

  // 3. Union closed internal contacts on DIP parts (e.g. DIP switches, push buttons).
  for (const part of parts) {
    for (const [pinA, pinB] of part.shorts()) {
      const hitA = holeAt(part.pinHole(pinA), boards as Board[])
      const hitB = holeAt(part.pinHole(pinB), boards as Board[])
      if (hitA && hitB) {
        dsu.union(hitA.key, hitB.key)
      }
    }
  }

  // 4. Assign stable sequential NetIds ('n0', 'n1', ...) to each connected component.
  const holeToNet = new Map<string, NetId>()
  const netToHoles = new Map<NetId, string[]>()
  let netSeq = 0

  for (const holes of dsu.groups().values()) {
    const netId: NetId = `n${netSeq++}`
    netToHoles.set(netId, holes)
    for (const h of holes) {
      holeToNet.set(h, netId)
    }
  }

  const netAt = (p: Pt): NetId | undefined => {
    const hit = holeAt(p, boards as Board[])
    return hit ? holeToNet.get(hit.key) : undefined
  }

  // 5. Bind IC instances (supports both explicit `input.ics` and `DipIC` instances inside `input.parts`).
  const icList: ICInstanceLike[] = [...(input.ics ?? [])]
  const seenIcIds = new Set(icList.map((ic) => ic.instanceId))
  for (const part of parts) {
    if (isICLike(part) && !seenIcIds.has(part.instanceId)) {
      icList.push(part)
      seenIcIds.add(part.instanceId)
    }
  }

  const ics: ExtractedIC[] = icList.map((ic) => {
    const pinToNet: Record<number, NetId | undefined> = {}
    for (const pinDef of ic.def.pins) {
      pinToNet[pinDef.pin] = netAt(ic.pinHole(pinDef.pin))
    }
    return {
      instanceId: ic.instanceId,
      def: ic.def,
      initialState: ic.programmedState,
      pinToNet,
    }
  })

  // 6. Bind fixed power sources.
  const extractedPower: ExtractedPowerSource[] = []
  const netPowerLevels = new Map<NetId, Set<'0' | '1'>>()
  for (const ps of powerSources) {
    const netId = netAt(ps.pos)
    if (!netId) continue
    extractedPower.push({ id: ps.id, netId, level: ps.level })
    let levels = netPowerLevels.get(netId)
    if (!levels) {
      levels = new Set()
      netPowerLevels.set(netId, levels)
    }
    levels.add(ps.level)
  }

  // 7. Bind 2-terminal passive resistors (kept as edges, NOT unioned).
  const extractedResistors: ExtractedResistor[] = []
  for (const r of resistors) {
    const netA = netAt(r.a)
    const netB = netAt(r.b)
    if (netA && netB) {
      extractedResistors.push({ id: r.id, netA, netB, ohms: r.ohms })
    }
  }

  // 8. Bind LEDs and Capacitors (capacitors are DC open-circuit, never unioned).
  const extractedLeds: ExtractedLed[] = []
  for (const led of leds) {
    const anodeNet = netAt(led.anode)
    const cathodeNet = netAt(led.cathode)
    if (anodeNet && cathodeNet) {
      extractedLeds.push({ id: led.id, anodeNet, cathodeNet })
    }
  }

  const extractedCapacitors: ExtractedCapacitor[] = []
  for (const cap of capacitors) {
    const netA = netAt(cap.a)
    const netB = netAt(cap.b)
    if (netA && netB) {
      extractedCapacitors.push({ id: cap.id, netA, netB, value: cap.value })
    }
  }

  // 9. Static structural diagnostics.
  const diagnostics: Diagnostic[] = []

  // Detect direct VCC-to-GND short circuits.
  for (const [netId, levels] of netPowerLevels) {
    if (levels.has('0') && levels.has('1')) {
      diagnostics.push({
        code: 'SHORT_VCC_GND',
        severity: 'error',
        message: `Direct VCC-to-GND short detected on net ${netId}.`,
        netIds: [netId],
      })
    }
  }

  // Warn about IC power pins not connected to any power source net.
  for (const ic of ics) {
    for (const pinDef of ic.def.pins) {
      if (pinDef.role !== 'VCC' && pinDef.role !== 'GND') continue
      const netId = ic.pinToNet[pinDef.pin]
      const expected: LogicLevel = pinDef.role === 'VCC' ? '1' : '0'
      const hasExpected = netId ? netPowerLevels.get(netId)?.has(expected) ?? false : false
      if (!netId || !hasExpected) {
        diagnostics.push({
          code: 'UNCONNECTED_POWER_PIN',
          severity: 'warning',
          message: `${ic.def.id} (${ic.instanceId}) ${pinDef.role} pin ${pinDef.pin} (${pinDef.label}) is not connected to ${pinDef.role === 'VCC' ? '+5V' : 'GND'}.`,
          icIds: [ic.instanceId],
          netIds: netId ? [netId] : undefined,
        })
      }
    }
  }

  // Check LEDs for a direct unresisted VCC-to-GND path via BFS over resistor edges.
  for (const led of extractedLeds) {
    const anodeHigh = netPowerLevels.get(led.anodeNet)?.has('1') ?? false
    const cathodeLow = netPowerLevels.get(led.cathodeNet)?.has('0') ?? false
    if (anodeHigh && cathodeLow && !hasResistorPathBetween(led.anodeNet, led.cathodeNet, extractedResistors)) {
      diagnostics.push({
        code: 'LED_OVERCURRENT',
        severity: 'warning',
        message: `LED ${led.id} is connected directly between +5V and GND without a series current-limiting resistor.`,
        componentId: led.id,
        netIds: [led.anodeNet, led.cathodeNet],
      })
    }
  }

  return {
    holeToNet,
    netToHoles,
    ics,
    powerSources: extractedPower,
    resistors: extractedResistors,
    leds: extractedLeds,
    capacitors: extractedCapacitors,
    diagnostics,
  }
}

/** BFS helper over resistor edges (uses custom Queue<T>) to detect a parallel resistor path. */
function hasResistorPathBetween(start: NetId, goal: NetId, resistors: readonly ExtractedResistor[]): boolean {
  if (resistors.length === 0) return false
  const adj = new Map<NetId, NetId[]>()
  for (const r of resistors) {
    let a = adj.get(r.netA)
    if (!a) adj.set(r.netA, (a = []))
    a.push(r.netB)
    let b = adj.get(r.netB)
    if (!b) adj.set(r.netB, (b = []))
    b.push(r.netA)
  }
  const visited = new Set<NetId>([start])
  const queue = new Queue<NetId>()
  queue.enqueue(start)
  while (!queue.isEmpty) {
    const curr = queue.dequeue()!
    if (curr === goal) return true
    for (const next of adj.get(curr) ?? []) {
      if (!visited.has(next)) {
        visited.add(next)
        queue.enqueue(next)
      }
    }
  }
  return false
}
