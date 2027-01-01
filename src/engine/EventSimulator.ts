import { MinHeap } from '../dsa/MinHeap'
import { Queue } from '../dsa/Queue'
import { isStrong, resolveDrivers, toBoolean, weaken, type LogicLevel } from './logic'
import type { Diagnostic, ExtractedCapacitor, ExtractedIC, ExtractedLed, ExtractedResistor, NetId, Netlist } from './NetlistExtractor'
import type { RCTiming } from '../ics/types'

export interface LedSimState {
  readonly status: 'off' | 'lit' | 'burned'
  /** Perceptual brightness from 0 (off) to 1 (full brightness). */
  readonly brightness: number
  /** Estimated forward current in milliamps (Infinity if shorted without a resistor). */
  readonly currentMa: number
}

const LED_SUPPLY_V = 5.0
const LED_VF_V = 2.0 // Typical red/green/yellow LED forward drop (~2V)
const LED_MAX_SAFE_MA = 35 // Above 35mA burns out a standard 5mm LED
const LED_MIN_VISIBLE_MA = 0.05

const LN2 = Math.LN2 // 0.6931471805599453 — exact NE555 astable timing constant

/** Parse a capacitor value string like '10pF', '1nF', '0.1uF', '10µF', '1000uF' into Farads. */
export function parseFarads(value: string): number {
  const m = value.trim().match(/^(\d+(?:\.\d+)?)\s*(p|n|u|µ|m)?f?$/i)
  if (!m) return 0
  const num = Number(m[1])
  const unit = (m[2] ?? '').toLowerCase()
  if (unit === 'p') return num * 1e-12
  if (unit === 'n') return num * 1e-9
  if (unit === 'u' || unit === 'µ') return num * 1e-6
  if (unit === 'm') return num * 1e-3
  return num
}

/**
 * Compute effective resistance (Ω) between `startNet` and `endNet` across direct/parallel
 * resistors and 2-hop series chains (e.g. fixed resistor + potentiometer in series).
 */
function findEffectiveResistance(
  startNet: NetId,
  endNet: NetId,
  resistors: readonly ExtractedResistor[],
  forbidden: ReadonlySet<NetId>,
): number | null {
  if (startNet === endNet) return null
  const branches: number[] = []

  // Direct resistor edges between startNet and endNet.
  for (const r of resistors) {
    if ((r.netA === startNet && r.netB === endNet) || (r.netB === startNet && r.netA === endNet)) {
      if (r.ohms > 0) branches.push(r.ohms)
    }
  }

  // 2-hop series paths: startNet -> mid -> endNet (excluding power/control nodes).
  for (const r1 of resistors) {
    const mid = r1.netA === startNet ? r1.netB : r1.netB === startNet ? r1.netA : null
    if (!mid || mid === endNet || forbidden.has(mid)) continue
    for (const r2 of resistors) {
      if (r2.id === r1.id) continue
      const reachesEnd = (r2.netA === mid && r2.netB === endNet) || (r2.netB === mid && r2.netA === endNet)
      if (reachesEnd && r1.ohms > 0 && r2.ohms > 0) {
        branches.push(r1.ohms + r2.ohms)
      }
    }
  }

  if (branches.length === 0) return null
  const invSum = branches.reduce((acc, r) => acc + 1 / r, 0)
  return invSum > 0 ? 1 / invSum : null
}

/** Sum parallel capacitors between `nodeNet` and `gndNet` in Farads. */
function findEffectiveCapacitance(
  nodeNet: NetId,
  gndNet: NetId,
  capacitors: readonly ExtractedCapacitor[],
): number | null {
  let totalF = 0
  for (const c of capacitors) {
    if ((c.netA === nodeNet && c.netB === gndNet) || (c.netB === nodeNet && c.netA === gndNet)) {
      totalF += parseFarads(c.value)
    }
  }
  return totalF > 0 ? totalF : null
}

interface SimEvent {
  readonly timeNs: number
  readonly seq: number
  readonly kind: 'DRIVE_PIN' | 'WAKE_IC'
  readonly icId: string
  readonly pin?: number
  readonly level?: LogicLevel
}

export interface SimulatorOptions {
  /** Max events processed inside a single stabilize() call before flagging a combinational loop. */
  readonly maxEventsPerStabilize?: number
  /** Optional per-IC runtime parameters (e.g. potentiometer wiper 0..1 for NE555). */
  readonly icParams?: Readonly<Record<string, number>>
}

export interface SampleOptions {
  /** Exact simulation-time sampling step in nanoseconds (e.g. 250_000 for 250µs/sample). */
  readonly intervalNs: number
  /** Invoked at every exact `intervalNs` boundary crossed during `advanceTo()`. */
  readonly onSample: (timeNs: number, netStates: ReadonlyMap<NetId, LogicLevel>) => void
}

export interface SimulatorSnapshot {
  readonly timeNs: number
  readonly netStates: ReadonlyMap<NetId, LogicLevel>
  readonly diagnostics: readonly Diagnostic[]
  readonly pendingEvents: number
}

const DEFAULT_MAX_EVENTS = 1000

/**
 * Deterministic discrete-event tri-state digital simulator powered by a Binary Min-Heap.
 *
 * Key guarantees:
 * - Events are strictly ordered by `(timeNs, seq)`.
 * - Every driver contributes independently per net (`driverId -> LogicLevel`), so tri-state
 *   release cleanly removes only that driver's contribution.
 * - Resistors propagate weak pull-up/pull-down levels ('W1' / 'W0') without causing contention
 *   against strong drivers ('0' / '1').
 * - Centralized VCC/GND power enforcement: unpowered ICs output 'Z' automatically.
 * - Bidirectional pins read the net value excluding the chip's own driver to avoid self-contention.
 * - Combinational loop guard prevents browser freezes and reports oscillating nets/ICs.
 */
export class EventSimulator {
  private netlist: Netlist | null = null
  private timeNs = 0
  private seq = 0

  private readonly eventQueue = new MinHeap<SimEvent>(
    (a, b) => a.timeNs - b.timeNs || a.seq - b.seq,
  )
  private readonly icMap = new Map<string, ExtractedIC>()
  private readonly icStates = new Map<string, unknown>()
  private readonly icParams = new Map<string, number>()
  private readonly icRCTiming = new Map<string, RCTiming>()
  private readonly pendingWakeups = new Map<string, number>()
  private readonly lastDriven = new Map<string, LogicLevel>()

  /** Per-net strong/direct drivers (power sources + IC pins). */
  private readonly netDrivers = new Map<NetId, Map<string, LogicLevel>>()
  /** Resolved direct state per net (before resistor weak propagation). */
  private readonly directNetState = new Map<NetId, LogicLevel>()
  /** Final resolved state per net (including resistor weak pull-up/pull-down). */
  private readonly netState = new Map<NetId, LogicLevel>()
  /** Resistor adjacency list for BFS weak-level propagation. */
  private readonly resistorAdj = new Map<NetId, NetId[]>()
  /** Inverted index: netId -> IC instanceIds whose inputs/power/bidirectional pins touch it. */
  private readonly netToDependentICs = new Map<NetId, Set<string>>()

  private readonly unpoweredICs = new Set<string>()
  private readonly contendedNets = new Set<NetId>()
  private readonly ledStates = new Map<string, LedSimState>()
  private readonly ledVisualStates = new Map<string, LedSimState>()
  private loopDiagnostic: Diagnostic | null = null
  private maxEventsPerStabilize = DEFAULT_MAX_EVENTS

  get currentTimeNs(): number {
    return this.timeNs
  }

  get pendingEventCount(): number {
    return this.eventQueue.size
  }

  /**
   * Load a freshly extracted Netlist into the simulator.
   * Preserves matching IC internal states by `instanceId` across rewires so flipping a switch
   * or moving a single jumper wire doesn't wipe register/RAM contents.
   */
  loadNetlist(netlist: Netlist, options: SimulatorOptions = {}): void {
    this.netlist = netlist
    this.maxEventsPerStabilize = options.maxEventsPerStabilize ?? DEFAULT_MAX_EVENTS
    this.eventQueue.clear()
    this.icMap.clear()
    this.icRCTiming.clear()
    this.pendingWakeups.clear()
    this.lastDriven.clear()
    this.netDrivers.clear()
    this.directNetState.clear()
    this.netState.clear()
    this.resistorAdj.clear()
    this.netToDependentICs.clear()
    this.unpoweredICs.clear()
    this.contendedNets.clear()
    this.ledStates.clear()
    this.ledVisualStates.clear()
    this.loopDiagnostic = null
    this.timeNs = 0
    this.seq = 0

    if (options.icParams) {
      this.icParams.clear()
      for (const [id, val] of Object.entries(options.icParams)) {
        this.icParams.set(id, val)
      }
    }

    // Initialize every net to high-impedance 'Z'.
    for (const netId of netlist.netToHoles.keys()) {
      this.netDrivers.set(netId, new Map())
      this.directNetState.set(netId, 'Z')
      this.netState.set(netId, 'Z')
    }

    // Build resistor adjacency list.
    for (const r of netlist.resistors) {
      if (r.netA === r.netB) continue
      let listA = this.resistorAdj.get(r.netA)
      if (!listA) this.resistorAdj.set(r.netA, (listA = []))
      listA.push(r.netB)

      let listB = this.resistorAdj.get(r.netB)
      if (!listB) this.resistorAdj.set(r.netB, (listB = []))
      listB.push(r.netA)
    }

    // Apply fixed power source drivers immediately.
    for (const ps of netlist.powerSources) {
      this.netDrivers.get(ps.netId)?.set(`pwr:${ps.id}`, ps.level)
    }

    // Register ICs and prune removed IC states while preserving live ones.
    const activeIcIds = new Set<string>()
    for (const ic of netlist.ics) {
      this.icMap.set(ic.instanceId, ic)
      activeIcIds.add(ic.instanceId)

      if (!this.icStates.has(ic.instanceId)) {
        if (ic.initialState !== undefined) {
          this.icStates.set(
            ic.instanceId,
            ic.def.cloneState ? ic.def.cloneState(ic.initialState) : ic.initialState,
          )
        } else if (ic.def.createState) {
          this.icStates.set(ic.instanceId, ic.def.createState())
        }
      }

      for (const pinDef of ic.def.pins) {
        if (pinDef.role === 'OUTPUT') continue
        const netId = ic.pinToNet[pinDef.pin]
        if (!netId) continue
        let deps = this.netToDependentICs.get(netId)
        if (!deps) {
          deps = new Set()
          this.netToDependentICs.set(netId, deps)
        }
        deps.add(ic.instanceId)
      }
    }
    for (const storedId of [...this.icStates.keys()]) {
      if (!activeIcIds.has(storedId)) {
        this.icStates.delete(storedId)
      }
    }

    // Resolve initial power/resistor states before evaluating ICs.
    this.recomputeAllNets()

    // Extract real-world RC timing for any astable NE555 wired with R1, R2, and C.
    for (const ic of netlist.ics) {
      if (ic.def.id === 'NE555') {
        const timing = this.extractNE555Timing(ic, netlist)
        if (timing) this.icRCTiming.set(ic.instanceId, timing)
      }
    }

    // Initial evaluation of every IC at t = 0.
    for (const ic of netlist.ics) {
      this.evaluateIC(ic.instanceId)
    }
  }

  /** Return extracted real-world RC timing (tHigh, tLow, frequencyHz) for a wired NE555, if any. */
  getRCTiming(icId: string): RCTiming | undefined {
    return this.icRCTiming.get(icId)
  }

  /** Return the fastest RC oscillator frequency (Hz) active in the circuit, or null if none. */
  getFastestFrequencyHz(): number | null {
    let maxHz: number | null = null
    for (const rc of this.icRCTiming.values()) {
      if (maxHz === null || rc.frequencyHz > maxHz) maxHz = rc.frequencyHz
    }
    return maxHz
  }

  private extractNE555Timing(ic: ExtractedIC, netlist: Netlist): RCTiming | undefined {
    const gndNet = ic.pinToNet[1]
    const trigNet = ic.pinToNet[2]
    const thresNet = ic.pinToNet[6]
    const dischNet = ic.pinToNet[7]
    const vccNet = ic.pinToNet[8]
    if (!gndNet || !trigNet || !thresNet || !dischNet || !vccNet) return undefined
    // Standard astable 555 ties TRIG (pin 2) and THRES (pin 6) together.
    if (trigNet !== thresNet) return undefined

    const forbidden = new Set<NetId>([vccNet, gndNet, dischNet, trigNet])
    const r1 = findEffectiveResistance(vccNet, dischNet, netlist.resistors, forbidden)
    const r2 = findEffectiveResistance(dischNet, trigNet, netlist.resistors, forbidden)
    const c = findEffectiveCapacitance(trigNet, gndNet, netlist.capacitors)
    if (r1 === null || r2 === null || c === null) return undefined

    const tHighSec = LN2 * (r1 + r2) * c
    const tLowSec = LN2 * r2 * c
    const tHighNs = Math.max(100, Math.round(tHighSec * 1e9))
    const tLowNs = Math.max(100, Math.round(tLowSec * 1e9))
    const frequencyHz = 1e9 / (tHighNs + tLowNs)
    return { tHighNs, tLowNs, frequencyHz }
  }

  /** Update a runtime parameter for a specific IC (e.g. potentiometer knob 0..1 for NE555). */
  setICParam(icId: string, param: number): void {
    this.icParams.set(icId, param)
    if (this.icMap.has(icId)) {
      this.evaluateIC(icId)
    }
  }

  /** Replace an IC's internal state (e.g. after programming an AT28C16 EEPROM) and re-evaluate it. */
  setICState(icId: string, state: unknown): void {
    const ic = this.icMap.get(icId)
    const stored = ic?.def.cloneState ? ic.def.cloneState(state) : state
    this.icStates.set(icId, stored)
    if (ic) {
      this.evaluateIC(icId)
    }
  }

  /** Read the current live internal state of an IC (e.g. inspecting AT28C16 or 74189 memory). */
  getICState<T = unknown>(icId: string): T | undefined {
    return this.icStates.get(icId) as T | undefined
  }

  /**
   * Process all pending events until the circuit reaches a steady state or the
   * combinational loop guard triggers. Returns true if stabilized cleanly.
   */
  stabilize(maxEvents = this.maxEventsPerStabilize): boolean {
    let processed = 0
    const recentICs = new Set<string>()
    const recentNets = new Set<NetId>()

    while (!this.eventQueue.isEmpty) {
      if (processed >= maxEvents) {
        this.loopDiagnostic = {
          code: 'COMBINATIONAL_LOOP',
          severity: 'error',
          message: `Combinational feedback loop detected after ${maxEvents} events at t=${this.timeNs}ns.`,
          icIds: [...recentICs],
          netIds: [...recentNets],
        }
        return false
      }

      const nextTime = this.eventQueue.peek()!.timeNs
      const batch = this.popBatchAt(nextTime)
      processed += batch.length

      const dirtyNets = this.applyEventBatch(batch)
      for (const n of dirtyNets) recentNets.add(n)

      const icsToEval = this.collectDependentICs(batch, dirtyNets)
      for (const icId of icsToEval) {
        recentICs.add(icId)
        this.evaluateIC(icId)
      }
    }

    this.loopDiagnostic = null
    return true
  }

  /**
   * Advance the simulation clock up to `targetTimeNs`, processing all scheduled events
   * (including periodic timer wakeups like NE555) with timestamp <= `targetTimeNs`.
   *
   * - Integrates exact LED ON-time across the frame so LEDs blinking faster than human
   *   flicker fusion (~50–60 Hz, ≥2 toggles/frame) appear as a steady duty-cycle glow.
   * - Optionally emits exact sub-frame samples at `sampleOpts.intervalNs` boundaries so
   *   high-frequency waveforms (e.g. 500 Hz) render accurately with zero 60 fps aliasing.
   */
  advanceTo(
    targetTimeNs: number,
    maxEvents = this.maxEventsPerStabilize,
    sampleOpts?: SampleOptions,
  ): boolean {
    const startTimeNs = this.timeNs
    const totalDt = Math.max(0, targetTimeNs - startTimeNs)
    let processed = 0
    const recentICs = new Set<string>()
    const recentNets = new Set<NetId>()

    // Track per-LED ON-time and toggle count across this frame for persistence-of-vision fusion.
    const ledAccum = new Map<
      string,
      { lastTime: number; wasLit: boolean; onTimeNs: number; toggles: number; peakBrightness: number; peakMa: number }
    >()
    for (const [id, st] of this.ledStates) {
      const lit = st.status === 'lit'
      ledAccum.set(id, {
        lastTime: startTimeNs,
        wasLit: lit,
        onTimeNs: 0,
        toggles: 0,
        peakBrightness: lit ? st.brightness : 0,
        peakMa: lit ? st.currentMa : 0,
      })
    }

    // Sub-frame exact-timestamp waveform sampling (capped to latest 160 points per frame for speed).
    const intervalNs = sampleOpts && sampleOpts.intervalNs > 0 ? sampleOpts.intervalNs : 0
    let nextSampleNs = Infinity
    if (intervalNs > 0 && targetTimeNs > startTimeNs) {
      const minStart = Math.max(startTimeNs, targetTimeNs - 160 * intervalNs)
      nextSampleNs = Math.floor(minStart / intervalNs) * intervalNs + intervalNs
    }

    while (!this.eventQueue.isEmpty && this.eventQueue.peek()!.timeNs <= targetTimeNs) {
      if (processed >= maxEvents) {
        this.loopDiagnostic = {
          code: 'COMBINATIONAL_LOOP',
          severity: 'error',
          message: `Simulation event limit (${maxEvents}) exceeded before t=${targetTimeNs}ns.`,
          icIds: [...recentICs],
          netIds: [...recentNets],
        }
        return false
      }

      const nextTime = this.eventQueue.peek()!.timeNs

      // Emit any exact sub-frame samples that fall strictly before `nextTime`.
      if (sampleOpts && intervalNs > 0) {
        while (nextSampleNs < nextTime && nextSampleNs <= targetTimeNs) {
          sampleOpts.onSample(nextSampleNs, this.netState)
          nextSampleNs += intervalNs
        }
      }

      const batch = this.popBatchAt(nextTime)
      processed += batch.length

      const dirtyNets = this.applyEventBatch(batch)
      for (const n of dirtyNets) recentNets.add(n)

      // Update LED persistence-of-vision accumulators after net changes at `nextTime`.
      if (dirtyNets.size > 0 && ledAccum.size > 0) {
        for (const [id, acc] of ledAccum) {
          const st = this.ledStates.get(id)
          const nowLit = st?.status === 'lit'
          if (acc.wasLit && nextTime > acc.lastTime) {
            acc.onTimeNs += nextTime - acc.lastTime
          }
          if (nowLit !== acc.wasLit) {
            acc.toggles++
            acc.wasLit = nowLit
          }
          if (nowLit && st) {
            if (st.brightness > acc.peakBrightness) acc.peakBrightness = st.brightness
            if (st.currentMa > acc.peakMa) acc.peakMa = st.currentMa
          }
          acc.lastTime = nextTime
        }
      }

      const icsToEval = this.collectDependentICs(batch, dirtyNets)
      for (const icId of icsToEval) {
        recentICs.add(icId)
        this.evaluateIC(icId)
      }
    }

    // Flush remaining sub-frame waveform samples up to `targetTimeNs`.
    if (sampleOpts && intervalNs > 0) {
      while (nextSampleNs <= targetTimeNs) {
        sampleOpts.onSample(nextSampleNs, this.netState)
        nextSampleNs += intervalNs
      }
    }

    // Finalize LED visual states (steady duty-cycle glow when toggling >= 2x per frame).
    if (totalDt > 0) {
      for (const [id, st] of this.ledStates) {
        if (st.status === 'burned') {
          this.ledVisualStates.set(id, st)
          continue
        }
        const acc = ledAccum.get(id)
        if (acc) {
          if (acc.wasLit && targetTimeNs > acc.lastTime) {
            acc.onTimeNs += targetTimeNs - acc.lastTime
          }
          if (acc.toggles >= 2) {
            const duty = Math.min(1, Math.max(0, acc.onTimeNs / totalDt))
            const baseB = acc.peakBrightness || 0.85
            this.ledVisualStates.set(id, {
              status: 'lit',
              brightness: Math.min(1, Math.max(0.25, baseB * duty)),
              currentMa: acc.peakMa * duty,
            })
            continue
          }
        }
        this.ledVisualStates.set(id, st)
      }
    }

    if (targetTimeNs > this.timeNs) {
      this.timeNs = targetTimeNs
    }
    this.loopDiagnostic = null
    return true
  }

  getNetState(netId: NetId): LogicLevel {
    return this.netState.get(netId) ?? 'Z'
  }

  getHoleState(holeKey: string): LogicLevel {
    const netId = this.netlist?.holeToNet.get(holeKey)
    return netId ? this.getNetState(netId) : 'Z'
  }

  /** Return live LED brightness, estimated current (mA), and burnout status (with flicker fusion). */
  getLedState(ledId: string): LedSimState {
    return this.ledVisualStates.get(ledId) ?? this.ledStates.get(ledId) ?? { status: 'off', brightness: 0, currentMa: 0 }
  }

  getDiagnostics(): Diagnostic[] {
    const list: Diagnostic[] = [...(this.netlist?.diagnostics ?? [])]
    const seenOvercurrent = new Set(
      list.filter((d) => d.code === 'LED_OVERCURRENT' && d.componentId).map((d) => d.componentId!),
    )

    for (const [ledId, st] of this.ledStates) {
      if (st.status === 'burned' && !seenOvercurrent.has(ledId)) {
        list.push({
          code: 'LED_OVERCURRENT',
          severity: 'error',
          message: `LED ${ledId} burned out (${Number.isFinite(st.currentMa) ? `${Math.round(st.currentMa)}mA` : 'no series resistor'}) — add a 220Ω–1kΩ resistor in series.`,
          componentId: ledId,
        })
      }
    }

    for (const icId of this.unpoweredICs) {
      const ic = this.icMap.get(icId)
      list.push({
        code: 'UNPOWERED_IC',
        severity: 'warning',
        message: `${ic ? `${ic.def.id} (${icId})` : icId} is unpowered (VCC/GND missing or invalid); outputs forced to Z.`,
        icIds: [icId],
      })
    }

    for (const netId of this.contendedNets) {
      list.push({
        code: 'BUS_CONTENTION',
        severity: 'error',
        message: `Signal contention detected on net ${netId}.`,
        netIds: [netId],
      })
    }

    if (this.loopDiagnostic) {
      list.push(this.loopDiagnostic)
    }

    return list
  }

  getSnapshot(): SimulatorSnapshot {
    return {
      timeNs: this.timeNs,
      netStates: new Map(this.netState),
      diagnostics: this.getDiagnostics(),
      pendingEvents: this.eventQueue.size,
    }
  }

  private popBatchAt(timestamp: number): SimEvent[] {
    this.timeNs = timestamp
    const batch: SimEvent[] = []
    while (!this.eventQueue.isEmpty && this.eventQueue.peek()!.timeNs === timestamp) {
      batch.push(this.eventQueue.pop()!)
    }
    return batch
  }

  private applyEventBatch(batch: readonly SimEvent[]): Set<NetId> {
    let anyDirectChange = false
    for (const ev of batch) {
      if (ev.kind !== 'DRIVE_PIN' || ev.pin === undefined || ev.level === undefined) continue
      const ic = this.icMap.get(ev.icId)
      if (!ic) continue
      const netId = ic.pinToNet[ev.pin]
      if (!netId) continue

      const drivers = this.netDrivers.get(netId)
      if (!drivers) continue
      const driverKey = `ic:${ev.icId}:${ev.pin}`
      if (ev.level === 'Z') {
        drivers.delete(driverKey)
      } else {
        drivers.set(driverKey, ev.level)
      }
      anyDirectChange = true
    }

    if (!anyDirectChange) return new Set()
    return this.recomputeAllNets()
  }

  private collectDependentICs(batch: readonly SimEvent[], dirtyNets: ReadonlySet<NetId>): Set<string> {
    const icsToEval = new Set<string>()
    for (const netId of dirtyNets) {
      for (const icId of this.netToDependentICs.get(netId) ?? []) {
        icsToEval.add(icId)
      }
    }
    for (const ev of batch) {
      if (ev.kind === 'WAKE_IC') {
        const scheduled = this.pendingWakeups.get(ev.icId)
        if (scheduled === ev.timeNs) {
          this.pendingWakeups.delete(ev.icId)
          icsToEval.add(ev.icId)
        }
      }
    }
    return icsToEval
  }

  /**
   * Recompute direct net states from active drivers, then run a BFS pass over resistor edges
   * to propagate weak pull-up/pull-down levels ('W1'/'W0'). Returns the set of changed NetIds.
   */
  private recomputeAllNets(): Set<NetId> {
    const changed = new Set<NetId>()
    const weakContributions = new Map<NetId, LogicLevel[]>()
    const queue = new Queue<NetId>()

    // Pass 1: Resolve direct (non-resistor) drivers per net.
    for (const [netId, drivers] of this.netDrivers) {
      const level = resolveDrivers(drivers.values())
      this.directNetState.set(netId, level)
      if (isStrong(level)) {
        queue.enqueue(netId)
      }
    }

    // Pass 2: BFS from strong-driven nets across resistor edges to gather weak pull-up/down values.
    const visited = new Set<NetId>()
    while (!queue.isEmpty) {
      const src = queue.dequeue()!
      if (visited.has(src)) continue
      visited.add(src)
      const weakLevel = weaken(this.directNetState.get(src) ?? 'Z')
      for (const neighbor of this.resistorAdj.get(src) ?? []) {
        let contribs = weakContributions.get(neighbor)
        if (!contribs) {
          contribs = []
          weakContributions.set(neighbor, contribs)
        }
        contribs.push(weakLevel)
      }
    }

    // Pass 3: Combine direct level + weak resistor contributions for final resolved state.
    this.contendedNets.clear()
    for (const [netId, drivers] of this.netDrivers) {
      const prev = this.netState.get(netId) ?? 'Z'
      const direct = this.directNetState.get(netId) ?? 'Z'
      const weak = weakContributions.get(netId)
      const next = weak ? resolveDrivers([direct, ...weak]) : direct

      this.netState.set(netId, next)
      if (next === 'X' && this.hasTrueContention(drivers.values(), weak)) {
        this.contendedNets.add(netId)
      }
      if (next !== prev) {
        changed.add(netId)
      }
    }

    this.recomputeLedStates()
    return changed
  }

  /**
   * Compute live LED forward current, perceptual brightness, and overcurrent burnout
   * using Ohm's Law: I = (5V - Vf) / (R_anode + R_cathode).
   */
  private recomputeLedStates(): void {
    this.ledStates.clear()
    const nl = this.netlist
    if (!nl || nl.leds.length === 0) return

    for (const led of nl.leds) {
      this.ledStates.set(led.id, this.evaluateLed(led, nl.resistors))
    }
  }

  private evaluateLed(led: ExtractedLed, resistors: readonly ExtractedResistor[]): LedSimState {
    const anodeLevel = this.netState.get(led.anodeNet) ?? 'Z'
    const cathodeLevel = this.netState.get(led.cathodeNet) ?? 'Z'
    if (toBoolean(anodeLevel) !== true || toBoolean(cathodeLevel) !== false) {
      return { status: 'off', brightness: 0, currentMa: 0 }
    }

    const rAnode = this.minResistanceToStrong(led.anodeNet, '1', resistors)
    const rCathode = this.minResistanceToStrong(led.cathodeNet, '0', resistors)
    if (rAnode === null || rCathode === null) {
      return { status: 'off', brightness: 0, currentMa: 0 }
    }

    const totalOhms = rAnode + rCathode
    const currentMa = totalOhms === 0 ? Infinity : ((LED_SUPPLY_V - LED_VF_V) * 1000) / totalOhms

    if (currentMa > LED_MAX_SAFE_MA) {
      return { status: 'burned', brightness: 0, currentMa }
    }
    if (currentMa < LED_MIN_VISIBLE_MA) {
      return { status: 'off', brightness: 0, currentMa }
    }
    // Perceptual gamma curve: ~15mA (220Ω) = 100%, 6mA (470Ω) ≈ 66%, 3mA (1kΩ) ≈ 49%, 0.3mA (10kΩ) ≈ 17%.
    const brightness = Math.min(1, Math.max(0.12, Math.pow(currentMa / 15, 0.45)))
    return { status: 'lit', brightness, currentMa }
  }

  /** Minimum series resistance (Ω) from `startNet` to any strongly driven `targetLevel` ('1' or '0') net. */
  private minResistanceToStrong(
    startNet: NetId,
    targetLevel: '0' | '1',
    resistors: readonly ExtractedResistor[],
  ): number | null {
    if (this.directNetState.get(startNet) === targetLevel) return 0

    // Check 1-hop and 2-hop resistor paths (covers single resistor, series resistors, and potentiometers).
    let best: number | null = null
    for (const r1 of resistors) {
      const n1 = r1.netA === startNet ? r1.netB : r1.netB === startNet ? r1.netA : null
      if (!n1) continue
      if (this.directNetState.get(n1) === targetLevel) {
        best = best === null ? r1.ohms : Math.min(best, r1.ohms)
        continue
      }
      for (const r2 of resistors) {
        if (r2.id === r1.id) continue
        const n2 = r2.netA === n1 ? r2.netB : r2.netB === n1 ? r2.netA : null
        if (n2 && n2 !== startNet && this.directNetState.get(n2) === targetLevel) {
          const sum = r1.ohms + r2.ohms
          best = best === null ? sum : Math.min(best, sum)
        }
      }
    }
    return best
  }

  /**
   * True bus contention means conflicting drivers ('0' vs '1', or 'W0' vs 'W1') share a net.
   * A single gate propagating an unknown/floating 'X' is NOT reported as a bus short.
   */
  private hasTrueContention(directDrivers: Iterable<LogicLevel>, weakDrivers?: readonly LogicLevel[]): boolean {
    let strong0 = false
    let strong1 = false
    let weak0 = false
    let weak1 = false
    for (const level of directDrivers) {
      if (level === '0') strong0 = true
      else if (level === '1') strong1 = true
      else if (level === 'W0') weak0 = true
      else if (level === 'W1') weak1 = true
    }
    if (weakDrivers) {
      for (const level of weakDrivers) {
        if (level === 'W0') weak0 = true
        else if (level === 'W1') weak1 = true
      }
    }
    if (strong0 || strong1) return strong0 && strong1
    return weak0 && weak1
  }

  /**
   * Read the resolved level of a net while excluding a specific IC pin's own driver.
   * Used for BIDIRECTIONAL pins (like 74LS245) to prevent fake self-contention.
   */
  private readNetExcludingDriver(netId: NetId | undefined, driverKey: string): LogicLevel {
    if (!netId) return 'Z'
    const drivers = this.netDrivers.get(netId)
    if (!drivers) return 'Z'
    if (!drivers.has(driverKey)) return this.netState.get(netId) ?? 'Z'

    const others: LogicLevel[] = []
    for (const [key, level] of drivers) {
      if (key !== driverKey) others.push(level)
    }
    const directOther = resolveDrivers(others)
    if (isStrong(directOther)) return directOther

    // Include any weak pull-up/pull-down from adjacent strong resistor neighbors.
    const weak: LogicLevel[] = []
    for (const neighbor of this.resistorAdj.get(netId) ?? []) {
      const nLevel = this.directNetState.get(neighbor) ?? 'Z'
      if (isStrong(nLevel)) weak.push(weaken(nLevel))
    }
    return weak.length > 0 ? resolveDrivers([directOther, ...weak]) : directOther
  }

  private isICPowered(ic: ExtractedIC): boolean {
    let hasVcc = false
    let hasGnd = false
    for (const pinDef of ic.def.pins) {
      if (pinDef.role === 'VCC') {
        hasVcc = true
        const netId = ic.pinToNet[pinDef.pin]
        if (!netId || this.getNetState(netId) !== '1') return false
      } else if (pinDef.role === 'GND') {
        hasGnd = true
        const netId = ic.pinToNet[pinDef.pin]
        if (!netId || this.getNetState(netId) !== '0') return false
      }
    }
    return hasVcc && hasGnd
  }

  private evaluateIC(icId: string): void {
    const ic = this.icMap.get(icId)
    if (!ic) return

    // Centralized power check: unpowered chips float all outputs to 'Z'.
    if (!this.isICPowered(ic)) {
      this.unpoweredICs.add(icId)
      for (const pinDef of ic.def.pins) {
        if (pinDef.role === 'OUTPUT' || pinDef.role === 'BIDIRECTIONAL') {
          this.schedulePinDrive(ic, pinDef.pin, 'Z', pinDef.delayNs)
        }
      }
      return
    }
    this.unpoweredICs.delete(icId)

    // Gather inputs (excluding own driver on bidirectional pins).
    const inputs: Record<number, LogicLevel> = {}
    for (const pinDef of ic.def.pins) {
      if (pinDef.role === 'INPUT') {
        const netId = ic.pinToNet[pinDef.pin]
        inputs[pinDef.pin] = netId ? this.getNetState(netId) : 'Z'
      } else if (pinDef.role === 'BIDIRECTIONAL') {
        inputs[pinDef.pin] = this.readNetExcludingDriver(
          ic.pinToNet[pinDef.pin],
          `ic:${ic.instanceId}:${pinDef.pin}`,
        )
      }
    }

    const currentState = this.icStates.get(icId)
    const result = ic.def.evaluate(inputs, currentState, {
      timeNs: this.timeNs,
      param: this.icParams.get(icId),
      rcTiming: this.icRCTiming.get(icId),
    })

    if (result.nextState !== undefined) {
      this.icStates.set(icId, result.nextState)
    }

    for (const pinDef of ic.def.pins) {
      if (pinDef.role !== 'OUTPUT' && pinDef.role !== 'BIDIRECTIONAL') continue
      const targetLevel = result.outputs[pinDef.pin] ?? 'Z'
      this.schedulePinDrive(ic, pinDef.pin, targetLevel, pinDef.delayNs)
    }

    if (result.nextWakeupNs !== undefined && result.nextWakeupNs > this.timeNs) {
      const existing = this.pendingWakeups.get(icId)
      if (existing === undefined || result.nextWakeupNs < existing) {
        this.pendingWakeups.set(icId, result.nextWakeupNs)
        this.eventQueue.push({
          timeNs: result.nextWakeupNs,
          seq: ++this.seq,
          kind: 'WAKE_IC',
          icId,
        })
      }
    }
  }

  private schedulePinDrive(ic: ExtractedIC, pin: number, level: LogicLevel, pinDelayNs?: number): void {
    const key = `${ic.instanceId}:${pin}`
    if (this.lastDriven.get(key) === level) return
    this.lastDriven.set(key, level)

    const delay = Math.max(0, pinDelayNs ?? ic.def.propagationDelayNs)
    this.eventQueue.push({
      timeNs: this.timeNs + delay,
      seq: ++this.seq,
      kind: 'DRIVE_PIN',
      icId: ic.instanceId,
      pin,
      level,
    })
  }
}
