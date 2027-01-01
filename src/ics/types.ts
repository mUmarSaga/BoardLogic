import type { LogicLevel } from '../engine/logic'

export type { LogicLevel } from '../engine/logic'

export type PinRole = 'INPUT' | 'OUTPUT' | 'BIDIRECTIONAL' | 'VCC' | 'GND'

export type ICCategory =
  | 'gate'
  | 'register'
  | 'bus'
  | 'alu'
  | 'counter'
  | 'mux'
  | 'memory'
  | 'timer'

export interface PinDef {
  /** 1-based physical DIP pin number matching the datasheet. */
  readonly pin: number
  /** Short datasheet label shown in tooltips and schematics (e.g. '1A', 'OE̅', 'CLK'). */
  readonly label: string
  readonly role: PinRole
  /** Optional per-pin propagation delay override in nanoseconds. */
  readonly delayNs?: number
}

export interface RCTiming {
  /** 'astable' (TRIG==THRES) or 'monostable' (DISCH==THRES, push-button on TRIG). */
  readonly mode?: 'astable' | 'monostable'
  /** Real-world HIGH duration in nanoseconds: astable ln(2)*(R1+R2)*C, monostable ln(3)*R*C */
  readonly tHighNs: number
  /** Real-world LOW duration in nanoseconds: astable ln(2)*R2*C, monostable 0 */
  readonly tLowNs: number
  /** Resulting astable frequency in Hz (0 for monostable) */
  readonly frequencyHz: number
}

export interface EvalContext {
  /** Current simulation timestamp in nanoseconds. */
  readonly timeNs: number
  /** Optional runtime parameter (e.g. potentiometer wiper 0..1 for NE555). */
  readonly param?: number
  /** Real-world RC timing extracted from resistors & capacitors wired to timer pins (NE555). */
  readonly rcTiming?: RCTiming
}

export interface EvalResult<TState = undefined> {
  /** Map of 1-based output/bidirectional pin number -> driven LogicLevel. */
  readonly outputs: Readonly<Record<number, LogicLevel>>
  /** Updated immutable state for sequential chips. Omit for stateless gates. */
  readonly nextState?: TState
  /** Optional future timestamp (ns) at which the engine should wake this IC (e.g. NE555 clock). */
  readonly nextWakeupNs?: number
}

/**
 * Self-contained single-file IC contract (`src/ics/<chip>.ts`).
 *
 * Authoring rules for chip contributors:
 * 1. Declare all 2 * pinsPerSide pins consecutively (1..2*pinsPerSide) with exact datasheet roles.
 * 2. Do NOT check VCC/GND power inside `evaluate()` — the engine automatically forces outputs
 *    to 'Z' and emits UNPOWERED_IC when power pins are missing or wrong.
 * 3. Keep `evaluate()` pure: never mutate `state` in place; return a new `nextState` object instead.
 * 4. For BIDIRECTIONAL pins (like 74LS245), the engine supplies the net state *excluding* this IC's
 *    own driver, preventing self-contention. Return 'Z' when driving is disabled.
 * 5. For edge-triggered chips, store `prevClk` inside `state` and compare against the new clock input.
 * 6. Register the exported definition inside `src/ics/index.ts`.
 */
export interface ICDef<TState = undefined> {
  readonly id: string
  readonly name: string
  readonly category: ICCategory
  readonly pinsPerSide: number
  /** Pin-row spacing in breadboard pitches (0.1" units). 3 = standard 0.3" DIP (default), 6 = wide 0.6" DIP (e.g. AT28C16). */
  readonly rowSpan?: 3 | 6
  readonly propagationDelayNs: number
  readonly pins: readonly PinDef[]
  readonly createState?: () => TState
  readonly cloneState?: (state: TState) => TState
  readonly evaluate: (
    inputs: Readonly<Record<number, LogicLevel>>,
    state: TState,
    ctx: EvalContext,
  ) => EvalResult<TState>
}

/** Type-erased IC definition used by the registry, simulator, and generic DipIC wrapper. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyICDef = ICDef<any>
