import { MinHeap } from '../dsa/MinHeap'
import { Queue } from '../dsa/Queue'
import { isStrong, resolveDrivers, weaken, type LogicLevel } from './logic'
import type { Diagnostic, ExtractedIC, NetId, Netlist } from './NetlistExtractor'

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
    this.pendingWakeups.clear()
    this.lastDriven.clear()
    this.netDrivers.clear()
    this.directNetState.clear()
    this.netState.clear()
    this.resistorAdj.clear()
    this.netToDependentICs.clear()
    this.unpoweredICs.clear()
    this.contendedNets.clear()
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

      if (!this.icStates.has(ic.instanceId) && ic.def.createState) {
        this.icStates.set(ic.instanceId, ic.def.createState())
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

    // Initial evaluation of every IC at t = 0.
    for (const ic of netlist.ics) {
      this.evaluateIC(ic.instanceId)
    }
  }

  /** Update a runtime parameter for a specific IC (e.g. potentiometer knob 0..1 for NE555). */
  setICParam(icId: string, param: number): void {
    this.icParams.set(icId, param)
    if (this.icMap.has(icId)) {
      this.evaluateIC(icId)
    }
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
   */
  advanceTo(targetTimeNs: number, maxEvents = this.maxEventsPerStabilize): boolean {
    let processed = 0
    const recentICs = new Set<string>()
    const recentNets = new Set<NetId>()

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

    if (targetTimeNs > this.timeNs) {
      this.timeNs = targetTimeNs
    }
    return true
  }

  getNetState(netId: NetId): LogicLevel {
    return this.netState.get(netId) ?? 'Z'
  }

  getHoleState(holeKey: string): LogicLevel {
    const netId = this.netlist?.holeToNet.get(holeKey)
    return netId ? this.getNetState(netId) : 'Z'
  }

  getDiagnostics(): Diagnostic[] {
    const list: Diagnostic[] = [...(this.netlist?.diagnostics ?? [])]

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

    return changed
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
