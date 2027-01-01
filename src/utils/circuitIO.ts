import type { Board, Pt } from '../ui/Breadboard'
import type { DipPart } from '../parts/DipPart'
import { DipSwitch } from '../parts/DipSwitch'
import { DipIC } from '../parts/DipIC'
import { PushButton } from '../parts/PushButton'
import { SevenSegDisplay, type SevenSegKind } from '../parts/SevenSegDisplay'
import type {
  CapacitorItem,
  LedItem,
  PotentiometerItem,
  PowerPinItem,
  ResistorItem,
  SlideSwitchItem,
} from '../parts/BoardComponents'
import { getICDef } from '../ics'

export interface WireData {
  readonly pts: Pt[]
  readonly color: string
}

export interface CircuitState {
  readonly boards: Board[]
  readonly wires: WireData[]
  readonly parts: DipPart[]
  readonly powerPins: PowerPinItem[]
  readonly resistors: ResistorItem[]
  readonly capacitors: CapacitorItem[]
  readonly pots: PotentiometerItem[]
  readonly slideSwitches: SlideSwitchItem[]
  readonly leds: LedItem[]
}

type SerializedPart =
  | { kind: 'ic'; defId: string; instanceId: string; x: number; y: number; memoryBase64?: string }
  | { kind: 'dipSwitch'; bits: 1 | 2 | 4 | 8; x: number; y: number; on: boolean[] }
  | { kind: 'pushButton'; x: number; y: number }
  | { kind: 'sevenSeg'; segKind: SevenSegKind; x: number; y: number }

export interface SerializedCircuitV1 {
  readonly format: 'boardlogic'
  readonly version: 1
  readonly exportedAt: string
  readonly boards: Board[]
  readonly wires: WireData[]
  readonly parts: SerializedPart[]
  readonly powerPins: PowerPinItem[]
  readonly resistors: ResistorItem[]
  readonly capacitors: CapacitorItem[]
  readonly pots: PotentiometerItem[]
  readonly slideSwitches: SlideSwitchItem[]
  readonly leds: LedItem[]
}

/** Encode a Uint8Array to Base64 using standard Web APIs (works in browser and Node 18+). */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

/** Decode a Base64 string back to Uint8Array using standard Web APIs. */
export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

function isAllByte(bytes: Uint8Array, value: number): boolean {
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] !== value) return false
  }
  return true
}

function serializePart(part: DipPart): SerializedPart | null {
  if (part instanceof DipIC) {
    const mem = (part.programmedState as { memory?: unknown } | undefined)?.memory
    let memoryBase64: string | undefined
    if (mem instanceof Uint8Array) {
      const defaultBlank = part.def.id.startsWith('HM') || part.def.id.startsWith('CY') ? 0x00 : 0xff
      if (!isAllByte(mem, defaultBlank)) {
        memoryBase64 = bytesToBase64(mem)
      }
    }
    return {
      kind: 'ic',
      defId: part.def.id,
      instanceId: part.instanceId,
      x: part.x,
      y: part.y,
      ...(memoryBase64 ? { memoryBase64 } : {}),
    }
  }
  if (part instanceof DipSwitch) {
    return { kind: 'dipSwitch', bits: part.bits, x: part.x, y: part.y, on: [...part.on] }
  }
  if (part instanceof PushButton) {
    return { kind: 'pushButton', x: part.x, y: part.y }
  }
  if (part instanceof SevenSegDisplay) {
    return { kind: 'sevenSeg', segKind: part.kind, x: part.x, y: part.y }
  }
  return null
}

/** Serialize the entire breadboard workspace (including programmed EEPROM/SRAM bytes) to formatted JSON. */
export function serializeCircuit(state: CircuitState): string {
  const payload: SerializedCircuitV1 = {
    format: 'boardlogic',
    version: 1,
    exportedAt: new Date().toISOString(),
    boards: state.boards.map((b) => ({ ...b })),
    wires: state.wires.map((w) => ({ color: w.color, pts: w.pts.map((p) => ({ x: p.x, y: p.y })) })),
    parts: state.parts.map(serializePart).filter((p): p is SerializedPart => p !== null),
    powerPins: state.powerPins.map((p) => ({ ...p, pos: { ...p.pos } })),
    resistors: state.resistors.map((r) => ({ ...r, a: { ...r.a }, b: { ...r.b } })),
    capacitors: state.capacitors.map((c) => ({ ...c, a: { ...c.a }, b: { ...c.b } })),
    pots: state.pots.map((p) => ({ ...p, pos: { ...p.pos } })),
    slideSwitches: state.slideSwitches.map((s) => ({ ...s, pos: { ...s.pos } })),
    leds: state.leds.map((l) => ({ ...l, anode: { ...l.anode }, cathode: { ...l.cathode } })),
  }
  return JSON.stringify(payload, null, 2)
}

export interface DeserializeResult {
  readonly state: CircuitState
  readonly warnings: readonly string[]
}

/** Parse and validate a `.boardlogic.json` file back into live workspace objects. */
export function deserializeCircuit(rawJson: string): DeserializeResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    throw new Error('Invalid JSON file — could not parse circuit.')
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Invalid circuit file: expected a JSON object.')
  }

  const data = parsed as Partial<SerializedCircuitV1>
  if (data.format !== 'boardlogic') {
    throw new Error('Not a BoardLogic circuit file (missing format: "boardlogic").')
  }
  if (data.version !== 1) {
    throw new Error(`Unsupported circuit file version: ${String(data.version)}.`)
  }
  if (!Array.isArray(data.boards) || !Array.isArray(data.wires) || !Array.isArray(data.parts)) {
    throw new Error('Corrupted circuit file: boards, wires, or parts missing.')
  }

  const warnings: string[] = []
  const boards: Board[] = data.boards.map((b, i) => ({
    id: typeof b.id === 'string' && b.id ? b.id : `b${i + 1}`,
    x: Number(b.x) || 0,
    y: Number(b.y) || 0,
    topRail: b.topRail !== false,
    bottomRail: b.bottomRail !== false,
    ...(b.kind === 'rail' ? { kind: 'rail' as const } : {}),
    ...(b.rotation === 90 ? { rotation: 90 as const } : {}),
  }))

  const wires: WireData[] = data.wires
    .filter((w) => Array.isArray(w?.pts) && w.pts.length >= 2)
    .map((w) => ({
      color: typeof w.color === 'string' ? w.color : '#e53935',
      pts: w.pts.map((p) => ({ x: Number(p.x), y: Number(p.y) })),
    }))

  const parts: DipPart[] = []
  const seenIcIds = new Set<string>()
  for (const sp of data.parts) {
    if (!sp || typeof sp !== 'object') continue
    if (sp.kind === 'ic') {
      const def = getICDef(sp.defId)
      if (!def) {
        warnings.push(`Skipped unknown IC "${sp.defId}".`)
        continue
      }
      // Files saved before the id fix can hold two chips with one id; the simulator keys chips by id.
      const ic = new DipIC(def, seenIcIds.has(sp.instanceId) ? undefined : sp.instanceId)
      seenIcIds.add(ic.instanceId)
      ic.x = Number(sp.x) || 0
      ic.y = Number(sp.y) || ic.snapY(0)
      if (sp.memoryBase64) {
        const decoded = base64ToBytes(sp.memoryBase64)
        const existing = (ic.programmedState as { memory?: Uint8Array } | undefined)?.memory
        if (existing instanceof Uint8Array) {
          const nextMem = new Uint8Array(existing.length).fill(
            def.id.startsWith('HM') || def.id.startsWith('CY') ? 0x00 : 0xff,
          )
          nextMem.set(decoded.subarray(0, Math.min(nextMem.length, decoded.length)))
          ic.programmedState = { memory: nextMem }
        }
      }
      parts.push(ic)
    } else if (sp.kind === 'dipSwitch') {
      const bits = ([1, 2, 4, 8] as const).includes(sp.bits) ? sp.bits : 4
      const sw = new DipSwitch(bits)
      sw.x = Number(sp.x) || 0
      sw.y = Number(sp.y) || sw.snapY(0)
      if (Array.isArray(sp.on)) {
        for (let i = 0; i < bits && i < sp.on.length; i++) sw.on[i] = Boolean(sp.on[i])
      }
      parts.push(sw)
    } else if (sp.kind === 'pushButton') {
      const btn = new PushButton()
      btn.x = Number(sp.x) || 0
      btn.y = Number(sp.y) || btn.snapY(0)
      parts.push(btn)
    } else if (sp.kind === 'sevenSeg') {
      const seg = new SevenSegDisplay(sp.segKind === 'CA' ? 'CA' : 'CC')
      seg.x = Number(sp.x) || 0
      seg.y = Number(sp.y) || seg.snapY(0)
      parts.push(seg)
    }
  }

  return {
    state: {
      boards,
      wires,
      parts,
      powerPins: Array.isArray(data.powerPins) ? data.powerPins.map((p) => ({ ...p, pos: { ...p.pos } })) : [],
      resistors: Array.isArray(data.resistors) ? data.resistors.map((r) => ({ ...r, a: { ...r.a }, b: { ...r.b } })) : [],
      capacitors: Array.isArray(data.capacitors) ? data.capacitors.map((c) => ({ ...c, a: { ...c.a }, b: { ...c.b } })) : [],
      pots: Array.isArray(data.pots)
        ? data.pots.map((p) => ({ ...p, pos: { ...p.pos }, wiper: Math.min(1, Math.max(0.01, Number(p.wiper) || 0.5)) }))
        : [],
      slideSwitches: Array.isArray(data.slideSwitches)
        ? data.slideSwitches.map((s) => ({ ...s, pos: { ...s.pos }, side: s.side === 'right' ? 'right' : 'left' }))
        : [],
      leds: Array.isArray(data.leds) ? data.leds.map((l) => ({ ...l, anode: { ...l.anode }, cathode: { ...l.cathode } })) : [],
    },
    warnings,
  }
}
