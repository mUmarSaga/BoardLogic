import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Breadboard,
  BOARD_W,
  BOARD_H,
  RAIL_H,
  adjacentSlot,
  boardAt,
  boardBounds,
  boardsOverlap,
  holeAt,
  onBoard,
  onRail,
  snapBoard,
  type Board,
  type BoardRotation,
  type BoardShape,
  type Pt,
  type RailSide,
  type SnapGuide,
} from './ui/Breadboard'
import type { DipPart } from './parts/DipPart'
import { DipSwitch } from './parts/DipSwitch'
import { DipIC } from './parts/DipIC'
import { PushButton } from './parts/PushButton'
import { SEVEN_SEG_PINS, SevenSegDisplay } from './parts/SevenSegDisplay'
import {
  CapacitorView,
  LedView,
  PotentiometerView,
  PowerPinView,
  ResistorView,
  SlideSwitchView,
  potPins,
  type CapacitorItem,
  type LedItem,
  type PotentiometerItem,
  type PowerPinItem,
  type ResistorItem,
  type SlideSwitchItem,
} from './parts/BoardComponents'
import { extractNetlist, type Netlist } from './engine/NetlistExtractor'
import { EventSimulator, type SimulatorSnapshot } from './engine/EventSimulator'
import type { LogicLevel } from './engine/logic'
import { EepromModal } from './ui/EepromModal'
import { Sidebar, type PlaceTool } from './ui/Sidebar'
import { SchematicView } from './ui/SchematicView'
import { WaveformPanel, type WaveformChannel, type WaveTimebase } from './ui/WaveformPanel'
import { BooleanModal } from './ui/BooleanModal'
import { DsaInspectorModal } from './ui/DsaInspectorModal'
import { buildSchematicLayout } from './engine/SchematicLayout'
import { deserializeCircuit, serializeCircuit } from './utils/circuitIO'
import { CIRCUIT_PRESETS } from './utils/presets'
import { HistoryManager } from './utils/HistoryManager'
import { CircularBuffer } from './dsa/CircularBuffer'

// Camera: screen = world * k + (x, y). World units are breadboard pitches (0.1").
type View = { x: number; y: number; k: number }
type Wire = { pts: Pt[]; color: string } // hole, bend…, hole

type RemoveTarget =
  | { kind: 'part'; part: DipPart }
  | { kind: 'wire'; index: number }
  | { kind: 'rail'; boardId: string; side: RailSide }
  | { kind: 'power'; id: string }
  | { kind: 'resistor'; id: string }
  | { kind: 'led'; id: string }
  | { kind: 'capacitor'; id: string }
  | { kind: 'pot'; id: string }
  | { kind: 'slide'; id: string }

type BoardDrag = {
  boardId: string
  startClient: Pt
  offset: Pt
  dragging: boolean
  origBoard: Board
  origParts: { part: DipPart; x: number; y: number }[]
  origWires: Wire[]
  origPower: PowerPinItem[]
  origResistors: ResistorItem[]
  origLeds: LedItem[]
  origCaps: CapacitorItem[]
  origPots: PotentiometerItem[]
  origSlides: SlideSwitchItem[]
  beforeSnapshot: string
  valid: boolean
  guides: SnapGuide[]
}

let boardSeq = 1
const nextBoardId = () => `b${++boardSeq}`
const makeBoard = (x: number, y: number, id = nextBoardId()): Board => ({ id, x, y, topRail: true, bottomRail: true })

let compSeq = 0
const nextCompId = (prefix: string) => `${prefix}${++compSeq}`

const fit = (boards: Board[]): View => {
  if (!boards.length) {
    const k = Math.min(innerWidth / BOARD_W, innerHeight / BOARD_H) * 0.85
    return { k, x: (innerWidth - BOARD_W * k) / 2, y: (innerHeight - BOARD_H * k) / 2 }
  }
  const boxes = boards.map(boardBounds)
  const minX = Math.min(...boxes.map((r) => r.left))
  const minY = Math.min(...boxes.map((r) => r.top))
  const maxX = Math.max(...boxes.map((r) => r.right))
  const maxY = Math.max(...boxes.map((r) => r.bottom))
  const w = maxX - minX
  const h = maxY - minY
  const k = Math.min(innerWidth / w, innerHeight / h) * 0.85
  return { k, x: (innerWidth - w * k) / 2 - minX * k, y: (innerHeight - h * k) / 2 - minY * k }
}

const same = (p: Pt, q: Pt) => p.x === q.x && p.y === q.y
const half = (v: number) => Math.round(v * 2) / 2
const orth = (from: Pt, p: Pt): Pt =>
  Math.abs(p.x - from.x) >= Math.abs(p.y - from.y) ? { x: half(p.x), y: from.y } : { x: from.x, y: half(p.y) }

const round = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const STRIP = 0.4
const toward = (p: Pt, q: Pt, d: number): Pt => {
  const len = Math.hypot(q.x - p.x, q.y - p.y) || 1
  const t = Math.min(d, len / 2) / len
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }
}

/** Shift internal wires rigidly with a moving board, and keep cross-board wires attached at their moving end. */
function shiftWiresForBoard(origWires: Wire[], origBoard: Board, dx: number, dy: number): Wire[] {
  return origWires.map((w) => {
    const lastIdx = w.pts.length - 1
    const startOn = onBoard(w.pts[0], origBoard)
    const endOn = onBoard(w.pts[lastIdx], origBoard)
    if (!startOn && !endOn) return w
    if (startOn && endOn) {
      return { ...w, pts: w.pts.map((pt) => ({ x: pt.x + dx, y: pt.y + dy })) }
    }
    const pts = w.pts.map((pt) => ({ ...pt }))
    if (startOn) {
      if (pts.length >= 3) {
        if (pts[0].y === pts[1].y) pts[1].y += dy
        else if (pts[0].x === pts[1].x) pts[1].x += dx
      }
      pts[0] = { x: pts[0].x + dx, y: pts[0].y + dy }
    } else {
      if (pts.length >= 3) {
        if (pts[lastIdx].y === pts[lastIdx - 1].y) pts[lastIdx - 1].y += dy
        else if (pts[lastIdx].x === pts[lastIdx - 1].x) pts[lastIdx - 1].x += dx
      }
      pts[lastIdx] = { x: pts[lastIdx].x + dx, y: pts[lastIdx].y + dy }
    }
    return { ...w, pts }
  })
}

type ByteMemoryState = { readonly memory: Uint8Array }

function isMemoryIC(part: DipPart): part is DipIC {
  if (!(part instanceof DipIC)) return false
  const st = part.programmedState as Partial<ByteMemoryState> | undefined
  return st?.memory instanceof Uint8Array
}

function getMemoryBytes(ic: DipIC): Uint8Array {
  return (ic.programmedState as ByteMemoryState).memory
}

const LEVEL_BADGE: Record<LogicLevel, { label: string; dot: string; text: string }> = {
  '1': { label: 'HIGH (1)', dot: 'bg-emerald-400', text: 'text-emerald-300' },
  '0': { label: 'LOW (0)', dot: 'bg-sky-400', text: 'text-sky-300' },
  W1: { label: 'WEAK 1', dot: 'bg-emerald-400/60', text: 'text-emerald-200/80' },
  W0: { label: 'WEAK 0', dot: 'bg-sky-400/60', text: 'text-sky-200/80' },
  Z: { label: 'FLOAT (Z)', dot: 'bg-slate-500', text: 'text-slate-400' },
  X: { label: 'SHORT / X', dot: 'bg-red-500', text: 'text-red-300' },
}

function WireView({
  pts,
  color,
  ghost,
  removing,
  highlighted,
  netGlowColor,
  onHover,
  onDelete,
}: Wire & {
  ghost?: boolean
  removing?: boolean
  highlighted?: boolean
  netGlowColor?: string
  onHover?: (over: boolean) => void
  onDelete?: () => void
}) {
  const n = pts.length
  const [a, b] = [toward(pts[0], pts[1], STRIP), toward(pts[n - 1], pts[n - 2], STRIP)]
  const line = [a, ...pts.slice(1, -1), b].map((p) => `${p.x},${p.y}`).join(' ')
  const full = pts.map((p) => `${p.x},${p.y}`).join(' ')
  const lead = (p: Pt, q: Pt) => <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#c9cdd2" strokeWidth={0.2} strokeLinecap="round" />
  return (
    <g
      opacity={ghost ? 0.6 : 1}
      pointerEvents={ghost ? 'none' : undefined}
      className={ghost ? '' : 'cursor-pointer'}
      onPointerEnter={removing ? () => onHover?.(true) : undefined}
      onPointerLeave={removing ? () => onHover?.(false) : undefined}
      onPointerDown={
        removing
          ? (e) => {
              if (e.button !== 0) return
              e.stopPropagation()
              onDelete?.()
            }
          : undefined
      }
      onContextMenu={(e) => { e.preventDefault(); onDelete?.() }}
    >
      {highlighted && <polyline points={full} stroke="#ef4444" strokeOpacity={0.75} strokeWidth={1.05} {...round} />}
      {!highlighted && netGlowColor && (
        <polyline points={full} stroke={netGlowColor} strokeOpacity={0.65} strokeWidth={1.15} {...round} />
      )}
      <polyline points={line} transform="translate(0.08 0.18)" stroke="#000" strokeOpacity={0.35} strokeWidth={0.5} {...round} />
      {lead(pts[0], a)}
      {lead(pts[n - 1], b)}
      <polyline points={line} stroke={highlighted ? '#ef4444' : '#0009'} strokeWidth={0.56} {...round} />
      <polyline points={line} stroke={color} strokeWidth={0.48} {...round} />
      <polyline points={line} transform="translate(-0.06 -0.08)" stroke="#fff" strokeOpacity={0.22} strokeWidth={0.1} {...round} />
      {removing && <polyline points={full} stroke="transparent" strokeWidth={1.15} {...round} />}
    </g>
  )
}

const WAVEFORM_CAPACITY = 80

const PROBE_COLORS = [
  '#34d399', // emerald
  '#38bdf8', // sky
  '#fbbf24', // amber
  '#c084fc', // purple
  '#fb7185', // rose
  '#22d3ee', // cyan
  '#fb923c', // orange
  '#a3e635', // lime
] as const

type LogicProbe = {
  readonly id: string
  readonly channelNum: number
  readonly color: string
  readonly pos: Pt
}

type ProbeWaveState = {
  readonly buf: CircularBuffer<LogicLevel>
  lastHigh: boolean | null
  lastRiseNs: number | null
  freqHz: number | null
}

let probeSeq = 0

export default function App() {
  const ref = useRef<HTMLDivElement>(null)
  const simRef = useRef<EventSimulator>(new EventSimulator())
  const historyRef = useRef<HistoryManager>(new HistoryManager(60))
  const waveBuffersRef = useRef<Map<string, ProbeWaveState>>(new Map())
  const [, setHistoryTick] = useState(0)
  const [waveTick, setWaveTick] = useState(0)
  const [showWaveforms, setShowWaveforms] = useState(false)
  const [waveTimebase, setWaveTimebase] = useState<WaveTimebase>('auto')
  const [probes, setProbes] = useState<LogicProbe[]>([])
  const probesRef = useRef<LogicProbe[]>([])
  probesRef.current = probes
  const [placingProbe, setPlacingProbe] = useState(false)
  const [showBoolean, setShowBoolean] = useState(false)
  const [showDsaInspector, setShowDsaInspector] = useState(false)
  const [showPresets, setShowPresets] = useState(false)

  const [boards, setBoards] = useState<Board[]>(() => [makeBoard(0, 0, 'b1')])
  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(null)
  const [placingBoard, setPlacingBoard] = useState(false)
  const [placingRail, setPlacingRail] = useState(false)
  const [railRotation, setRailRotation] = useState<BoardRotation>(90)
  const [removing, setRemoving] = useState(false)
  const [removeHover, setRemoveHover] = useState<RemoveTarget | null>(null)
  const [view, setView] = useState<View>(() => fit([makeBoard(0, 0, 'b1')]))

  const [wires, setWires] = useState<Wire[]>([])
  const [parts, setParts] = useState<DipPart[]>([])
  const [powerPins, setPowerPins] = useState<PowerPinItem[]>([])
  const [resistors, setResistors] = useState<ResistorItem[]>([])
  const [leds, setLeds] = useState<LedItem[]>([])
  const [capacitors, setCapacitors] = useState<CapacitorItem[]>([])
  const [pots, setPots] = useState<PotentiometerItem[]>([])
  const [slideSwitches, setSlideSwitches] = useState<SlideSwitchItem[]>([])

  const [tool, setTool] = useState<string | null>(null) // selected wire color
  const [placeTool, setPlaceTool] = useState<PlaceTool | null>(null)
  const [path, setPath] = useState<Pt[]>([]) // wire being placed: start hole + bends so far
  const [mouse, setMouse] = useState<Pt>({ x: 0, y: 0 }) // cursor in world units
  const [held, setHeld] = useState<{ part: DipPart; from?: Pt; beforeSnapshot?: string } | null>(null)
  const [dragVisual, setDragVisual] = useState<{ boardId: string; valid: boolean; guides: SnapGuide[] } | null>(null)

  // Explicit two-mode workflow: Editing (default, sim OFF) vs Simulating (Play pressed)
  const [viewMode, setViewMode] = useState<'breadboard' | 'schematic'>('breadboard')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [simRunning, setSimRunning] = useState(false)
  const [simRev, setSimRev] = useState(0)
  const [showDiags, setShowDiags] = useState(false)
  const [editingEeprom, setEditingEeprom] = useState<DipIC | null>(null)
  const [simData, setSimData] = useState<{ netlist: Netlist; snapshot: SimulatorSnapshot } | null>(null)
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null)
  const importInputRef = useRef<HTMLInputElement>(null)

  const showToast = (text: string, error = false) => {
    setToast({ text, error })
    window.setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 3200)
  }

  const captureSnapshot = () =>
    serializeCircuit({
      boards,
      wires,
      parts,
      powerPins,
      resistors,
      capacitors,
      pots,
      slideSwitches,
      leds,
    })

  const recordUndo = (label: string, beforeSnapshot?: string) => {
    historyRef.current.commit(label, beforeSnapshot ?? captureSnapshot())
    setHistoryTick((t) => t + 1)
  }

  const applyCircuitSnapshot = (snapshot: string) => {
    const { state } = deserializeCircuit(snapshot)
    clearTools()
    setSelectedBoardId(null)
    setBoards(state.boards)
    setWires(state.wires)
    setParts(state.parts)
    setPowerPins(state.powerPins)
    setResistors(state.resistors)
    setCapacitors(state.capacitors)
    setPots(state.pots)
    setSlideSwitches(state.slideSwitches)
    setLeds(state.leds)
  }

  const handleUndo = () => {
    if (simRunning) return
    const entry = historyRef.current.undo(captureSnapshot())
    if (!entry) return
    applyCircuitSnapshot(entry.snapshot)
    setHistoryTick((t) => t + 1)
    showToast(`Undo: ${entry.label}`)
  }

  const handleRedo = () => {
    if (simRunning) return
    const entry = historyRef.current.redo(captureSnapshot())
    if (!entry) return
    applyCircuitSnapshot(entry.snapshot)
    setHistoryTick((t) => t + 1)
    showToast(`Redo: ${entry.label}`)
  }

  const pan = useRef<{ x: number; y: number } | null>(null)
  const boardDrag = useRef<BoardDrag | null>(null)
  const spaceDown = useRef(false)

  const pushWaveformNetStates = (
    nl: Netlist,
    netStates: ReadonlyMap<string, LogicLevel>,
    timeNs: number,
  ) => {
    const map = waveBuffersRef.current
    const activeProbes = probesRef.current
    const activeIds = new Set<string>()

    for (const probe of activeProbes) {
      activeIds.add(probe.id)
      let st = map.get(probe.id)
      if (!st) {
        st = {
          buf: new CircularBuffer<LogicLevel>(WAVEFORM_CAPACITY),
          lastHigh: null,
          lastRiseNs: null,
          freqHz: null,
        }
        map.set(probe.id, st)
      }
      const h = holeAt(probe.pos, boards)
      const netId = h ? nl.holeToNet.get(h.key) : undefined
      const lvl: LogicLevel = netId ? netStates.get(netId) ?? 'Z' : 'Z'
      st.buf.push(lvl)

      const isHigh = lvl === '1' || lvl === 'W1'
      const isLow = lvl === '0' || lvl === 'W0'
      if (isHigh || isLow) {
        if (st.lastHigh === false && isHigh) {
          if (st.lastRiseNs !== null && timeNs > st.lastRiseNs) {
            const instHz = 1e9 / (timeNs - st.lastRiseNs)
            st.freqHz = st.freqHz === null ? instHz : st.freqHz * 0.6 + instHz * 0.4
          }
          st.lastRiseNs = timeNs
        }
        st.lastHigh = isHigh
      }
      // If no rising edge for > 2.5 seconds of sim time, show as DC
      if (st.lastRiseNs !== null && timeNs - st.lastRiseNs > 2_500_000_000) {
        st.freqHz = null
      }
    }

    for (const key of [...map.keys()]) {
      if (!activeIds.has(key)) map.delete(key)
    }
  }

  const recordWaveformSample = (nl: Netlist, snap: SimulatorSnapshot) => {
    pushWaveformNetStates(nl, snap.netStates, snap.timeNs)
    setWaveTick((t) => t + 1)
  }

  const computeEffectiveSampleNs = (sim: EventSimulator, tb: WaveTimebase): number => {
    if (tb !== 'auto') return tb
    let fastestHz: number | null = null
    for (const st of waveBuffersRef.current.values()) {
      if (st.freqHz && (fastestHz === null || st.freqHz > fastestHz)) fastestHz = st.freqHz
    }
    if (fastestHz === null) fastestHz = sim.getFastestFrequencyHz()
    if (fastestHz && fastestHz > 0) {
      const ideal = Math.round(1e9 / (fastestHz * 8))
      return Math.max(10_000, Math.min(50_000_000, ideal))
    }
    return 30_000_000
  }

  // Live simulation runs ONLY in Simulating mode; Switching back to Editing turns simulation off cleanly.
  useEffect(() => {
    if (!simRunning) {
      for (const p of parts) {
        if (p instanceof SevenSegDisplay) p.clearLit()
      }
      waveBuffersRef.current.clear()
      setWaveTick((t) => t + 1)
      setSimData(null)
      setShowDiags(false)
      return
    }
    const potResistors = pots.flatMap((pot) => {
      const [a, w, b] = potPins(pot.pos)
      const rAW = Math.max(100, Math.round(pot.maxOhms * pot.wiper))
      const rWB = Math.max(100, Math.round(pot.maxOhms * (1 - pot.wiper)))
      return [
        { id: `${pot.id}_aw`, a, b: w, ohms: rAW },
        { id: `${pot.id}_wb`, a: w, b, ohms: rWB },
      ]
    })
    const slideWires = slideSwitches.map((sw) => {
      const [left, center, right] = potPins(sw.pos)
      return { pts: sw.side === 'left' ? [left, center] : [center, right] }
    })
    const nl = extractNetlist({
      boards,
      wires: [...wires, ...slideWires],
      parts,
      powerSources: powerPins,
      resistors: [...resistors, ...potResistors],
      leds,
      capacitors,
    })
    const sim = simRef.current
    sim.loadNetlist(nl)
    sim.stabilize()
    const snap = sim.getSnapshot()
    for (const p of parts) {
      if (p instanceof SevenSegDisplay) {
        p.updateFromLevels((pin) => {
          const h = holeAt(p.pinHole(pin), boards)
          const netId = h ? nl.holeToNet.get(h.key) : undefined
          return netId ? snap.netStates.get(netId) ?? 'Z' : 'Z'
        })
      }
    }
    recordWaveformSample(nl, snap)
    setSimData({ netlist: nl, snapshot: snap })
  }, [boards, wires, parts, powerPins, resistors, pots, slideSwitches, leds, capacitors, simRunning, simRev])

  // Real-time clock ticker for self-timed chips (e.g. NE555) with true sub-frame oscilloscope sampling.
  useEffect(() => {
    if (!simRunning) return
    const FRAME_MS = 30
    const id = setInterval(() => {
      const sim = simRef.current
      if (sim.pendingEventCount === 0) return
      const sampleNs = computeEffectiveSampleNs(sim, waveTimebase)
      setSimData((prev) => {
        if (!prev) return prev
        let sampled = false
        sim.advanceTo(sim.currentTimeNs + FRAME_MS * 1_000_000, 25_000, {
          intervalNs: sampleNs,
          onSample: (t, netStates) => {
            pushWaveformNetStates(prev.netlist, netStates, t)
            sampled = true
          },
        })
        const snap = sim.getSnapshot()
        for (const p of parts) {
          if (p instanceof SevenSegDisplay) {
            p.updateFromLevels((pin) => {
              const h = holeAt(p.pinHole(pin), boards)
              const netId = h ? prev.netlist.holeToNet.get(h.key) : undefined
              return netId ? snap.netStates.get(netId) ?? 'Z' : 'Z'
            })
          }
        }
        if (sampled) setWaveTick((t) => t + 1)
        return { ...prev, snapshot: snap }
      })
    }, FRAME_MS)
    return () => clearInterval(id)
  }, [simRunning, parts, boards, waveTimebase])

  // React registers wheel listeners as passive, so preventDefault needs a native listener.
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (viewMode === 'schematic') return
      if ((e.target as HTMLElement | null)?.closest('[data-ui-scroll]')) return
      e.preventDefault()
      setView((v) => {
        if (!e.ctrlKey) return { ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }
        const k = Math.min(200, Math.max(2, v.k * Math.exp(-e.deltaY * 0.01)))
        return { k, x: e.clientX - ((e.clientX - v.x) * k) / v.k, y: e.clientY - ((e.clientY - v.y) * k) / v.k }
      })
    }
    const el = ref.current!
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [viewMode])

  const restoreBoardDrag = (drag: BoardDrag) => {
    setBoards((bs) => bs.map((b) => (b.id === drag.boardId ? drag.origBoard : b)))
    for (const op of drag.origParts) {
      op.part.x = op.x
      op.part.y = op.y
    }
    setParts((ps) => [...ps])
    setWires(drag.origWires)
    setPowerPins(drag.origPower)
    setResistors(drag.origResistors)
    setLeds(drag.origLeds)
    setCapacitors(drag.origCaps)
    setPots(drag.origPots)
    setSlideSwitches(drag.origSlides)
  }

  const clearTools = () => {
    setTool(null)
    setPath([])
    setPlaceTool(null)
    setPlacingBoard(false)
    setPlacingRail(false)
    setPlacingProbe(false)
    setRemoving(false)
    setRemoveHover(null)
    setHeld(null)
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (editingEeprom) return
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) handleRedo()
        else handleUndo()
        return
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        handleRedo()
        return
      }
      if (e.code === 'Space') { spaceDown.current = true; return }
      if (e.key === 'r' || e.key === 'R') {
        if (simRunning) return
        if (placingRail) {
          setRailRotation((rot) => (rot === 90 ? 0 : 90))
          return
        }
        if (selectedBoardId) {
          const sel = boards.find((b) => b.id === selectedBoardId)
          if (sel?.kind === 'rail') rotateBoard(sel.id)
        }
        return
      }
      if (e.key === 'x' || e.key === 'X') {
        if (!simRunning && !boardDrag.current && !held) {
          setRemoving((r) => !r)
          setRemoveHover(null)
          setTool(null)
          setPath([])
          setPlaceTool(null)
          setPlacingBoard(false)
          setPlacingRail(false)
        }
        return
      }
      if (e.key === 'Escape') {
        if (boardDrag.current) {
          restoreBoardDrag(boardDrag.current)
          boardDrag.current = null
          setDragVisual(null)
          return
        }
        if (placingBoard) { setPlacingBoard(false); return }
        if (placingRail) { setPlacingRail(false); return }
        if (placingProbe) { setPlacingProbe(false); return }
        if (removing) { setRemoving(false); setRemoveHover(null); return }
        if (placeTool) {
          if ((placeTool.kind === 'resistor' || placeTool.kind === 'led' || placeTool.kind === 'capacitor') && placeTool.start) {
            setPlaceTool({ ...placeTool, start: undefined })
          } else {
            setPlaceTool(null)
          }
          return
        }
        if (held) {
          if (held.from) {
            held.part.x = held.from.x
            held.part.y = held.from.y
            setParts((ps) => [...ps, held.part])
          }
          setHeld(null)
          return
        }
        if (path.length) setPath([])
        else if (tool) setTool(null)
        else setSelectedBoardId(null)
      }
      if (e.key === 'Backspace' && path.length > 1) setPath(path.slice(0, -1))
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDown.current = false
    }
    addEventListener('keydown', onKeyDown)
    addEventListener('keyup', onKeyUp)
    return () => {
      removeEventListener('keydown', onKeyDown)
      removeEventListener('keyup', onKeyUp)
    }
  }, [path, held, placingBoard, placingRail, placingProbe, selectedBoardId, removing, tool, placeTool, editingEeprom, simRunning, boards, wires, parts, powerPins, resistors, capacitors, pots, slideSwitches, leds])

  const toWorld = (e: React.PointerEvent): Pt => ({ x: (e.clientX - view.x) / view.k, y: (e.clientY - view.y) / view.k })
  const last = path[path.length - 1]
  const next = last ? orth(last, mouse) : mouse
  const hole = holeAt(next, boards)
  const mouseHole = holeAt(mouse, boards)
  const hover = (tool && hole && same(hole, next) ? hole : null) ?? (placeTool && mouseHole ? mouseHole : null)

  // A breadboard hole takes exactly one lead: wire end, part pin, power clip, resistor lead, or LED lead.
  const free = (p: Pt) =>
    !wires.some((w) => same(w.pts[0], p) || same(w.pts[w.pts.length - 1], p)) &&
    !parts.some((part) => part.pins().some((q) => same(q, p))) &&
    !powerPins.some((pp) => same(pp.pos, p)) &&
    !resistors.some((r) => same(r.a, p) || same(r.b, p)) &&
    !leds.some((l) => same(l.anode, p) || same(l.cathode, p)) &&
    !capacitors.some((c) => same(c.a, p) || same(c.b, p)) &&
    !pots.some((pot) => potPins(pot.pos).some((q) => same(q, p))) &&
    !slideSwitches.some((sw) => potPins(sw.pos).some((q) => same(q, p)))

  const potFits = (center: Pt) =>
    potPins(center).every((p) => {
      const h = holeAt(p, boards)
      return h !== null && same(h, p) && free(p)
    })

  const fits = (part: DipPart) =>
    part.pins().every((p) => {
      const h = holeAt(p, boards)
      return h !== null && same(h, p) && free(p)
    })

  const refresh = () => setParts((ps) => [...ps])

  const removeRail = (boardId: string, side: RailSide) => {
    const target = boards.find((b) => b.id === boardId)
    if (!target) return
    recordUndo(`Remove ${side} rail`)
    setBoards((bs) =>
      bs.map((b) =>
        b.id === boardId ? { ...b, topRail: side === 'top' ? false : b.topRail, bottomRail: side === 'bottom' ? false : b.bottomRail } : b,
      ),
    )
    setWires((ws) => ws.filter((w) => !onRail(w.pts[0], target, side) && !onRail(w.pts[w.pts.length - 1], target, side)))
    setPowerPins((ps) => ps.filter((p) => !onRail(p.pos, target, side)))
    setResistors((rs) => rs.filter((r) => !onRail(r.a, target, side) && !onRail(r.b, target, side)))
    setLeds((ls) => ls.filter((l) => !onRail(l.anode, target, side) && !onRail(l.cathode, target, side)))
    setCapacitors((cs) => cs.filter((c) => !onRail(c.a, target, side) && !onRail(c.b, target, side)))
    setPots((ps) => ps.filter((p) => !potPins(p.pos).some((q) => onRail(q, target, side))))
    setSlideSwitches((ss) => ss.filter((s) => !potPins(s.pos).some((q) => onRail(q, target, side))))
    setRemoveHover(null)
  }

  const restoreRail = (boardId: string, side: RailSide) => {
    const target = boards.find((b) => b.id === boardId)
    if (!target) return
    const nextBoard: Board = {
      ...target,
      topRail: side === 'top' ? true : target.topRail,
      bottomRail: side === 'bottom' ? true : target.bottomRail,
    }
    if (boardsOverlap(nextBoard, boards, boardId)) return
    recordUndo(`Restore ${side} rail`)
    setBoards((bs) => bs.map((b) => (b.id === boardId ? nextBoard : b)))
  }

  const rotateBoard = (id: string) => {
    const target = boards.find((b) => b.id === id)
    if (!target || target.kind !== 'rail') return
    const hasAttached =
      wires.some((w) => onBoard(w.pts[0], target) || onBoard(w.pts[w.pts.length - 1], target)) ||
      powerPins.some((p) => onBoard(p.pos, target)) ||
      resistors.some((r) => onBoard(r.a, target) || onBoard(r.b, target)) ||
      leds.some((l) => onBoard(l.anode, target) || onBoard(l.cathode, target)) ||
      capacitors.some((c) => onBoard(c.a, target) || onBoard(c.b, target))
    if (hasAttached) {
      showToast('Remove attached wires/parts from the strip before rotating', true)
      return
    }
    const nextRotation: BoardRotation = target.rotation === 90 ? 0 : 90
    const nextShape: BoardShape = { topRail: true, bottomRail: false, kind: 'rail', rotation: nextRotation }
    const snapped = snapBoard({ x: target.x, y: target.y }, nextShape, boards, id)
    const candidate: Board = { ...target, x: snapped.pos.x, y: snapped.pos.y, rotation: nextRotation }
    if (boardsOverlap(candidate, boards, id)) {
      showToast('Not enough free space to rotate strip here', true)
      return
    }
    recordUndo('Rotate bus strip')
    setBoards((bs) => bs.map((b) => (b.id === id ? candidate : b)))
  }

  const duplicateBoard = (id: string) => {
    const src = boards.find((b) => b.id === id)
    if (!src) return
    recordUndo(src.kind === 'rail' ? 'Duplicate bus strip' : 'Duplicate board')
    const slot = adjacentSlot(src, boards)
    const dx = slot.x - src.x
    const dy = slot.y - src.y
    const copy: Board = {
      id: nextBoardId(),
      x: slot.x,
      y: slot.y,
      topRail: src.topRail,
      bottomRail: src.bottomRail,
      ...(src.kind ? { kind: src.kind } : {}),
      ...(src.rotation ? { rotation: src.rotation } : {}),
    }
    const clonedParts = parts
      .filter((p) => onBoard({ x: p.x, y: p.y }, src))
      .map((p) => {
        const c = p.clone()
        c.x += dx
        c.y += dy
        return c
      })
    const clonedWires = wires
      .filter((w) => onBoard(w.pts[0], src) && onBoard(w.pts[w.pts.length - 1], src))
      .map((w) => ({ color: w.color, pts: w.pts.map((pt) => ({ x: pt.x + dx, y: pt.y + dy })) }))
    const clonedPower = powerPins
      .filter((p) => onBoard(p.pos, src))
      .map((p) => ({ id: nextCompId('pwr'), level: p.level, pos: { x: p.pos.x + dx, y: p.pos.y + dy } }))
    const clonedResistors = resistors
      .filter((r) => onBoard(r.a, src) && onBoard(r.b, src))
      .map((r) => ({ id: nextCompId('r'), ohms: r.ohms, a: { x: r.a.x + dx, y: r.a.y + dy }, b: { x: r.b.x + dx, y: r.b.y + dy } }))
    const clonedLeds = leds
      .filter((l) => onBoard(l.anode, src) && onBoard(l.cathode, src))
      .map((l) => ({
        id: nextCompId('led'),
        color: l.color,
        anode: { x: l.anode.x + dx, y: l.anode.y + dy },
        cathode: { x: l.cathode.x + dx, y: l.cathode.y + dy },
      }))
    const clonedCaps = capacitors
      .filter((c) => onBoard(c.a, src) && onBoard(c.b, src))
      .map((c) => ({
        id: nextCompId('cap'),
        value: c.value,
        a: { x: c.a.x + dx, y: c.a.y + dy },
        b: { x: c.b.x + dx, y: c.b.y + dy },
      }))
    const clonedPots = pots
      .filter((p) => onBoard(p.pos, src))
      .map((p) => ({
        id: nextCompId('pot'),
        maxOhms: p.maxOhms,
        wiper: p.wiper,
        pos: { x: p.pos.x + dx, y: p.pos.y + dy },
      }))
    const clonedSlides = slideSwitches
      .filter((s) => onBoard(s.pos, src))
      .map((s) => ({
        id: nextCompId('sw'),
        side: s.side,
        pos: { x: s.pos.x + dx, y: s.pos.y + dy },
      }))

    setBoards((bs) => [...bs, copy])
    if (clonedParts.length) setParts((ps) => [...ps, ...clonedParts])
    if (clonedWires.length) setWires((ws) => [...ws, ...clonedWires])
    if (clonedPower.length) setPowerPins((ps) => [...ps, ...clonedPower])
    if (clonedResistors.length) setResistors((rs) => [...rs, ...clonedResistors])
    if (clonedLeds.length) setLeds((ls) => [...ls, ...clonedLeds])
    if (clonedCaps.length) setCapacitors((cs) => [...cs, ...clonedCaps])
    if (clonedPots.length) setPots((ps) => [...ps, ...clonedPots])
    if (clonedSlides.length) setSlideSwitches((ss) => [...ss, ...clonedSlides])
    setSelectedBoardId(copy.id)
  }

  const deleteBoard = (id: string) => {
    const target = boards.find((b) => b.id === id)
    if (!target) return
    recordUndo('Delete board')
    setBoards((bs) => bs.filter((b) => b.id !== id))
    setParts((ps) => ps.filter((p) => !onBoard({ x: p.x, y: p.y }, target)))
    setWires((ws) => ws.filter((w) => !onBoard(w.pts[0], target) && !onBoard(w.pts[w.pts.length - 1], target)))
    setPowerPins((ps) => ps.filter((p) => !onBoard(p.pos, target)))
    setResistors((rs) => rs.filter((r) => !onBoard(r.a, target) && !onBoard(r.b, target)))
    setLeds((ls) => ls.filter((l) => !onBoard(l.anode, target) && !onBoard(l.cathode, target)))
    setCapacitors((cs) => cs.filter((c) => !onBoard(c.a, target) && !onBoard(c.b, target)))
    setPots((ps) => ps.filter((p) => !onBoard(p.pos, target)))
    setSlideSwitches((ss) => ss.filter((s) => !onBoard(s.pos, target)))
    if (selectedBoardId === id) setSelectedBoardId(null)
  }

  const eeproms = useMemo(() => parts.filter(isMemoryIC), [parts])

  const probeLabelFor = (probe: LogicProbe): string => {
    for (const part of parts) {
      if (part instanceof DipIC) {
        for (const pinDef of part.def.pins) {
          if (same(part.pinHole(pinDef.pin), probe.pos)) {
            return `CH${probe.channelNum} · ${part.def.id} ${pinDef.label}`
          }
        }
      }
    }
    const h = holeAt(probe.pos, boards)
    return h ? `CH${probe.channelNum} · ${h.boardId} (${h.localX},${h.localY})` : `CH${probe.channelNum}`
  }

  const waveformChannels: WaveformChannel[] = useMemo(() => {
    void waveTick
    return probes.map((probe) => {
      const st = waveBuffersRef.current.get(probe.id)
      return {
        id: probe.id,
        label: probeLabelFor(probe),
        color: probe.color,
        samples: st ? st.buf.toArray() : [],
        capacity: WAVEFORM_CAPACITY,
        freqHz: st?.freqHz ?? null,
      }
    })
  }, [waveTick, probes, parts, boards])

  const analysisBundle = useMemo(() => {
    if (viewMode !== 'schematic' && !showDsaInspector) return null
    if (simData) {
      return {
        netlist: simData.netlist,
        schematic: buildSchematicLayout(simData.netlist, simData.snapshot.netStates),
      }
    }
    const potResistors = pots.flatMap((pot) => {
      const [a, w, b] = potPins(pot.pos)
      const rAW = Math.max(100, Math.round(pot.maxOhms * pot.wiper))
      const rWB = Math.max(100, Math.round(pot.maxOhms * (1 - pot.wiper)))
      return [
        { id: `${pot.id}_aw`, a, b: w, ohms: rAW },
        { id: `${pot.id}_wb`, a: w, b, ohms: rWB },
      ]
    })
    const slideWires = slideSwitches.map((sw) => {
      const [left, center, right] = potPins(sw.pos)
      return { pts: sw.side === 'left' ? [left, center] : [center, right] }
    })
    const nl = extractNetlist({
      boards,
      wires: [...wires, ...slideWires],
      parts,
      powerSources: powerPins,
      resistors: [...resistors, ...potResistors],
      leds,
      capacitors,
    })
    return { netlist: nl, schematic: buildSchematicLayout(nl) }
  }, [viewMode, showDsaInspector, simData, boards, wires, parts, powerPins, resistors, pots, slideSwitches, leds, capacitors])

  const schematic = analysisBundle?.schematic ?? null

  const handleLoadPreset = (presetId: string) => {
    const preset = CIRCUIT_PRESETS.find((p) => p.id === presetId)
    if (!preset) return
    recordUndo(`Load preset: ${preset.name}`)
    const state = preset.build()
    clearTools()
    setSimRunning(false)
    setShowPresets(false)
    setSelectedBoardId(null)
    setBoards(state.boards)
    setWires(state.wires)
    setParts(state.parts)
    setPowerPins(state.powerPins)
    setResistors(state.resistors)
    setCapacitors(state.capacitors)
    setPots(state.pots)
    setSlideSwitches(state.slideSwitches)
    setLeds(state.leds)
    boardSeq = Math.max(boardSeq, state.boards.length + 10)
    compSeq = Math.max(compSeq, 40)
    setView(fit(state.boards))
    showToast(`Loaded "${preset.name}" — press ▶ Simulate to run`)
  }

  const openEepromProgrammer = (ic: DipIC) => {
    const live = simRef.current.getICState<ByteMemoryState>(ic.instanceId)
    if (live?.memory instanceof Uint8Array) {
      ic.programmedState = { memory: new Uint8Array(live.memory) }
    }
    setEditingEeprom(ic)
  }

  const handleExportCircuit = () => {
    // Capture any live EEPROM/SRAM writes from the simulator before serializing.
    for (const part of parts) {
      if (isMemoryIC(part)) {
        const live = simRef.current.getICState<ByteMemoryState>(part.instanceId)
        if (live?.memory instanceof Uint8Array) {
          part.programmedState = { memory: new Uint8Array(live.memory) }
        }
      }
    }
    const json = serializeCircuit({
      boards,
      wires,
      parts,
      powerPins,
      resistors,
      capacitors,
      pots,
      slideSwitches,
      leds,
    })
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `circuit-${new Date().toISOString().slice(0, 10)}.boardlogic.json`
    a.click()
    URL.revokeObjectURL(url)
    showToast(`Exported ${boards.length} board${boards.length === 1 ? '' : 's'}, ${parts.length} parts, ${wires.length} wires`)
  }

  const handleImportCircuit = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const { state, warnings } = deserializeCircuit(text)
      recordUndo(`Import ${file.name}`)
      clearTools()
      setSimRunning(false)
      setSelectedBoardId(null)
      setBoards(state.boards)
      setWires(state.wires)
      setParts(state.parts)
      setPowerPins(state.powerPins)
      setResistors(state.resistors)
      setCapacitors(state.capacitors)
      setPots(state.pots)
      setSlideSwitches(state.slideSwitches)
      setLeds(state.leds)
      // Advance ID counters past any imported IDs to avoid collisions.
      boardSeq = Math.max(boardSeq, state.boards.length + 10)
      compSeq = Math.max(
        compSeq,
        state.powerPins.length + state.resistors.length + state.capacitors.length + state.pots.length + state.slideSwitches.length + state.leds.length + 10,
      )
      setView(fit(state.boards))
      const suffix = warnings.length ? ` (${warnings.length} warning${warnings.length > 1 ? 's' : ''})` : ''
      showToast(`Imported ${file.name}: ${state.boards.length} board${state.boards.length === 1 ? '' : 's'}, ${state.parts.length} parts${suffix}`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to import circuit file.', true)
    }
  }

  const probeInfo = useMemo(() => {
    if (!mouseHole || !simData) return null
    const netId = simData.netlist.holeToNet.get(mouseHole.key)
    const level: LogicLevel = netId ? simData.snapshot.netStates.get(netId) ?? 'Z' : 'Z'
    let pinInfo: string | null = null
    for (const part of parts) {
      if (part instanceof DipIC) {
        for (const pinDef of part.def.pins) {
          if (same(part.pinHole(pinDef.pin), mouseHole)) {
            const rc = part.def.id === 'NE555' ? simRef.current.getRCTiming(part.instanceId) : undefined
            const freq = rc ? ` · ${rc.frequencyHz >= 1000 ? `${(rc.frequencyHz / 1000).toFixed(2)} kHz` : `${rc.frequencyHz.toFixed(2)} Hz`}` : ''
            pinInfo = `${part.def.id} pin ${pinDef.pin} (${pinDef.label})${freq}`
            break
          }
        }
      } else if (part instanceof SevenSegDisplay) {
        for (let pin = 1; pin <= 10; pin++) {
          if (same(part.pinHole(pin), mouseHole)) {
            const label = pin === 3 || pin === 8 ? part.kind : SEVEN_SEG_PINS[pin]
            pinInfo = `7-Seg (${part.kind}) pin ${pin} (${label})`
            break
          }
        }
      }
      if (pinInfo) break
    }
    return {
      boardId: mouseHole.boardId,
      level,
      pinInfo,
      holeCount: netId ? simData.netlist.netToHoles.get(netId)?.length ?? 0 : 0,
    }
  }, [mouseHole, simData, parts])

  // Live Union-Find Net Highlighting: hover any hole in Simulating mode to glow every hole & wire in that net
  const hoveredNetOverlay = useMemo(() => {
    if (!simRunning || !simData || !mouseHole) return null
    const netId = simData.netlist.holeToNet.get(mouseHole.key)
    if (!netId) return null
    const holeKeys = simData.netlist.netToHoles.get(netId)
    if (!holeKeys || holeKeys.length === 0) return null

    const level: LogicLevel = simData.snapshot.netStates.get(netId) ?? 'Z'
    const color =
      level === '1' || level === 'W1'
        ? '#34d399'
        : level === '0' || level === 'W0'
          ? '#38bdf8'
          : level === 'X'
            ? '#ef4444'
            : '#fbbf24'

    const boardMap = new Map(boards.map((b) => [b.id, b]))
    const pts: Pt[] = []
    for (const k of holeKeys) {
      const [bId, lxStr, lyStr] = k.split(':')
      const b = boardMap.get(bId)
      if (!b) continue
      pts.push({ x: b.x + Number(lxStr), y: b.y + Number(lyStr) })
    }

    const wireIndices = new Set<number>()
    wires.forEach((w, idx) => {
      const h0 = holeAt(w.pts[0], boards)
      const h1 = holeAt(w.pts[w.pts.length - 1], boards)
      if ((h0 && simData.netlist.holeToNet.get(h0.key) === netId) || (h1 && simData.netlist.holeToNet.get(h1.key) === netId)) {
        wireIndices.add(idx)
      }
    })

    return { netId, color, pts, wireIndices }
  }, [simRunning, simData, mouseHole, boards, wires])

  // Short-Circuit & Bus-Contention Smoke Warning overlays (recover cleanly once wire is removed)
  const smokeOverlays = useMemo(() => {
    if (!simRunning || !simData) return []
    const badNets = new Set<string>()
    const badIcs = new Set<string>()
    const reasons = new Map<string, string>()

    for (const d of simData.snapshot.diagnostics) {
      if (d.code !== 'SHORT_VCC_GND' && d.code !== 'BUS_CONTENTION') continue
      const tag = d.code === 'SHORT_VCC_GND' ? 'SHORT' : 'CONTENTION'
      for (const nid of d.netIds ?? []) {
        badNets.add(nid)
        reasons.set(nid, tag)
      }
      for (const icId of d.icIds ?? []) {
        badIcs.add(icId)
        reasons.set(icId, tag)
      }
    }
    if (badNets.size === 0 && badIcs.size === 0) return []

    const out: { id: string; x: number; y: number; w: number; h: number; label: string }[] = []
    const coveredNets = new Set<string>()

    for (const part of parts) {
      if (!(part instanceof DipIC)) continue
      const extracted = simData.netlist.ics.find((ic) => ic.instanceId === part.instanceId)
      let hitTag: string | undefined = badIcs.has(part.instanceId) ? reasons.get(part.instanceId) : undefined
      if (extracted) {
        for (const nid of Object.values(extracted.pinToNet)) {
          if (nid && badNets.has(nid)) {
            hitTag = reasons.get(nid) ?? 'SHORT'
            coveredNets.add(nid)
          }
        }
      }
      if (hitTag) {
        out.push({
          id: part.instanceId,
          x: part.x + (part.pinsPerSide - 1) / 2,
          y: part.y - part.rowSpan / 2,
          w: part.pinsPerSide + 0.4,
          h: part.rowSpan + 0.6,
          label: hitTag,
        })
      }
    }

    // If a VCC-GND short doesn't touch any IC, show smoke directly over the shorted power pin
    for (const pp of powerPins) {
      const h = holeAt(pp.pos, boards)
      const nid = h ? simData.netlist.holeToNet.get(h.key) : undefined
      if (nid && badNets.has(nid) && !coveredNets.has(nid)) {
        coveredNets.add(nid)
        out.push({
          id: `pwr-${pp.id}`,
          x: pp.pos.x,
          y: pp.pos.y,
          w: 2.2,
          h: 2.2,
          label: 'SHORT',
        })
      }
    }
    return out
  }, [simRunning, simData, parts, powerPins, boards])

  const selectedBoard = boards.find((b) => b.id === selectedBoardId) ?? null
  const canRestoreTop = selectedBoard ? !selectedBoard.topRail && !boardsOverlap({ ...selectedBoard, topRail: true }, boards, selectedBoard.id) : false
  const canRestoreBottom = selectedBoard
    ? !selectedBoard.bottomRail && !boardsOverlap({ ...selectedBoard, bottomRail: true }, boards, selectedBoard.id)
    : false

  const placingAnyBoard = placingBoard || placingRail
  const placedShape: BoardShape = placingRail
    ? { topRail: true, bottomRail: false, kind: 'rail', rotation: railRotation }
    : { topRail: true, bottomRail: true, kind: 'breadboard', rotation: 0 }
  const placedSize = boardBounds({ x: 0, y: 0, ...placedShape })
  const placedW = placedSize.right - placedSize.left
  const placedH = placedSize.bottom - placedSize.top
  const placedSnap = placingAnyBoard
    ? snapBoard({ x: mouse.x - placedW / 2, y: mouse.y - placedH / 2 }, placedShape, boards)
    : null
  const placedValid = placedSnap ? !boardsOverlap({ ...placedSnap.pos, ...placedShape }, boards) : false

  const drawPart = (part: DipPart, i: number) => {
    const highlighted = !simRunning && removing && removeHover?.kind === 'part' && removeHover.part === part
    const isMem = isMemoryIC(part)
    return (
      <g
        key={i}
        transform={`translate(${part.x} ${part.y})`}
        className={simRunning ? undefined : removing ? 'cursor-pointer' : 'cursor-grab'}
        pointerEvents={tool || placeTool || held || placingBoard ? 'none' : undefined}
        onPointerEnter={!simRunning && removing ? () => setRemoveHover({ kind: 'part', part }) : undefined}
        onPointerLeave={
          !simRunning && removing
            ? () => setRemoveHover((h) => (h?.kind === 'part' && h.part === part ? null : h))
            : undefined
        }
        onDoubleClick={
          isMem && !removing
            ? (e) => {
                e.stopPropagation()
                openEepromProgrammer(part)
              }
            : undefined
        }
        onPointerDown={(e) => {
          if (simRunning || e.button !== 0 || spaceDown.current) return
          e.stopPropagation()
          if (removing) {
            recordUndo('Remove part')
            setParts((ps) => ps.filter((q) => q !== part))
            setRemoveHover(null)
            return
          }
          const beforeSnapshot = captureSnapshot()
          setParts((ps) => ps.filter((q) => q !== part))
          setHeld({ part, from: { x: part.x, y: part.y }, beforeSnapshot })
        }}
        onContextMenu={(e) => {
          if (simRunning) return
          e.preventDefault()
          recordUndo('Remove part')
          setParts((ps) => ps.filter((q) => q !== part))
        }}
      >
        <g pointerEvents={!simRunning && removing ? 'none' : undefined}>{part.body(refresh)}</g>
        {isMem && !removing && (
          <title>{part.def.id} ({part.def.name}) — Double-click to import .bin or edit hex</title>
        )}
        {!simRunning && removing && (
          <rect
            x={-0.55}
            y={-part.rowSpan - 0.5}
            width={part.pinsPerSide + 0.1}
            height={part.rowSpan + 1.0}
            rx={0.22}
            fill={highlighted ? '#ef4444' : 'transparent'}
            fillOpacity={highlighted ? 0.28 : 0}
            stroke={highlighted ? '#ef4444' : 'none'}
            strokeWidth={0.2}
          />
        )}
      </g>
    )
  }

  const finish = (end: Pt) => {
    if (!tool || !path.length || same(path[0], end) || !free(end)) return
    recordUndo('Add wire')
    setWires((ws) => [...ws, { pts: [...path, end], color: tool }])
    setPath([])
  }

  const diagnostics = simData?.snapshot.diagnostics ?? []
  const errorCount = diagnostics.filter((d) => d.severity === 'error').length
  const warnCount = diagnostics.filter((d) => d.severity === 'warning').length
  const activeGuides: SnapGuide[] = dragVisual?.guides ?? (placingBoard && placedValid ? placedSnap?.guides ?? [] : [])
  const grid = view.k < 8 ? view.k * 10 : view.k
  const fitBase = fit(boards).k || 1

  return (
    <div
      ref={ref}
      className={`h-full w-full touch-none select-none bg-[#16181d] ${
        tool || placeTool || placingBoard || removing ? 'cursor-crosshair' : 'active:cursor-grabbing'
      }`}
      style={{
        backgroundImage: 'radial-gradient(circle, #2c3039 1.2px, transparent 1.2px)',
        backgroundSize: `${grid}px ${grid}px`,
        backgroundPosition: `${view.x}px ${view.y}px`,
      }}
      onPointerDown={(e) => {
        if (e.button === 1 || (e.button === 0 && spaceDown.current)) {
          e.preventDefault()
          e.currentTarget.setPointerCapture(e.pointerId)
          pan.current = { x: e.clientX, y: e.clientY }
          return
        }
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)

        if (placingProbe) {
          const p = toWorld(e)
          const h = holeAt(p, boards)
          if (h) {
            const chNum = ++probeSeq
            const color = PROBE_COLORS[(chNum - 1) % PROBE_COLORS.length]
            const newProbe: LogicProbe = {
              id: `probe-${chNum}`,
              channelNum: chNum,
              color,
              pos: { x: h.x, y: h.y },
            }
            setProbes((ps) => [...ps, newProbe])
            setPlacingProbe(false)
            setShowWaveforms(true)
            setWaveTick((t) => t + 1)
          } else {
            pan.current = { x: e.clientX, y: e.clientY }
          }
          return
        }
        if (simRunning || removing) {
          pan.current = { x: e.clientX, y: e.clientY }
          return
        }
        if (placingAnyBoard && placedSnap) {
          if (placedValid) {
            recordUndo(placingRail ? 'Add bus strip' : 'Add board')
            const added: Board = placingRail
              ? { id: nextBoardId(), x: placedSnap.pos.x, y: placedSnap.pos.y, topRail: true, bottomRail: false, kind: 'rail', rotation: railRotation }
              : makeBoard(placedSnap.pos.x, placedSnap.pos.y)
            setBoards((bs) => [...bs, added])
            setSelectedBoardId(added.id)
            setPlacingBoard(false)
            setPlacingRail(false)
          }
          return
        }
        if (held) {
          if (fits(held.part)) {
            if (held.beforeSnapshot) {
              if (!held.from || held.part.x !== held.from.x || held.part.y !== held.from.y) {
                recordUndo('Move part', held.beforeSnapshot)
              }
            } else {
              recordUndo(held.part instanceof DipIC ? `Place ${held.part.def.id}` : 'Place part')
            }
            setParts((ps) => [...ps, held.part])
            setHeld(null)
          }
          return
        }

        const p = toWorld(e)

        // Place Power Pin / Resistor / LED / Capacitor / Potentiometer / Slide Switch tools
        if (placeTool) {
          const h = holeAt(p, boards)
          if (placeTool.kind === 'pot') {
            if (h && potFits(h)) {
              recordUndo('Add potentiometer')
              setPots((ps) => [...ps, { id: nextCompId('pot'), pos: { x: h.x, y: h.y }, maxOhms: placeTool.maxOhms, wiper: 0.5 }])
            } else {
              pan.current = { x: e.clientX, y: e.clientY }
            }
            return
          }
          if (placeTool.kind === 'slide') {
            if (h && potFits(h)) {
              recordUndo('Add SPDT switch')
              setSlideSwitches((ss) => [...ss, { id: nextCompId('sw'), pos: { x: h.x, y: h.y }, side: 'left' }])
            } else {
              pan.current = { x: e.clientX, y: e.clientY }
            }
            return
          }
          if (!h || !free(h)) {
            pan.current = { x: e.clientX, y: e.clientY }
            return
          }
          if (placeTool.kind === 'power') {
            recordUndo(placeTool.level === '1' ? 'Add +5V pin' : 'Add GND pin')
            setPowerPins((ps) => [...ps, { id: nextCompId('pwr'), pos: { x: h.x, y: h.y }, level: placeTool.level }])
          } else if (placeTool.kind === 'resistor') {
            if (!placeTool.start) {
              setPlaceTool({ ...placeTool, start: { x: h.x, y: h.y } })
            } else if (!same(placeTool.start, h)) {
              recordUndo('Add resistor')
              setResistors((rs) => [...rs, { id: nextCompId('r'), a: placeTool.start!, b: { x: h.x, y: h.y }, ohms: placeTool.ohms }])
              setPlaceTool({ ...placeTool, start: undefined })
            }
          } else if (placeTool.kind === 'led') {
            if (!placeTool.start) {
              setPlaceTool({ ...placeTool, start: { x: h.x, y: h.y } })
            } else if (!same(placeTool.start, h)) {
              recordUndo('Add LED')
              setLeds((ls) => [...ls, { id: nextCompId('led'), anode: placeTool.start!, cathode: { x: h.x, y: h.y }, color: placeTool.color }])
              setPlaceTool({ ...placeTool, start: undefined })
            }
          } else if (placeTool.kind === 'capacitor') {
            if (!placeTool.start) {
              setPlaceTool({ ...placeTool, start: { x: h.x, y: h.y } })
            } else if (!same(placeTool.start, h)) {
              recordUndo('Add capacitor')
              setCapacitors((cs) => [...cs, { id: nextCompId('cap'), a: placeTool.start!, b: { x: h.x, y: h.y }, value: placeTool.value }])
              setPlaceTool({ ...placeTool, start: undefined })
            }
          }
          return
        }

        if (tool) {
          const h = holeAt(p, boards)
          if (last) {
            const q = orth(last, p)
            if (!same(q, last)) setPath([...path, q])
            else if (path.length > 1 && same(holeAt(last, boards) ?? p, last) && free(last)) {
              recordUndo('Add wire')
              setWires((ws) => [...ws, { pts: path, color: tool }])
              setPath([])
            }
          } else if (h && free(h)) setPath([h])
          else pan.current = { x: e.clientX, y: e.clientY }
          return
        }

        const hitBoard = boardAt(p, boards)
        if (hitBoard) {
          setSelectedBoardId(hitBoard.id)
          boardDrag.current = {
            boardId: hitBoard.id,
            startClient: { x: e.clientX, y: e.clientY },
            offset: { x: p.x - hitBoard.x, y: p.y - hitBoard.y },
            dragging: false,
            origBoard: { ...hitBoard },
            origParts: parts
              .filter((pt) => onBoard({ x: pt.x, y: pt.y }, hitBoard))
              .map((part) => ({ part, x: part.x, y: part.y })),
            origWires: wires,
            origPower: powerPins,
            origResistors: resistors,
            origLeds: leds,
            origCaps: capacitors,
            origPots: pots,
            origSlides: slideSwitches,
            beforeSnapshot: captureSnapshot(),
            valid: true,
            guides: [],
          }
        } else {
          setSelectedBoardId(null)
          pan.current = { x: e.clientX, y: e.clientY }
        }
      }}
      onPointerMove={(e) => {
        const w = toWorld(e)
        setMouse(w)

        if (held) {
          const b = boardAt(w, boards)
          held.part.x = Math.round(w.x - (held.part.pinsPerSide - 1) / 2)
          held.part.y = b ? held.part.snapY(b.y) : Math.round(w.y)
        }

        const drag = boardDrag.current
        if (drag) {
          if (!drag.dragging) {
            if (Math.hypot(e.clientX - drag.startClient.x, e.clientY - drag.startClient.y) < 4) return
            drag.dragging = true
          }
          const raw = { x: w.x - drag.offset.x, y: w.y - drag.offset.y }
          const shape: BoardShape = {
            topRail: drag.origBoard.topRail,
            bottomRail: drag.origBoard.bottomRail,
            kind: drag.origBoard.kind,
            rotation: drag.origBoard.rotation,
          }
          const { pos, guides } = snapBoard(raw, shape, boards, drag.boardId)
          const valid = !boardsOverlap({ ...pos, ...shape }, boards, drag.boardId)
          const dx = pos.x - drag.origBoard.x
          const dy = pos.y - drag.origBoard.y
          drag.valid = valid
          drag.guides = valid ? guides : []

          setBoards((bs) => bs.map((b) => (b.id === drag.boardId ? { ...b, x: pos.x, y: pos.y } : b)))
          for (const op of drag.origParts) {
            op.part.x = op.x + dx
            op.part.y = op.y + dy
          }
          setParts((ps) => [...ps])
          setWires(shiftWiresForBoard(drag.origWires, drag.origBoard, dx, dy))
          setPowerPins(
            drag.origPower.map((pp) =>
              onBoard(pp.pos, drag.origBoard) ? { ...pp, pos: { x: pp.pos.x + dx, y: pp.pos.y + dy } } : pp,
            ),
          )
          setResistors(
            drag.origResistors.map((r) => ({
              ...r,
              a: onBoard(r.a, drag.origBoard) ? { x: r.a.x + dx, y: r.a.y + dy } : r.a,
              b: onBoard(r.b, drag.origBoard) ? { x: r.b.x + dx, y: r.b.y + dy } : r.b,
            })),
          )
          setLeds(
            drag.origLeds.map((l) => ({
              ...l,
              anode: onBoard(l.anode, drag.origBoard) ? { x: l.anode.x + dx, y: l.anode.y + dy } : l.anode,
              cathode: onBoard(l.cathode, drag.origBoard) ? { x: l.cathode.x + dx, y: l.cathode.y + dy } : l.cathode,
            })),
          )
          setCapacitors(
            drag.origCaps.map((c) => ({
              ...c,
              a: onBoard(c.a, drag.origBoard) ? { x: c.a.x + dx, y: c.a.y + dy } : c.a,
              b: onBoard(c.b, drag.origBoard) ? { x: c.b.x + dx, y: c.b.y + dy } : c.b,
            })),
          )
          setPots(
            drag.origPots.map((pot) =>
              onBoard(pot.pos, drag.origBoard) ? { ...pot, pos: { x: pot.pos.x + dx, y: pot.pos.y + dy } } : pot,
            ),
          )
          setSlideSwitches(
            drag.origSlides.map((sw) =>
              onBoard(sw.pos, drag.origBoard) ? { ...sw, pos: { x: sw.pos.x + dx, y: sw.pos.y + dy } } : sw,
            ),
          )
          setDragVisual({ boardId: drag.boardId, valid, guides: drag.guides })
          return
        }

        const p = pan.current
        if (!p) return
        setView((v) => ({ ...v, x: v.x + e.clientX - p.x, y: v.y + e.clientY - p.y }))
        pan.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerUp={(e) => {
        pan.current = null
        const drag = boardDrag.current
        if (drag) {
          if (drag.dragging && !drag.valid) {
            restoreBoardDrag(drag)
          } else if (drag.dragging) {
            const cur = boards.find((b) => b.id === drag.boardId)
            if (cur && (cur.x !== drag.origBoard.x || cur.y !== drag.origBoard.y)) {
              recordUndo('Move board', drag.beforeSnapshot)
            }
          }
          boardDrag.current = null
          setDragVisual(null)
          return
        }
        if (held?.from && fits(held.part)) {
          if (held.beforeSnapshot && (held.part.x !== held.from.x || held.part.y !== held.from.y)) {
            recordUndo('Move part', held.beforeSnapshot)
          }
          setParts((ps) => [...ps, held.part])
          setHeld(null)
          return
        }
        const h = holeAt(toWorld(e), boards)
        if (h && path.length === 1 && !same(h, path[0])) finish(h)
      }}
    >
      {viewMode === 'schematic' && schematic ? (
        <SchematicView schematic={schematic} simRunning={simRunning} />
      ) : (
        <svg className="h-full w-full">
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          {boards.map((b) => {
            const isSelected = !simRunning && !removing && selectedBoardId === b.id
            const isDragging = dragVisual?.boardId === b.id
            const invalid = isDragging && !dragVisual.valid
            const zb = boardBounds({ x: 0, y: 0, topRail: b.topRail, bottomRail: b.bottomRail, kind: b.kind, rotation: b.rotation })
            const top = zb.top
            const width = zb.right - zb.left
            const height = zb.bottom - zb.top
            const isStandaloneRail = b.kind === 'rail'
            const topHover = !simRunning && removing && removeHover?.kind === 'rail' && removeHover.boardId === b.id && removeHover.side === 'top'
            const botHover = !simRunning && removing && removeHover?.kind === 'rail' && removeHover.boardId === b.id && removeHover.side === 'bottom'
            return (
              <g
                key={b.id}
                transform={`translate(${b.x} ${b.y})`}
                className={!simRunning && !tool && !placeTool && !held && !placingAnyBoard && !removing ? 'cursor-grab' : undefined}
                opacity={invalid ? 0.55 : 1}
              >
                <Breadboard topRail={b.topRail} bottomRail={b.bottomRail} kind={b.kind} rotation={b.rotation} />
                {(isSelected || invalid) && (
                  <rect
                    x={-0.15}
                    y={top - 0.15}
                    width={width + 0.3}
                    height={height + 0.3}
                    rx={0.65}
                    fill={invalid ? '#ef4444' : 'none'}
                    fillOpacity={invalid ? 0.18 : 0}
                    stroke={invalid ? '#ef4444' : '#38bdf8'}
                    strokeWidth={0.22}
                    pointerEvents="none"
                  />
                )}
                {removing && isStandaloneRail && (
                  <rect
                    x={0}
                    y={0}
                    width={width}
                    height={height}
                    rx={0.45}
                    className="cursor-pointer"
                    fill={topHover ? '#ef4444' : 'transparent'}
                    fillOpacity={topHover ? 0.26 : 0}
                    stroke={topHover ? '#ef4444' : 'none'}
                    strokeWidth={0.25}
                    onPointerEnter={() => setRemoveHover({ kind: 'rail', boardId: b.id, side: 'top' })}
                    onPointerLeave={() =>
                      setRemoveHover((h) => (h?.kind === 'rail' && h.boardId === b.id && h.side === 'top' ? null : h))
                    }
                    onPointerDown={(e) => {
                      if (e.button !== 0 || spaceDown.current) return
                      e.stopPropagation()
                      deleteBoard(b.id)
                      setRemoveHover(null)
                    }}
                  />
                )}
                {removing && !isStandaloneRail && b.topRail && (
                  <rect
                    x={0}
                    y={0}
                    width={BOARD_W}
                    height={RAIL_H}
                    rx={0.45}
                    className="cursor-pointer"
                    fill={topHover ? '#ef4444' : 'transparent'}
                    fillOpacity={topHover ? 0.26 : 0}
                    stroke={topHover ? '#ef4444' : 'none'}
                    strokeWidth={0.25}
                    onPointerEnter={() => setRemoveHover({ kind: 'rail', boardId: b.id, side: 'top' })}
                    onPointerLeave={() =>
                      setRemoveHover((h) => (h?.kind === 'rail' && h.boardId === b.id && h.side === 'top' ? null : h))
                    }
                    onPointerDown={(e) => {
                      if (e.button !== 0 || spaceDown.current) return
                      e.stopPropagation()
                      removeRail(b.id, 'top')
                    }}
                  />
                )}
                {removing && !isStandaloneRail && b.bottomRail && (
                  <rect
                    x={0}
                    y={BOARD_H - RAIL_H}
                    width={BOARD_W}
                    height={RAIL_H}
                    rx={0.45}
                    className="cursor-pointer"
                    fill={botHover ? '#ef4444' : 'transparent'}
                    fillOpacity={botHover ? 0.26 : 0}
                    stroke={botHover ? '#ef4444' : 'none'}
                    strokeWidth={0.25}
                    onPointerEnter={() => setRemoveHover({ kind: 'rail', boardId: b.id, side: 'bottom' })}
                    onPointerLeave={() =>
                      setRemoveHover((h) => (h?.kind === 'rail' && h.boardId === b.id && h.side === 'bottom' ? null : h))
                    }
                    onPointerDown={(e) => {
                      if (e.button !== 0 || spaceDown.current) return
                      e.stopPropagation()
                      removeRail(b.id, 'bottom')
                    }}
                  />
                )}
              </g>
            )
          })}

          {placingAnyBoard && placedSnap && (
            <g transform={`translate(${placedSnap.pos.x} ${placedSnap.pos.y})`} opacity={placedValid ? 0.72 : 0.35} pointerEvents="none">
              <Breadboard {...placedShape} />
              <rect
                x={-0.15}
                y={-0.15}
                width={placedW + 0.3}
                height={placedH + 0.3}
                rx={0.65}
                fill={placedValid ? 'none' : '#ef4444'}
                fillOpacity={placedValid ? 0 : 0.25}
                stroke={placedValid ? '#38bdf8' : '#ef4444'}
                strokeWidth={0.25}
                strokeDasharray="1 0.6"
              />
            </g>
          )}

          {wires.map((w, i) => (
            <WireView
              key={i}
              {...w}
              removing={!simRunning && removing}
              highlighted={!simRunning && removing && removeHover?.kind === 'wire' && removeHover.index === i}
              netGlowColor={hoveredNetOverlay?.wireIndices.has(i) ? hoveredNetOverlay.color : undefined}
              onHover={(over) =>
                setRemoveHover((h) =>
                  over ? { kind: 'wire', index: i } : h?.kind === 'wire' && h.index === i ? null : h,
                )
              }
              onDelete={
                simRunning
                  ? undefined
                  : () => {
                      recordUndo('Remove wire')
                      setWires((ws) => ws.filter((_, j) => j !== i))
                      setRemoveHover(null)
                    }
              }
            />
          ))}

          {resistors.map((r) => (
            <ResistorView
              key={r.id}
              item={r}
              removing={!simRunning && removing}
              highlighted={!simRunning && removing && removeHover?.kind === 'resistor' && removeHover.id === r.id}
              onHover={(over) =>
                setRemoveHover((h) => (over ? { kind: 'resistor', id: r.id } : h?.kind === 'resistor' && h.id === r.id ? null : h))
              }
              onDelete={
                simRunning
                  ? undefined
                  : () => { recordUndo('Remove resistor'); setResistors((rs) => rs.filter((x) => x.id !== r.id)); setRemoveHover(null) }
              }
            />
          ))}

          {capacitors.map((c) => (
            <CapacitorView
              key={c.id}
              item={c}
              removing={!simRunning && removing}
              highlighted={!simRunning && removing && removeHover?.kind === 'capacitor' && removeHover.id === c.id}
              onHover={(over) =>
                setRemoveHover((h) => (over ? { kind: 'capacitor', id: c.id } : h?.kind === 'capacitor' && h.id === c.id ? null : h))
              }
              onDelete={
                simRunning
                  ? undefined
                  : () => { recordUndo('Remove capacitor'); setCapacitors((cs) => cs.filter((x) => x.id !== c.id)); setRemoveHover(null) }
              }
            />
          ))}

          {pots.map((pot) => (
            <PotentiometerView
              key={pot.id}
              item={pot}
              removing={!simRunning && removing}
              highlighted={!simRunning && removing && removeHover?.kind === 'pot' && removeHover.id === pot.id}
              onHover={(over) =>
                setRemoveHover((h) => (over ? { kind: 'pot', id: pot.id } : h?.kind === 'pot' && h.id === pot.id ? null : h))
              }
              onDelete={
                simRunning
                  ? undefined
                  : () => { recordUndo('Remove potentiometer'); setPots((ps) => ps.filter((x) => x.id !== pot.id)); setRemoveHover(null) }
              }
              onChangeWiper={(wiper) =>
                setPots((ps) => ps.map((x) => (x.id === pot.id ? { ...x, wiper } : x)))
              }
            />
          ))}

          {slideSwitches.map((sw) => (
            <SlideSwitchView
              key={sw.id}
              item={sw}
              removing={!simRunning && removing}
              highlighted={!simRunning && removing && removeHover?.kind === 'slide' && removeHover.id === sw.id}
              onHover={(over) =>
                setRemoveHover((h) => (over ? { kind: 'slide', id: sw.id } : h?.kind === 'slide' && h.id === sw.id ? null : h))
              }
              onDelete={
                simRunning
                  ? undefined
                  : () => { recordUndo('Remove SPDT switch'); setSlideSwitches((ss) => ss.filter((x) => x.id !== sw.id)); setRemoveHover(null) }
              }
              onToggle={() =>
                setSlideSwitches((ss) => ss.map((x) => (x.id === sw.id ? { ...x, side: x.side === 'left' ? 'right' : 'left' } : x)))
              }
            />
          ))}

          {leds.map((l) => {
            const st = simRunning && simData ? simRef.current.getLedState(l.id) : { status: 'off' as const, brightness: 0, currentMa: 0 }
            return (
              <LedView
                key={l.id}
                item={l}
                status={st.status}
                brightness={st.brightness}
                currentMa={st.currentMa}
                removing={!simRunning && removing}
                highlighted={!simRunning && removing && removeHover?.kind === 'led' && removeHover.id === l.id}
                onHover={(over) =>
                  setRemoveHover((h) => (over ? { kind: 'led', id: l.id } : h?.kind === 'led' && h.id === l.id ? null : h))
                }
                onDelete={
                  simRunning
                    ? undefined
                    : () => { recordUndo('Remove LED'); setLeds((ls) => ls.filter((x) => x.id !== l.id)); setRemoveHover(null) }
                }
              />
            )
          })}

          {powerPins.map((pp) => (
            <PowerPinView
              key={pp.id}
              item={pp}
              removing={!simRunning && removing}
              highlighted={!simRunning && removing && removeHover?.kind === 'power' && removeHover.id === pp.id}
              onHover={(over) =>
                setRemoveHover((h) => (over ? { kind: 'power', id: pp.id } : h?.kind === 'power' && h.id === pp.id ? null : h))
              }
              onDelete={
                simRunning
                  ? undefined
                  : () => { recordUndo('Remove power pin'); setPowerPins((ps) => ps.filter((x) => x.id !== pp.id)); setRemoveHover(null) }
              }
            />
          ))}

          {parts.map(drawPart)}
          {held && <g opacity={fits(held.part) ? 0.75 : 0.3}>{drawPart(held.part, -1)}</g>}

          {/* Independent Logic Analyzer Probes clipped onto breadboard holes */}
          {probes.map((probe) => (
            <g
              key={probe.id}
              transform={`translate(${probe.pos.x} ${probe.pos.y})`}
              className={removing ? 'cursor-pointer' : undefined}
              onPointerDown={
                removing
                  ? (e) => {
                      if (e.button !== 0) return
                      e.stopPropagation()
                      setProbes((ps) => ps.filter((x) => x.id !== probe.id))
                      waveBuffersRef.current.delete(probe.id)
                      setWaveTick((t) => t + 1)
                    }
                  : undefined
              }
            >
              <circle r={0.55} fill={probe.color} fillOpacity={0.28} stroke={probe.color} strokeWidth={0.18} />
              <circle r={0.22} fill={probe.color} />
              <rect x={-1.15} y={-1.55} width={2.3} height={0.95} rx={0.25} fill="#0f172a" stroke={probe.color} strokeWidth={0.12} />
              <text
                y={-0.86}
                textAnchor="middle"
                fill={probe.color}
                fontSize={0.58}
                fontWeight={700}
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                CH{probe.channelNum}
              </text>
            </g>
          ))}
          {placingProbe && mouseHole && (
            <g transform={`translate(${mouseHole.x} ${mouseHole.y})`} pointerEvents="none" opacity={0.85}>
              <circle r={0.62} fill="#fbbf24" fillOpacity={0.25} stroke="#fbbf24" strokeWidth={0.18} strokeDasharray="0.4 0.3" />
              <circle r={0.22} fill="#fbbf24" />
            </g>
          )}

          {/* Ghost previews for Power / Resistor / LED / Wire placement */}
          {placeTool?.kind === 'power' && mouseHole && free(mouseHole) && (
            <PowerPinView item={{ id: 'ghost', pos: mouseHole, level: placeTool.level }} ghost />
          )}
          {placeTool?.kind === 'resistor' && placeTool.start && (
            <ResistorView item={{ id: 'ghost', a: placeTool.start, b: mouseHole ?? mouse, ohms: placeTool.ohms }} ghost />
          )}
          {placeTool?.kind === 'led' && placeTool.start && (
            <LedView item={{ id: 'ghost', anode: placeTool.start, cathode: mouseHole ?? mouse, color: placeTool.color }} ghost />
          )}
          {placeTool?.kind === 'capacitor' && placeTool.start && (
            <CapacitorView item={{ id: 'ghost', a: placeTool.start, b: mouseHole ?? mouse, value: placeTool.value }} ghost />
          )}
          {placeTool?.kind === 'pot' && mouseHole && potFits(mouseHole) && (
            <PotentiometerView item={{ id: 'ghost', pos: mouseHole, maxOhms: placeTool.maxOhms, wiper: 0.5 }} ghost />
          )}
          {placeTool?.kind === 'slide' && mouseHole && potFits(mouseHole) && (
            <SlideSwitchView item={{ id: 'ghost', pos: mouseHole, side: 'left' }} ghost />
          )}
          {hover && <circle cx={hover.x} cy={hover.y} r={0.45} fill="none" stroke={tool ?? '#38bdf8'} strokeWidth={0.12} pointerEvents="none" />}
          {last && tool && <WireView pts={[...path, next]} color={tool} ghost />}

          {/* Live Union-Find Net Highlighting (Simulating mode hover) */}
          {hoveredNetOverlay && (
            <g pointerEvents="none">
              {hoveredNetOverlay.pts.map((pt, i) => (
                <circle
                  key={i}
                  cx={pt.x}
                  cy={pt.y}
                  r={0.44}
                  fill={hoveredNetOverlay.color}
                  fillOpacity={0.28}
                  stroke={hoveredNetOverlay.color}
                  strokeWidth={0.14}
                />
              ))}
            </g>
          )}

          {/* Short-Circuit & Contention Smoke Warning Overlays */}
          {smokeOverlays.map((s) => (
            <g key={s.id} pointerEvents="none">
              <rect
                x={s.x - s.w / 2}
                y={s.y - s.h / 2}
                width={s.w}
                height={s.h}
                rx={0.45}
                fill="#ef4444"
                fillOpacity={0.18}
                stroke="#ef4444"
                strokeWidth={0.2}
                className="short-pulse"
              />
              <circle cx={s.x - 0.7} cy={s.y - 0.6} r={0.9} fill="#94a3b8" className="smoke-puff" />
              <circle
                cx={s.x + 0.5}
                cy={s.y - 0.9}
                r={1.1}
                fill="#cbd5e1"
                className="smoke-puff"
                style={{ animationDelay: '0.45s' }}
              />
              <circle
                cx={s.x}
                cy={s.y - 0.3}
                r={0.75}
                fill="#64748b"
                className="smoke-puff"
                style={{ animationDelay: '0.9s' }}
              />
              <rect
                x={s.x - 2.3}
                y={s.y - s.h / 2 - 1.35}
                width={4.6}
                height={1.1}
                rx={0.35}
                fill="#dc2626"
              />
              <text
                x={s.x}
                y={s.y - s.h / 2 - 0.58}
                textAnchor="middle"
                fill="#ffffff"
                fontSize={0.62}
                fontWeight={700}
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                ⚠ {s.label}
              </text>
            </g>
          ))}

          {/* Magnetic snap edge guides */}
          {activeGuides.map((g, i) => (
            <line
              key={i}
              x1={g.x1}
              y1={g.y1}
              x2={g.x2}
              y2={g.y2}
              stroke="#38bdf8"
              strokeWidth={0.35}
              strokeLinecap="round"
              pointerEvents="none"
            />
          ))}
        </g>
      </svg>
      )}

      {/* Top-Left Title + View Mode Switch + Sim Pill */}
      <div
        className="fixed left-4 top-4 z-30 flex items-center gap-2.5"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span className="pointer-events-none font-semibold tracking-wide text-slate-200">BoardLogic</span>
        <div className="flex rounded-lg border border-white/10 bg-[#14171d]/90 p-0.5 text-[11px] backdrop-blur">
          <button
            className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
              viewMode === 'breadboard' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
            onClick={() => setViewMode('breadboard')}
          >
            Breadboard
          </button>
          <button
            className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
              viewMode === 'schematic' ? 'bg-sky-500/30 text-sky-200' : 'text-slate-400 hover:text-slate-200'
            }`}
            onClick={() => {
              clearTools()
              setViewMode('schematic')
            }}
          >
            Schematic
          </button>
        </div>
        <span
          className={`pointer-events-none rounded-full px-2 py-0.5 text-[11px] font-medium ${
            simRunning
              ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
              : 'bg-white/8 text-slate-400 ring-1 ring-white/10'
          }`}
        >
          {simRunning ? 'Simulating' : 'Editing'}
        </span>
      </div>

      {/* Top-Right Play / Stop Simulation & Share Bar */}
      <div
        className="fixed right-4 top-4 flex items-center gap-2 rounded-xl border border-white/10 bg-[#14171d]/90 p-1.5 text-xs text-slate-200 shadow-lg backdrop-blur"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <input
          ref={importInputRef}
          type="file"
          accept=".json,.boardlogic.json,application/json"
          className="hidden"
          onChange={handleImportCircuit}
        />

        {!simRunning && (
          <>
            <button
              disabled={!historyRef.current.canUndo}
              title={
                historyRef.current.nextUndoLabel
                  ? `Undo: ${historyRef.current.nextUndoLabel} (⌘Z / Ctrl+Z)`
                  : 'Undo (⌘Z / Ctrl+Z)'
              }
              className="rounded-lg bg-white/[0.06] px-2 py-1.5 font-medium text-slate-300 hover:bg-white/12 hover:text-white disabled:opacity-30"
              onClick={handleUndo}
            >
              ↶
            </button>
            <button
              disabled={!historyRef.current.canRedo}
              title={
                historyRef.current.nextRedoLabel
                  ? `Redo: ${historyRef.current.nextRedoLabel} (⌘⇧Z / Ctrl+Y)`
                  : 'Redo (⌘⇧Z / Ctrl+Y)'
              }
              className="rounded-lg bg-white/[0.06] px-2 py-1.5 font-medium text-slate-300 hover:bg-white/12 hover:text-white disabled:opacity-30"
              onClick={handleRedo}
            >
              ↷
            </button>
            <div className="h-4 w-px bg-white/10" />
          </>
        )}

        <div className="relative">
          <button
            title="Load a ready-to-run demo circuit preset"
            className={`rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
              showPresets
                ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/50'
                : 'bg-white/[0.06] text-slate-300 hover:bg-white/12 hover:text-white'
            }`}
            onClick={() => setShowPresets((v) => !v)}
          >
            Presets ▾
          </button>
          {showPresets && (
            <div
              data-ui-scroll
              className="absolute right-0 top-10 z-50 w-72 rounded-xl border border-white/10 bg-[#14171d]/95 p-1.5 shadow-2xl backdrop-blur"
            >
              <div className="px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                1-Click Demo Circuits
              </div>
              {CIRCUIT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/10"
                  onClick={() => handleLoadPreset(preset.id)}
                >
                  <span className="text-xs font-medium text-white">{preset.name}</span>
                  <span className="mt-0.5 text-[10px] leading-snug text-slate-400">{preset.description}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          title="Import a shared .boardlogic.json circuit file"
          className="rounded-lg bg-white/[0.06] px-2.5 py-1.5 font-medium text-slate-300 hover:bg-white/12 hover:text-white"
          onClick={() => importInputRef.current?.click()}
        >
          Import
        </button>

        <button
          title="Export circuit (including programmed ROMs) as .boardlogic.json to share"
          className="rounded-lg bg-white/[0.06] px-2.5 py-1.5 font-medium text-slate-300 hover:bg-white/12 hover:text-white"
          onClick={handleExportCircuit}
        >
          Export
        </button>

        <div className="h-4 w-px bg-white/10" />

        <button
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
            simRunning
              ? 'bg-red-500/25 text-red-200 ring-1 ring-red-400/60 hover:bg-red-500/35'
              : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
          }`}
          onClick={() => {
            if (!simRunning) {
              clearTools()
              setSelectedBoardId(null)
              setSimRunning(true)
            } else {
              setSimRunning(false)
            }
          }}
        >
          <span>{simRunning ? '■ Stop' : '▶ Simulate'}</span>
        </button>

        <button
          title="Open live Digital Logic Analyzer waveforms (CircularBuffer)"
          className={`rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
            showWaveforms
              ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/50'
              : 'bg-white/[0.06] text-slate-300 hover:bg-white/12 hover:text-white'
          }`}
          onClick={() => setShowWaveforms((v) => !v)}
        >
          Waveforms
        </button>

        <button
          title="Boolean Expression Parser (Shunting-Yard Stack + Binary AST & Truth Table)"
          className={`rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
            showBoolean
              ? 'bg-violet-500/25 text-violet-200 ring-1 ring-violet-400/50'
              : 'bg-white/[0.06] text-slate-300 hover:bg-white/12 hover:text-white'
          }`}
          onClick={() => setShowBoolean(true)}
        >
          Boolean
        </button>

        <button
          title="Live DSA Runtime Inspector (Union-Find, MinHeap, Graph, Stack, CircularBuffer, AST)"
          className={`rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
            showDsaInspector
              ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/50'
              : 'bg-white/[0.06] text-slate-300 hover:bg-white/12 hover:text-white'
          }`}
          onClick={() => setShowDsaInspector(true)}
        >
          DSA
        </button>

        {eeproms.length > 0 && (
          <button
            className="rounded-lg bg-sky-500/20 px-2.5 py-1.5 font-medium text-sky-200 ring-1 ring-sky-400/40 hover:bg-sky-500/30"
            onClick={() => openEepromProgrammer(eeproms[eeproms.length - 1])}
          >
            Program ROM
          </button>
        )}

        {simRunning && (
          <button
            className={`rounded-lg px-2.5 py-1.5 font-medium ${
              errorCount > 0
                ? 'bg-red-500/25 text-red-200 ring-1 ring-red-400/50'
                : warnCount > 0
                  ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40'
                  : 'bg-white/5 text-emerald-300 hover:bg-white/10'
            }`}
            onClick={() => setShowDiags((v) => !v)}
          >
            {errorCount > 0 ? `${errorCount} error${errorCount > 1 ? 's' : ''}` : warnCount > 0 ? `${warnCount} warn` : 'OK'}
          </button>
        )}
      </div>

      {showDiags && (
        <div
          data-ui-scroll
          className="fixed right-4 top-16 z-40 max-h-64 w-80 overflow-y-auto rounded-xl border border-slate-700/70 bg-[#181b21]/95 p-3 text-xs text-slate-200 shadow-xl backdrop-blur"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="mb-2 flex items-center justify-between font-medium text-slate-400">
            <span>Simulation Diagnostics</span>
            <button className="hover:text-white" onClick={() => setShowDiags(false)}>✕</button>
          </div>
          {diagnostics.length === 0 ? (
            <div className="text-emerald-300">No shorts, contention, or power issues detected.</div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {diagnostics.map((d, i) => (
                <div
                  key={i}
                  className={`rounded-lg px-2.5 py-1.5 ${
                    d.severity === 'error' ? 'bg-red-500/15 text-red-200' : 'bg-amber-500/15 text-amber-200'
                  }`}
                >
                  <div className="font-mono text-[10px] opacity-80">{d.code}</div>
                  <div className="leading-snug">{d.message}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Left Categorized & Searchable Sidebar (Breadboard Editing mode only) */}
      {viewMode === 'breadboard' && !simRunning && (
        <Sidebar
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          removing={removing}
          onToggleRemove={() => {
            const nextRem = !removing
            clearTools()
            setRemoving(nextRem)
          }}
          placingBoard={placingBoard}
          onTogglePlaceBoard={() => {
            const nextVal = !placingBoard
            clearTools()
            setPlacingBoard(nextVal)
          }}
          placingRail={placingRail}
          onTogglePlaceRail={() => {
            const nextVal = !placingRail
            clearTools()
            setPlacingRail(nextVal)
          }}
          selectedBoard={selectedBoard}
          canRestoreTop={canRestoreTop}
          canRestoreBottom={canRestoreBottom}
          onRotateBoard={rotateBoard}
          onDuplicateBoard={duplicateBoard}
          onDeleteBoard={deleteBoard}
          onRestoreRail={restoreRail}
          wireTool={tool}
          onPickWire={(color) => {
            const nextColor = tool === color ? null : color
            clearTools()
            setTool(nextColor)
          }}
          placeTool={placeTool}
          onPickPlaceTool={(nextTool) => {
            clearTools()
            setPlaceTool(nextTool)
          }}
          onSpawnSwitch={(n) => {
            const part = new DipSwitch(n)
            const b = boardAt(mouse, boards) ?? boards[0]
            part.x = Math.round(mouse.x - (n - 1) / 2)
            part.y = b ? part.snapY(b.y) : part.snapY(0)
            clearTools()
            setHeld({ part })
          }}
          onSpawnButton={() => {
            const part = new PushButton()
            const b = boardAt(mouse, boards) ?? boards[0]
            part.x = Math.round(mouse.x - 0.5)
            part.y = b ? part.snapY(b.y) : part.snapY(0)
            clearTools()
            setHeld({ part })
          }}
          onSpawnSevenSeg={(kind) => {
            const part = new SevenSegDisplay(kind)
            const b = boardAt(mouse, boards) ?? boards[0]
            part.x = Math.round(mouse.x - 2)
            part.y = b ? part.snapY(b.y) : part.snapY(0)
            clearTools()
            setHeld({ part })
          }}
          onSpawnIC={(def) => {
            const part = new DipIC(def)
            const b = boardAt(mouse, boards) ?? boards[0]
            part.x = Math.round(mouse.x - (def.pinsPerSide - 1) / 2)
            part.y = b ? part.snapY(b.y) : part.snapY(0)
            clearTools()
            setHeld({ part })
          }}
        />
      )}

      {/* Simulating Mode Hint Banner */}
      {viewMode === 'breadboard' && simRunning && !probeInfo && (
        <div className="pointer-events-none fixed bottom-4 left-4 rounded-lg bg-black/55 px-3 py-1.5 text-xs text-slate-300 backdrop-blur">
          Live simulation · Flip switches, drag potentiometer knobs, or hover any hole to probe. Click <strong className="text-red-300">■ Stop</strong> to edit.
        </div>
      )}

      {/* Bottom Live Logic Probe HUD (Breadboard Simulating mode only) */}
      {viewMode === 'breadboard' && simRunning && probeInfo && (
        <div className="pointer-events-none fixed bottom-4 left-4 flex items-center gap-2 rounded-lg bg-black/65 px-3 py-1.5 text-xs backdrop-blur">
          <span className={`h-2 w-2 rounded-full ${LEVEL_BADGE[probeInfo.level].dot}`} />
          <span className={`font-mono font-medium ${LEVEL_BADGE[probeInfo.level].text}`}>
            {LEVEL_BADGE[probeInfo.level].label}
          </span>
          {probeInfo.holeCount > 0 && (
            <span className="font-mono text-slate-400">· {probeInfo.holeCount} holes</span>
          )}
          {probeInfo.pinInfo && <span className="font-mono text-slate-300">· {probeInfo.pinInfo}</span>}
        </div>
      )}

      {/* Bottom-Right Zoom & Fit (Breadboard mode only; SchematicView renders its own) */}
      {viewMode === 'breadboard' && (
        <div className="fixed bottom-4 right-4 flex items-center gap-2 rounded-lg bg-black/40 px-3 py-1.5 text-xs text-slate-300 backdrop-blur">
          {boards.length > 1 && <span className="text-slate-400">{boards.length} boards ·</span>}
          <span className="tabular-nums">{Math.round((view.k / fitBase) * 100)}%</span>
          <button className="rounded px-2 py-0.5 hover:bg-white/10" onPointerDown={(e) => e.stopPropagation()} onClick={() => setView(fit(boards))}>
            Fit
          </button>
        </div>
      )}

      {/* Toast Notification (Import/Export feedback) */}
      {toast && (
        <div
          className={`pointer-events-none fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-xl border px-3.5 py-2 text-xs font-medium shadow-xl backdrop-blur ${
            toast.error
              ? 'border-red-500/40 bg-red-950/90 text-red-200'
              : 'border-sky-400/30 bg-[#14171d]/95 text-slate-200'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Live Digital Logic Analyzer / Waveform Viewer (CircularBuffer) */}
      {showWaveforms && (
        <WaveformPanel
          channels={waveformChannels}
          simRunning={simRunning}
          capacity={WAVEFORM_CAPACITY}
          timebase={waveTimebase}
          effectiveSampleNs={computeEffectiveSampleNs(simRef.current, waveTimebase)}
          placingProbe={placingProbe}
          onTogglePlaceProbe={() => {
            const nextVal = !placingProbe
            if (nextVal) clearTools()
            setPlacingProbe(nextVal)
          }}
          onChangeTimebase={(tb) => {
            setWaveTimebase(tb)
            for (const st of waveBuffersRef.current.values()) {
              st.buf.clear()
              st.lastHigh = null
              st.lastRiseNs = null
            }
            setWaveTick((t) => t + 1)
          }}
          onRemoveChannel={(id) => {
            setProbes((ps) => ps.filter((p) => p.id !== id))
            waveBuffersRef.current.delete(id)
            setWaveTick((t) => t + 1)
          }}
          onClear={() => {
            for (const st of waveBuffersRef.current.values()) {
              st.buf.clear()
              st.lastHigh = null
              st.lastRiseNs = null
              st.freqHz = null
            }
            setWaveTick((t) => t + 1)
          }}
          onClose={() => {
            setPlacingProbe(false)
            setShowWaveforms(false)
          }}
        />
      )}

      {/* Boolean Expression Parser & Truth Table Modal (Shunting-Yard + Binary AST) */}
      {showBoolean && <BooleanModal onClose={() => setShowBoolean(false)} />}

      {/* Live DSA Runtime Inspector Modal */}
      {showDsaInspector && analysisBundle && (
        <DsaInspectorModal
          netlist={analysisBundle.netlist}
          snapshot={simData?.snapshot ?? null}
          schematic={analysisBundle.schematic}
          simRunning={simRunning}
          undoEntries={historyRef.current.undoStack.toArray()}
          redoEntries={historyRef.current.redoStack.toArray()}
          waveformChannels={waveformChannels}
          waveformCapacity={WAVEFORM_CAPACITY}
          onOpenBooleanModal={() => setShowBoolean(true)}
          onClose={() => setShowDsaInspector(false)}
        />
      )}

      {/* Memory (EEPROM / SRAM) Programmer Modal */}
      {editingEeprom && isMemoryIC(editingEeprom) && (
        <EepromModal
          instanceId={editingEeprom.instanceId}
          chipId={editingEeprom.def.id}
          chipName={editingEeprom.def.name}
          initialMemory={getMemoryBytes(editingEeprom)}
          blankByte={editingEeprom.def.id.startsWith('HM') || editingEeprom.def.id.startsWith('CY') ? 0x00 : 0xff}
          onSave={(memory) => {
            recordUndo(`Program ${editingEeprom.def.id}`)
            const nextState: ByteMemoryState = { memory: new Uint8Array(memory) }
            editingEeprom.programmedState = nextState
            simRef.current.setICState(editingEeprom.instanceId, nextState)
            setSimRev((r) => r + 1)
            setEditingEeprom(null)
          }}
          onClose={() => setEditingEeprom(null)}
        />
      )}
    </div>
  )
}
