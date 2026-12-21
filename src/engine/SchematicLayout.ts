import { Graph } from '../dsa/Graph'
import { formatOhms } from '../parts/BoardComponents'
import type { LogicLevel } from './logic'
import type { NetId, Netlist } from './NetlistExtractor'

export type SchematicNodeKind = 'power' | 'ic' | 'resistor' | 'led'

export interface SchematicPort {
  readonly id: string
  readonly label: string
  readonly side: 'left' | 'right'
  readonly netId?: NetId
  /** Local Y offset relative to the node's top-left (x, y). */
  readonly dy: number
}

export interface SchematicNode {
  readonly id: string
  readonly kind: SchematicNodeKind
  readonly title: string
  readonly subtitle?: string
  readonly column: number
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly ports: readonly SchematicPort[]
  readonly inCycle: boolean
  readonly powered?: boolean
  readonly powerLevel?: '0' | '1'
}

export interface SchematicEdge {
  readonly id: string
  readonly fromNode: string
  readonly fromPort: string
  readonly toNode: string
  readonly toPort: string
  readonly netId: NetId
  readonly isFeedback: boolean
  readonly level?: LogicLevel
}

export interface SchematicGraph {
  readonly nodes: readonly SchematicNode[]
  readonly edges: readonly SchematicEdge[]
  readonly hasCycle: boolean
  readonly cycleNodes: readonly string[]
  readonly columnCount: number
  readonly width: number
  readonly height: number
  readonly stats: { readonly vertices: number; readonly edges: number }
}

const COL_SPACING = 260
const ROW_GAP = 36
const MARGIN_X = 64
const MARGIN_Y = 72

interface RawNode {
  id: string
  kind: SchematicNodeKind
  title: string
  subtitle?: string
  width: number
  height: number
  ports: SchematicPort[]
  powered?: boolean
  powerLevel?: '0' | '1'
}

interface RawEdge {
  fromNode: string
  fromPort: string
  toNode: string
  toPort: string
  netId: NetId
}

/**
 * Automatically synthesize a hierarchical left-to-right Logic Schematic from a breadboard Netlist.
 * Uses our custom Directed Graph (`src/dsa/Graph.ts`) and Kahn's Topological Sort (O(V + E))
 * to compute layer ranks and detect combinational feedback cycles.
 */
export function buildSchematicLayout(
  netlist: Netlist,
  netStates?: ReadonlyMap<NetId, LogicLevel>,
): SchematicGraph {
  const graph = new Graph<string>()
  const rawNodes = new Map<string, RawNode>()

  // Track which nodes drive each NetId (sources) and which consume it (sinks).
  const netDrivers = new Map<NetId, { nodeId: string; portId: string }[]>()
  const netConsumers = new Map<NetId, { nodeId: string; portId: string }[]>()

  const addDriver = (netId: NetId | undefined, nodeId: string, portId: string) => {
    if (!netId) return
    let list = netDrivers.get(netId)
    if (!list) netDrivers.set(netId, (list = []))
    list.push({ nodeId, portId })
  }
  const addConsumer = (netId: NetId | undefined, nodeId: string, portId: string) => {
    if (!netId) return
    let list = netConsumers.get(netId)
    if (!list) netConsumers.set(netId, (list = []))
    list.push({ nodeId, portId })
  }

  // 1. Power source nodes (deduplicated into one +5V and one GND source node if present).
  const vccNets = new Set<NetId>()
  const gndNets = new Set<NetId>()
  for (const ps of netlist.powerSources) {
    if (ps.level === '1') vccNets.add(ps.netId)
    else gndNets.add(ps.netId)
  }

  if (vccNets.size > 0) {
    const id = 'pwr:VCC'
    graph.addVertex(id)
    rawNodes.set(id, {
      id,
      kind: 'power',
      title: '+5V',
      subtitle: 'VCC Rail',
      width: 96,
      height: 44,
      powerLevel: '1',
      ports: [{ id: 'out', label: '+5V', side: 'right', dy: 22 }],
    })
    for (const netId of vccNets) addDriver(netId, id, 'out')
  }

  if (gndNets.size > 0) {
    const id = 'pwr:GND'
    graph.addVertex(id)
    rawNodes.set(id, {
      id,
      kind: 'power',
      title: 'GND',
      subtitle: '0V Rail',
      width: 96,
      height: 44,
      powerLevel: '0',
      ports: [{ id: 'out', label: '0V', side: 'right', dy: 22 }],
    })
    for (const netId of gndNets) addDriver(netId, id, 'out')
  }

  // 2. IC blocks: inputs on the left, outputs/bidirectional on the right.
  //    Power pins (VCC/GND) are shown as a status dot on the IC header rather than cluttering signal wires.
  for (const ic of netlist.ics) {
    const id = `ic:${ic.instanceId}`
    graph.addVertex(id)

    const leftPins = ic.def.pins.filter((p) => p.role === 'INPUT' && ic.pinToNet[p.pin])
    const rightPins = ic.def.pins.filter((p) => (p.role === 'OUTPUT' || p.role === 'BIDIRECTIONAL') && ic.pinToNet[p.pin])

    // Filter to pins that actually share a net with another component/power/wire (avoid floating noise).
    const connectedLeft = leftPins.filter((p) => {
      const n = ic.pinToNet[p.pin]!
      return (netlist.netToHoles.get(n)?.length ?? 0) > 5 || vccNets.has(n) || gndNets.has(n)
    })
    const connectedRight = rightPins.filter((p) => {
      const n = ic.pinToNet[p.pin]!
      return (netlist.netToHoles.get(n)?.length ?? 0) > 5 || vccNets.has(n) || gndNets.has(n)
    })

    const shownLeft = connectedLeft.length > 0 ? connectedLeft : leftPins.slice(0, 4)
    const shownRight = connectedRight.length > 0 ? connectedRight : rightPins.slice(0, 4)
    const rows = Math.max(2, shownLeft.length, shownRight.length)
    const headerH = 34
    const rowH = 20
    const height = headerH + rows * rowH + 10
    const width = 164

    const ports: SchematicPort[] = []
    shownLeft.forEach((p, idx) => {
      const portId = `p${p.pin}`
      const netId = ic.pinToNet[p.pin]
      ports.push({ id: portId, label: p.label, side: 'left', netId, dy: headerH + idx * rowH + 10 })
      addConsumer(netId, id, portId)
    })
    shownRight.forEach((p, idx) => {
      const portId = `p${p.pin}`
      const netId = ic.pinToNet[p.pin]
      ports.push({ id: portId, label: p.label, side: 'right', netId, dy: headerH + idx * rowH + 10 })
      addDriver(netId, id, portId)
      if (p.role === 'BIDIRECTIONAL') addConsumer(netId, id, portId)
    })

    const vccOk = ic.def.pins
      .filter((p) => p.role === 'VCC')
      .every((p) => ic.pinToNet[p.pin] && vccNets.has(ic.pinToNet[p.pin]!))
    const gndOk = ic.def.pins
      .filter((p) => p.role === 'GND')
      .every((p) => ic.pinToNet[p.pin] && gndNets.has(ic.pinToNet[p.pin]!))

    rawNodes.set(id, {
      id,
      kind: 'ic',
      title: ic.def.id,
      subtitle: ic.instanceId,
      width,
      height,
      ports,
      powered: vccOk && gndOk,
    })
  }

  // 3. Resistors (directed from driven end -> downstream end).
  for (const r of netlist.resistors) {
    const id = `r:${r.id}`
    graph.addVertex(id)
    const aDriven = netDrivers.has(r.netA)
    const bDriven = netDrivers.has(r.netB)
    const inNet = !aDriven && bDriven ? r.netB : r.netA
    const outNet = inNet === r.netA ? r.netB : r.netA

    rawNodes.set(id, {
      id,
      kind: 'resistor',
      title: formatOhms(r.ohms),
      subtitle: r.id,
      width: 112,
      height: 44,
      ports: [
        { id: 'in', label: 'A', side: 'left', netId: inNet, dy: 22 },
        { id: 'out', label: 'B', side: 'right', netId: outNet, dy: 22 },
      ],
    })
    addConsumer(inNet, id, 'in')
    addDriver(outNet, id, 'out')
  }

  // 4. LEDs (always sink nodes on their anode side).
  for (const led of netlist.leds) {
    const id = `led:${led.id}`
    graph.addVertex(id)
    rawNodes.set(id, {
      id,
      kind: 'led',
      title: 'LED',
      subtitle: led.id,
      width: 108,
      height: 46,
      ports: [
        { id: 'anode', label: '+', side: 'left', netId: led.anodeNet, dy: 16 },
        { id: 'cathode', label: '−', side: 'left', netId: led.cathodeNet, dy: 32 },
      ],
    })
    addConsumer(led.anodeNet, id, 'anode')
    addConsumer(led.cathodeNet, id, 'cathode')
  }

  // 5. Connect directed edges across shared NetIds (skipping self-edges).
  const rawEdges: RawEdge[] = []
  const edgeDedup = new Set<string>()
  for (const [netId, drivers] of netDrivers) {
    const consumers = netConsumers.get(netId)
    if (!consumers) continue
    for (const d of drivers) {
      for (const c of consumers) {
        if (d.nodeId === c.nodeId) continue
        // Avoid duplicating GND return lines into every power source.
        if (d.nodeId === 'pwr:GND' && c.nodeId.startsWith('r:') && vccNets.has(netId)) continue
        const key = `${d.nodeId}:${d.portId}->${c.nodeId}:${c.portId}`
        if (edgeDedup.has(key)) continue
        edgeDedup.add(key)
        graph.addEdge(d.nodeId, c.nodeId)
        rawEdges.push({
          fromNode: d.nodeId,
          fromPort: d.portId,
          toNode: c.nodeId,
          toPort: c.portId,
          netId,
        })
      }
    }
  }

  // 6. Run Kahn's Topological Sort to assign hierarchical left-to-right columns & detect cycles.
  const topo = graph.kahnTopologicalSort()
  const cycleSet = new Set(topo.cycleNodes)

  // Group nodes by Kahn column rank.
  const columns = new Map<number, RawNode[]>()
  let maxCol = 0
  for (const node of rawNodes.values()) {
    const col = topo.levels.get(node.id) ?? 0
    if (col > maxCol) maxCol = col
    let bucket = columns.get(col)
    if (!bucket) columns.set(col, (bucket = []))
    bucket.push(node)
  }

  // Assign clean (x, y) pixel coordinates per column.
  const positionedNodes: SchematicNode[] = []
  const nodeColMap = new Map<string, number>()
  let maxY = 240

  for (let col = 0; col <= maxCol; col++) {
    const bucket = columns.get(col) ?? []
    let y = MARGIN_Y
    for (const raw of bucket) {
      const x = MARGIN_X + col * COL_SPACING
      positionedNodes.push({
        ...raw,
        column: col,
        x,
        y,
        inCycle: cycleSet.has(raw.id),
      })
      nodeColMap.set(raw.id, col)
      y += raw.height + ROW_GAP
    }
    if (y > maxY) maxY = y
  }

  const edges: SchematicEdge[] = rawEdges.map((e, idx) => {
    const fromCol = nodeColMap.get(e.fromNode) ?? 0
    const toCol = nodeColMap.get(e.toNode) ?? 0
    return {
      id: `e${idx}`,
      ...e,
      isFeedback: fromCol >= toCol,
      level: netStates?.get(e.netId),
    }
  })

  const columnCount = rawNodes.size > 0 ? maxCol + 1 : 0
  const width = Math.max(600, MARGIN_X * 2 + columnCount * COL_SPACING)
  const height = Math.max(360, maxY + MARGIN_Y)

  return {
    nodes: positionedNodes,
    edges,
    hasCycle: topo.hasCycle,
    cycleNodes: topo.cycleNodes,
    columnCount,
    width,
    height,
    stats: {
      vertices: graph.vertexCount,
      edges: graph.edgeCount,
    },
  }
}
