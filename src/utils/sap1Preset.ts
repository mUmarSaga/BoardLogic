import {
  BOARD_H,
  RAIL_H,
  RAIL_X,
  boardBounds,
  colX,
  type Board,
  type Pt,
} from '../ui/Breadboard'
import type { CircuitState, WireData } from './circuitIO'
import { DipIC } from '../parts/DipIC'
import { getICDef } from '../ics'
import type { State74189 } from '../ics/74189'
import type {
  CapacitorItem,
  LedColor,
  LedItem,
  PotentiometerItem,
  PowerPinItem,
  ResistorItem,
} from '../parts/BoardComponents'

// ============================================================================
// BEN EATER SAP-1 16-BIT MICROCODE CONTROL WORD
// ============================================================================
// Upper byte (AT28C16-HI, I/O7..I/O0): HLT, MI, RI, RO, IO, II, AI, AO
// Lower byte (AT28C16-LO, I/O7..I/O0): EO,  SU, BI, OI, CE, CO, J,  FI
const HLT = 1 << 15 // Active HIGH
const MI  = 1 << 14 // Active LOW  (74LS173 G1/G2)
const RI  = 1 << 13 // Active HIGH (gated with CLK via 74LS00 -> 74189 WE̅)
const RO  = 1 << 12 // Active LOW  (74LS245 OE̅)
const IO  = 1 << 11 // Active LOW  (74LS245 OE̅)
const II  = 1 << 10 // Active LOW  (74LS173 G1/G2)
const AI  = 1 << 9  // Active LOW  (74LS173 G1/G2)
const AO  = 1 << 8  // Active LOW  (74LS245 OE̅)
const EO  = 1 << 7  // Active LOW  (74LS245 OE̅)
const SU  = 1 << 6  // Active HIGH (74LS86 XOR + 74LS283 C0)
const BI  = 1 << 5  // Active LOW  (74LS173 G1/G2)
const OI  = 1 << 4  // Active LOW  (74LS173 G1/G2)
const CE  = 1 << 3  // Active HIGH (74LS161 ENP/ENT)
const CO  = 1 << 2  // Active LOW  (74LS245 OE̅)
const J   = 1 << 1  // Active LOW  (74LS161 LOAD̅)
const FI  = 1 << 0  // Active LOW  (74LS173 G1/G2)

// Bitmask of signals that are active-LOW in hardware (inverted when programmed into EEPROMs)
const ACTIVE_LOW_MASK = MI | RO | IO | II | AI | AO | EO | BI | OI | CO | J | FI

// SAP-1 Opcodes (4-bit upper nibble of Instruction Register)
export const SAP1_OP = {
  NOP: 0x0,
  LDA: 0x1,
  ADD: 0x2,
  SUB: 0x3,
  STA: 0x4,
  LDI: 0x5,
  JMP: 0x6,
  JC:  0x7,
  JZ:  0x8,
  OUT: 0xe,
  HLT: 0xf,
} as const

/**
 * Build Ben Eater's exact 2048-byte microcode ROM images for AT28C16-HI and AT28C16-LO.
 * Address lines: A2..A0 = T-step (0..7), A6..A3 = Opcode (0..15), A8 = ZF, A9 = CF.
 */
function buildMicrocodeRoms(): { hi: Uint8Array; lo: Uint8Array } {
  const hi = new Uint8Array(2048)
  const lo = new Uint8Array(2048)

  const baseTemplate: Record<number, readonly number[]> = {
    [SAP1_OP.NOP]: [CO | MI, RO | II | CE, 0,       0,            0],
    [SAP1_OP.LDA]: [CO | MI, RO | II | CE, IO | MI, RO | AI,      0],
    [SAP1_OP.ADD]: [CO | MI, RO | II | CE, IO | MI, RO | BI,      EO | AI | FI],
    [SAP1_OP.SUB]: [CO | MI, RO | II | CE, IO | MI, RO | BI,      EO | AI | SU | FI],
    [SAP1_OP.STA]: [CO | MI, RO | II | CE, IO | MI, AO | RI,      0],
    [SAP1_OP.LDI]: [CO | MI, RO | II | CE, IO | AI, 0,            0],
    [SAP1_OP.JMP]: [CO | MI, RO | II | CE, IO | J,  0,            0],
    [SAP1_OP.JC]:  [CO | MI, RO | II | CE, 0,       0,            0], // Overridden when CF=1
    [SAP1_OP.JZ]:  [CO | MI, RO | II | CE, 0,       0,            0], // Overridden when ZF=1
    [SAP1_OP.OUT]: [CO | MI, RO | II | CE, AO | OI, 0,            0],
    [SAP1_OP.HLT]: [CO | MI, RO | II | CE, HLT,     0,            0],
  }

  for (let cf = 0; cf <= 1; cf++) {
    for (let zf = 0; zf <= 1; zf++) {
      for (let opcode = 0; opcode < 16; opcode++) {
        for (let step = 0; step < 8; step++) {
          let word = baseTemplate[opcode]?.[step] ?? (step === 0 ? CO | MI : step === 1 ? RO | II | CE : 0)
          if (opcode === SAP1_OP.JC && cf === 1 && step === 2) word = IO | J
          if (opcode === SAP1_OP.JZ && zf === 1 && step === 2) word = IO | J

          const hwWord = word ^ ACTIVE_LOW_MASK
          const addr = (cf << 9) | (zf << 8) | (opcode << 3) | step
          hi[addr] = (hwWord >> 8) & 0xff
          lo[addr] = hwWord & 0xff
        }
      }
    }
  }

  return { hi, lo }
}

/**
 * Default SAP-1 machine-code program (Ben Eater's classic 14 + 28 = 42 example):
 *   0: LDA 14   (0x1E) -> A = RAM[14] = 14
 *   1: ADD 15   (0x2F) -> A = 14 + 28 = 42, update CF/ZF
 *   2: OUT      (0xE0) -> Output Register = 42 (00101010)
 *   3: HLT      (0xF0) -> Halt clock
 *  14: 14       (0x0E)
 *  15: 28       (0x1C)
 */
export const DEFAULT_SAP1_PROGRAM: readonly number[] = [
  0x1e, 0x2f, 0xe0, 0xf0,
  0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x0e, 0x1c,
]

// ============================================================================
// BREADBOARD LAYOUT & COLLISION-FREE HOLE ALLOCATOR
// ============================================================================
const PITCH_Y = BOARD_H - RAIL_H // 18 pitches per stacked board (shared rails)
const RIGHT_COL_X = 78           // 12-pitch central channel (x=66..78) for the 8-bit W-Bus

class Sap1Builder {
  readonly boards: Board[] = []
  readonly wires: WireData[] = []
  readonly parts: DipIC[] = []
  readonly powerPins: PowerPinItem[] = []
  readonly resistors: ResistorItem[] = []
  readonly capacitors: CapacitorItem[] = []
  readonly pots: PotentiometerItem[] = []
  readonly leds: LedItem[] = []

  private readonly usedHoles = new Set<string>()
  private compSeq = 0

  private key(p: Pt): string {
    return `${p.x},${p.y}`
  }

  private claim(p: Pt): Pt {
    const k = this.key(p)
    if (this.usedHoles.has(k)) {
      throw new Error(`SAP-1 layout collision at (${p.x}, ${p.y})`)
    }
    this.usedHoles.add(k)
    return p
  }

  addBoard(id: string, x: number, y: number, topRail: boolean, bottomRail: boolean): Board {
    const b: Board = { id, x, y, topRail, bottomRail }
    this.boards.push(b)
    return b
  }

  /** Place an IC at board-local column `localCol` (0..62), auto-reserving all its pin holes. */
  placeIC(board: Board, defId: string, instanceId: string, localCol: number, programmedState?: unknown): DipIC {
    const def = getICDef(defId)
    if (!def) throw new Error(`Unknown IC in SAP-1: ${defId}`)
    const ic = new DipIC(def, instanceId, programmedState)
    ic.x = board.x + colX(localCol)
    ic.y = ic.snapY(board.y)
    for (const p of ic.pins()) this.claim(p)
    this.parts.push(ic)
    return ic
  }

  /** Allocate a free hole in the same 5-hole vertical tie-strip as an existing point `p`. */
  sameStripTap(p: Pt): Pt {
    const board = this.boardOf(p)
    const localY = p.y - board.y
    const rows = localY <= 9 ? [8, 7, 6, 5, 9] : [13, 14, 15, 16, 12]
    for (const ly of rows) {
      const candidate = { x: p.x, y: board.y + ly }
      if (!this.usedHoles.has(this.key(candidate))) {
        return this.claim(candidate)
      }
    }
    throw new Error(`No free holes left in strip at (${p.x}, ${p.y})`)
  }

  /** Allocate a free hole in the same 5-hole vertical tie-strip as an IC pin. */
  pinTap(ic: DipIC, pin: number): Pt {
    return this.sameStripTap(ic.pinHole(pin))
  }

  /** Allocate a free hole in an arbitrary board-local column (`half = 'top' | 'bot'`). */
  stripTap(board: Board, localCol: number, half: 'top' | 'bot'): Pt {
    const wx = board.x + colX(localCol)
    const rows = half === 'top' ? [9, 8, 7, 6, 5] : [12, 13, 14, 15, 16]
    for (const ly of rows) {
      const candidate = { x: wx, y: board.y + ly }
      if (!this.usedHoles.has(this.key(candidate))) {
        return this.claim(candidate)
      }
    }
    throw new Error(`No free holes in board ${board.id} col ${localCol} (${half})`)
  }

  /** Allocate the nearest free hole on a board's top or bottom power rail. */
  railTap(board: Board, side: 'top' | 'bottom', rail: 'vcc' | 'gnd', nearWorldX: number): Pt {
    if (side === 'top' && !board.topRail) side = 'bottom'
    if (side === 'bottom' && !board.bottomRail) side = 'top'
    const ly = side === 'top' ? (rail === 'vcc' ? 2.5 : 1.5) : rail === 'vcc' ? 20.5 : 19.5
    const localNear = nearWorldX - board.x
    const sorted = [...RAIL_X].sort((a, b) => Math.abs(a - localNear) - Math.abs(b - localNear))
    for (const lx of sorted) {
      const candidate = { x: board.x + lx, y: board.y + ly }
      if (!this.usedHoles.has(this.key(candidate))) {
        return this.claim(candidate)
      }
    }
    throw new Error(`No free ${rail} rail holes on board ${board.id}`)
  }

  /** Wire VCC and GND pins of an IC to its board's power rails. */
  powerIC(ic: DipIC): void {
    const vccPin = ic.def.pins.find((p) => p.role === 'VCC')
    const gndPin = ic.def.pins.find((p) => p.role === 'GND')
    if (vccPin) {
      const p = this.pinTap(ic, vccPin.pin)
      const b = this.boardOf(p)
      this.wire(p, this.railTap(b, 'top', 'vcc', p.x), '#ef4444')
    }
    if (gndPin) {
      const p = this.pinTap(ic, gndPin.pin)
      const b = this.boardOf(p)
      this.wire(p, this.railTap(b, 'bottom', 'gnd', p.x), '#3b82f6')
    }
  }

  tiePin(ic: DipIC, pin: number, rail: 'vcc' | 'gnd'): void {
    const p = this.pinTap(ic, pin)
    const b = this.boardOf(p)
    const side = p.y - b.y <= 9 ? 'top' : 'bottom'
    this.wire(p, this.railTap(b, side, rail, p.x), rail === 'vcc' ? '#ef4444' : '#3b82f6')
  }

  wire(a: Pt, b: Pt, color: string, bendX?: number): void {
    if (a.x === b.x || a.y === b.y) {
      this.wires.push({ color, pts: [a, b] })
      return
    }
    if (bendX !== undefined) {
      this.wires.push({ color, pts: [a, { x: bendX, y: a.y }, { x: bendX, y: b.y }, b] })
      return
    }
    this.wires.push({ color, pts: [a, { x: b.x, y: a.y }, b] })
  }

  wirePins(icA: DipIC, pinA: number, icB: DipIC, pinB: number, color: string, bendX?: number): void {
    this.wire(this.pinTap(icA, pinA), this.pinTap(icB, pinB), color, bendX)
  }

  /** Daisy-chain a high-fanout signal (like CLK or control lines) across many IC pins using distinct holes per strip. */
  wireNet(source: Pt, targets: readonly Pt[], color: string, bendX?: number): void {
    let prev = source
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i]
      this.wire(prev, target, color, bendX)
      if (i < targets.length - 1) {
        prev = this.sameStripTap(target)
      }
    }
  }

  addResistor(a: Pt, b: Pt, ohms: number, id?: string): void {
    this.resistors.push({ id: id ?? `r-${++this.compSeq}`, a, b, ohms })
  }

  addCapacitor(a: Pt, b: Pt, value: CapacitorItem['value'], id?: string): void {
    this.capacitors.push({ id: id ?? `c-${++this.compSeq}`, a, b, value })
  }

  addLed(sourceTap: Pt, board: Board, localCol: number, color: LedColor, id: string): void {
    const resMid = this.stripTap(board, localCol, 'bot')
    const ledAnode = this.stripTap(board, localCol, 'bot')
    const ledCathode = this.railTap(board, 'bottom', 'gnd', ledAnode.x)
    this.addResistor(sourceTap, resMid, 470, `r-${id}`)
    this.leds.push({ id, anode: ledAnode, cathode: ledCathode, color })
  }

  private boardOf(p: Pt): Board {
    const b = this.boards.find((bd) => {
      const r = boardBounds(bd)
      return p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom
    })
    if (!b) throw new Error(`Point (${p.x}, ${p.y}) not on any SAP-1 board`)
    return b
  }
}

/**
 * Build Ben Eater's complete 8-Bit SAP-1 Breadboard Computer:
 *  - Left Column (L0..L4): Clock, MAR, 16x8 RAM, Instruction Register, Microcode Control (2x AT28C16)
 *  - Center Channel:       8-Bit W-Bus (with 10k pull-downs & 8 red Bus LEDs)
 *  - Right Column (R0..R4): Program Counter, Reg A, 8-Bit ALU, Reg B + Flags (CF/ZF), Output Register
 */
export function buildSap1Preset(program: readonly number[] = DEFAULT_SAP1_PROGRAM): CircuitState {
  const b = new Sap1Builder()

  // 1. Spawn Ben Eater's iconic 2-column × 5-board snapped layout (10 boards total)
  const L0 = b.addBoard('L0', 0, 0 * PITCH_Y, true, false)  // Clock Module
  const L1 = b.addBoard('L1', 0, 1 * PITCH_Y, true, false)  // MAR
  const L2 = b.addBoard('L2', 0, 2 * PITCH_Y, true, false)  // 16x8 RAM
  const L3 = b.addBoard('L3', 0, 3 * PITCH_Y, true, false)  // Instruction Register
  const L4 = b.addBoard('L4', 0, 4 * PITCH_Y, true, true)   // Microcode Control (2x AT28C16)

  const R0 = b.addBoard('R0', RIGHT_COL_X, 0 * PITCH_Y, true, false) // W-Bus LEDs + Program Counter
  const R1 = b.addBoard('R1', RIGHT_COL_X, 1 * PITCH_Y, true, false) // Register A
  const R2 = b.addBoard('R2', RIGHT_COL_X, 2 * PITCH_Y, true, false) // 8-Bit ALU
  const R3 = b.addBoard('R3', RIGHT_COL_X, 3 * PITCH_Y, true, false) // Register B + Flags (CF, ZF)
  const R4 = b.addBoard('R4', RIGHT_COL_X, 4 * PITCH_Y, true, true)  // Output Register

  // 2. Power distribution: single +5V and GND source on L0, chained to all 10 boards
  const pwrVcc = b.railTap(L0, 'top', 'vcc', 4)
  const pwrGnd = b.railTap(L0, 'top', 'gnd', 4)
  b.powerPins.push(
    { id: 'sap1-vcc', pos: pwrVcc, level: '1' },
    { id: 'sap1-gnd', pos: pwrGnd, level: '0' },
  )

  const leftBoards = [L0, L1, L2, L3, L4]
  const rightBoards = [R0, R1, R2, R3, R4]
  for (let i = 0; i < leftBoards.length - 1; i++) {
    b.wire(b.railTap(leftBoards[i], 'top', 'vcc', 5), b.railTap(leftBoards[i + 1], 'top', 'vcc', 5), '#ef4444')
    b.wire(b.railTap(leftBoards[i], 'top', 'gnd', 6), b.railTap(leftBoards[i + 1], 'top', 'gnd', 6), '#3b82f6')
    b.wire(b.railTap(rightBoards[i], 'top', 'vcc', RIGHT_COL_X + 5), b.railTap(rightBoards[i + 1], 'top', 'vcc', RIGHT_COL_X + 5), '#ef4444')
    b.wire(b.railTap(rightBoards[i], 'top', 'gnd', RIGHT_COL_X + 6), b.railTap(rightBoards[i + 1], 'top', 'gnd', RIGHT_COL_X + 6), '#3b82f6')
  }
  // Cross-bridge L0 -> R0 top rails and L4/R4 bottom rails
  b.wire(b.railTap(L0, 'top', 'vcc', 60), b.railTap(R0, 'top', 'vcc', RIGHT_COL_X + 4), '#ef4444')
  b.wire(b.railTap(L0, 'top', 'gnd', 59), b.railTap(R0, 'top', 'gnd', RIGHT_COL_X + 4), '#3b82f6')
  b.wire(b.railTap(L4, 'top', 'vcc', 5), b.railTap(L4, 'bottom', 'vcc', 5), '#ef4444')
  b.wire(b.railTap(L4, 'top', 'gnd', 6), b.railTap(L4, 'bottom', 'gnd', 6), '#3b82f6')
  b.wire(b.railTap(R4, 'top', 'vcc', RIGHT_COL_X + 5), b.railTap(R4, 'bottom', 'vcc', RIGHT_COL_X + 5), '#ef4444')
  b.wire(b.railTap(R4, 'top', 'gnd', RIGHT_COL_X + 6), b.railTap(R4, 'bottom', 'gnd', RIGHT_COL_X + 6), '#3b82f6')

  // 3. Central 8-Bit W-Bus anchor strips on R0 (cols 2..9, top half) with 10k pull-downs & 8 red Bus LEDs
  const busAnchors: Pt[] = []
  for (let bit = 0; bit < 8; bit++) {
    const col = 2 + (7 - bit) // MSB (bit 7) on left, LSB (bit 0) on right (Ben Eater convention)
    const tap = b.stripTap(R0, col, 'top')
    busAnchors[bit] = tap
    b.addResistor(b.stripTap(R0, col, 'top'), b.railTap(R0, 'top', 'gnd', tap.x), 10_000, `r-bus-pd-${bit}`)
    b.addLed(b.stripTap(R0, col, 'top'), R0, col, 'red', `led-bus-${bit}`)
  }
  const busX = (bit: number) => 68 + bit // Vertical W-Bus trunk X in central gap (68..75)
  const tapBus = (bit: number, pt: Pt, color = '#f97316') => {
    b.wire(busAnchors[bit], pt, color, busX(bit))
    busAnchors[bit] = b.sameStripTap(pt)
  }

  // ============================================================================
  // L0: CLOCK MODULE (NE555 + 74LS04 + 74LS08 + Pot + Blue CLK LED)
  // ============================================================================
  const clk555 = b.placeIC(L0, 'NE555', 'SAP1-CLK-555', 14)
  const clkInv = b.placeIC(L0, '74LS04', 'SAP1-CLK-INV', 28)
  const clkAnd = b.placeIC(L0, '74LS08', 'SAP1-CLK-AND', 40)
  b.powerIC(clk555)
  b.powerIC(clkInv)
  b.powerIC(clkAnd)

  // NE555 astable RC (~1.4 Hz with 1k + 100k pot + 10uF)
  b.tiePin(clk555, 4, 'vcc') // RESET̅ = HIGH
  b.wirePins(clk555, 2, clk555, 6, '#f59e0b') // TRIG <-> THRES
  b.addResistor(b.pinTap(clk555, 7), b.railTap(L0, 'top', 'vcc', clk555.pinHole(7).x), 1000, 'r1-clk')
  const potPos: Pt = { x: L0.x + colX(22), y: L0.y + 7 }
  b.pots.push({ id: 'pot-sap1-clk', pos: potPos, maxOhms: 100_000, wiper: 0.5 })
  b.wire(b.pinTap(clk555, 7), { x: potPos.x - 1, y: L0.y + 6 }, '#22c55e')
  b.wire({ x: potPos.x, y: L0.y + 6 }, b.pinTap(clk555, 6), '#eab308')
  b.addCapacitor(b.pinTap(clk555, 2), b.railTap(L0, 'top', 'gnd', clk555.pinHole(2).x), '10uF', 'c-clk')

  // Gate rawCLK with !HLT: clkInv gate 1 (pin 1 -> 2) = HLT̅; clkAnd gate 1 (pins 1,2 -> 3) = CLK
  // clkInv gate 2 (pin 3 -> 4) = CLK̅ (drives microcode step counter on falling edge)
  b.wirePins(clk555, 3, clkAnd, 1, '#38bdf8')
  b.wirePins(clkInv, 2, clkAnd, 2, '#38bdf8')
  b.wirePins(clkAnd, 3, clkInv, 3, '#38bdf8')
  b.addLed(b.pinTap(clkAnd, 3), L0, 52, 'blue', 'led-clk')

  // ============================================================================
  // R0: PROGRAM COUNTER (74LS161 + 74LS245 + 4 Green LEDs)
  // ============================================================================
  const pc = b.placeIC(R0, '74LS161', 'SAP1-PC', 22)
  const pcBus = b.placeIC(R0, '74LS245', 'SAP1-PC-BUS', 36)
  b.powerIC(pc)
  b.powerIC(pcBus)

  b.tiePin(pc, 1, 'vcc')      // CLR̅ = HIGH
  b.tiePin(pcBus, 1, 'vcc')   // DIR = A -> B
  // PC outputs QA..QD (pins 14, 13, 12, 11) -> pcBus A1..A4 (pins 2..5) & 4 green LEDs
  const pcQPins = [14, 13, 12, 11] as const
  const pcDPins = [3, 4, 5, 6] as const
  for (let bit = 0; bit < 4; bit++) {
    b.wirePins(pc, pcQPins[bit], pcBus, 2 + bit, '#22c55e')
    b.addLed(b.pinTap(pc, pcQPins[bit]), R0, 52 + (3 - bit) * 2, 'green', `led-pc-${bit}`)
    // Bus -> PC parallel load inputs A..D (for JMP/JC/JZ)
    tapBus(bit, b.pinTap(pc, pcDPins[bit]), '#22c55e')
    // pcBus B1..B4 (pins 18..15) -> Bus bits 0..3
    tapBus(bit, b.pinTap(pcBus, 18 - bit), '#22c55e')
  }
  // Upper 4 inputs A5..A8 (pins 6..9) of pcBus tied LOW so CO drives 0 on bits 4..7
  for (let bit = 4; bit < 8; bit++) {
    b.tiePin(pcBus, 2 + bit, 'gnd')
    tapBus(bit, b.pinTap(pcBus, 18 - bit), '#22c55e')
  }

  // ============================================================================
  // L1: MEMORY ADDRESS REGISTER (74LS173 + 4 Yellow LEDs)
  // ============================================================================
  const mar = b.placeIC(L1, '74LS173', 'SAP1-MAR', 18)
  b.powerIC(mar)
  b.tiePin(mar, 1, 'gnd')  // M = LOW (outputs always enabled)
  b.tiePin(mar, 2, 'gnd')  // N = LOW
  b.tiePin(mar, 15, 'gnd') // CLR = LOW
  const d173 = [14, 13, 12, 11] as const // 1D..4D
  const q173 = [3, 4, 5, 6] as const     // 1Q..4Q
  for (let bit = 0; bit < 4; bit++) {
    tapBus(bit, b.pinTap(mar, d173[bit]), '#eab308')
    b.addLed(b.pinTap(mar, q173[bit]), L1, 34 + (3 - bit) * 2, 'yellow', `led-mar-${bit}`)
  }

  // ============================================================================
  // L2: 16×8 RAM MODULE (2× 74189 + 2× 74LS04 + 74LS245 + 74LS00 WE gate + 8 Red LEDs)
  // ============================================================================
  const hiData = new Uint8Array(16)
  const loData = new Uint8Array(16)
  for (let i = 0; i < 16; i++) {
    const byte = program[i] ?? 0
    hiData[i] = (byte >> 4) & 0x0f
    loData[i] = byte & 0x0f
  }
  const initHi: State74189 = { data: hiData, xMask: new Uint8Array(16) }
  const initLo: State74189 = { data: loData, xMask: new Uint8Array(16) }

  const ramHi = b.placeIC(L2, '74189', 'SAP1-RAM-HI', 4, initHi)
  const ramLo = b.placeIC(L2, '74189', 'SAP1-RAM-LO', 14, initLo)
  const ramInvHi = b.placeIC(L2, '74LS04', 'SAP1-RAM-INV-HI', 24)
  const ramInvLo = b.placeIC(L2, '74LS04', 'SAP1-RAM-INV-LO', 33)
  const ramBus = b.placeIC(L2, '74LS245', 'SAP1-RAM-BUS', 42)
  const ramWeGate = b.placeIC(L2, '74LS00', 'SAP1-RAM-WE', 54)
  for (const ic of [ramHi, ramLo, ramInvHi, ramInvLo, ramBus, ramWeGate]) b.powerIC(ic)

  b.tiePin(ramHi, 2, 'gnd')  // CS̅ = LOW
  b.tiePin(ramLo, 2, 'gnd')  // CS̅ = LOW
  b.tiePin(ramBus, 1, 'vcc') // DIR = A -> B
  // WE̅ = !(RI & CLK) from ramWeGate gate 1 (pin 3)
  b.wirePins(ramWeGate, 3, ramHi, 3, '#a855f7')
  b.wirePins(ramWeGate, 3, ramLo, 3, '#a855f7')
  // 10k pull-down on RI (gate 1A) so the RAM isn't written at power-on, before the microcode EEPROM drives RI
  b.addResistor(b.pinTap(ramWeGate, 1), b.railTap(L2, 'bottom', 'gnd', ramWeGate.pinHole(1).x), 10_000, 'r-ram-ri-pd')

  // MAR 1Q..4Q -> RAM A0..A3 (pins 1, 15, 14, 13)
  const ramAddrPins = [1, 15, 14, 13] as const
  for (let bit = 0; bit < 4; bit++) {
    const marOut = b.pinTap(mar, q173[bit])
    b.wireNet(marOut, [b.pinTap(ramHi, ramAddrPins[bit]), b.pinTap(ramLo, ramAddrPins[bit])], '#eab308')
  }

  // RAM data in D1..D4 (pins 4, 6, 10, 12) from W-Bus; inverted outputs O1̅..O4̅ (pins 5, 7, 9, 11) -> 74LS04 -> ramBus
  const ramDPins = [4, 6, 10, 12] as const
  const ramOPins = [5, 7, 9, 11] as const
  const invIn = [1, 3, 5, 9] as const
  const invOut = [2, 4, 6, 8] as const
  for (let bit = 0; bit < 4; bit++) {
    // Low nibble (bits 0..3)
    tapBus(bit, b.pinTap(ramLo, ramDPins[bit]), '#ef4444')
    b.wirePins(ramLo, ramOPins[bit], ramInvLo, invIn[bit], '#f97316')
    b.wirePins(ramInvLo, invOut[bit], ramBus, 2 + bit, '#f97316')
    tapBus(bit, b.pinTap(ramBus, 18 - bit), '#ef4444')

    // High nibble (bits 4..7)
    tapBus(bit + 4, b.pinTap(ramHi, ramDPins[bit]), '#ef4444')
    b.wirePins(ramHi, ramOPins[bit], ramInvHi, invIn[bit], '#f97316')
    b.wirePins(ramInvHi, invOut[bit], ramBus, 6 + bit, '#f97316')
    tapBus(bit + 4, b.pinTap(ramBus, 14 - bit), '#ef4444')
  }

  // ============================================================================
  // L3: INSTRUCTION REGISTER (2× 74LS173 + 74LS245 + 4 Blue + 4 Yellow LEDs)
  // ============================================================================
  const irHi = b.placeIC(L3, '74LS173', 'SAP1-IR-HI', 8)
  const irLo = b.placeIC(L3, '74LS173', 'SAP1-IR-LO', 19)
  const irBus = b.placeIC(L3, '74LS245', 'SAP1-IR-BUS', 30)
  for (const ic of [irHi, irLo, irBus]) b.powerIC(ic)

  for (const reg of [irHi, irLo]) {
    b.tiePin(reg, 1, 'gnd')
    b.tiePin(reg, 2, 'gnd')
    b.tiePin(reg, 15, 'gnd')
  }
  b.tiePin(irBus, 1, 'vcc') // DIR = A -> B

  for (let bit = 0; bit < 4; bit++) {
    // Low nibble (operand) -> irBus A1..A4 -> Bus 0..3
    tapBus(bit, b.pinTap(irLo, d173[bit]), '#eab308')
    b.wirePins(irLo, q173[bit], irBus, 2 + bit, '#eab308')
    tapBus(bit, b.pinTap(irBus, 18 - bit), '#eab308')
    b.addLed(b.pinTap(irLo, q173[bit]), L3, 52 + (3 - bit) * 2, 'yellow', `led-ir-lo-${bit}`)

    // High nibble (opcode) -> Control EEPROMs
    tapBus(bit + 4, b.pinTap(irHi, d173[bit]), '#38bdf8')
    b.addLed(b.pinTap(irHi, q173[bit]), L3, 44 + (3 - bit) * 2, 'blue', `led-ir-hi-${bit}`)

    // Upper 4 inputs of irBus tied LOW so IO drives 0 on upper bus bits
    b.tiePin(irBus, 6 + bit, 'gnd')
    tapBus(bit + 4, b.pinTap(irBus, 14 - bit), '#eab308')
  }

  // ============================================================================
  // R1: REGISTER A (2× 74LS173 + 74LS245 + 8 Red LEDs)
  // ============================================================================
  const regAHi = b.placeIC(R1, '74LS173', 'SAP1-REG-A-HI', 6)
  const regALo = b.placeIC(R1, '74LS173', 'SAP1-REG-A-LO', 17)
  const regABus = b.placeIC(R1, '74LS245', 'SAP1-REG-A-BUS', 28)
  for (const ic of [regAHi, regALo, regABus]) b.powerIC(ic)
  for (const reg of [regAHi, regALo]) {
    b.tiePin(reg, 1, 'gnd')
    b.tiePin(reg, 2, 'gnd')
    b.tiePin(reg, 15, 'gnd')
  }
  b.tiePin(regABus, 1, 'vcc')

  for (let bit = 0; bit < 4; bit++) {
    tapBus(bit, b.pinTap(regALo, d173[bit]), '#ef4444')
    b.wirePins(regALo, q173[bit], regABus, 2 + bit, '#ef4444')
    tapBus(bit, b.pinTap(regABus, 18 - bit), '#ef4444')
    b.addLed(b.pinTap(regALo, q173[bit]), R1, 50 + (3 - bit) * 2, 'red', `led-a-${bit}`)

    tapBus(bit + 4, b.pinTap(regAHi, d173[bit]), '#ef4444')
    b.wirePins(regAHi, q173[bit], regABus, 6 + bit, '#ef4444')
    tapBus(bit + 4, b.pinTap(regABus, 14 - bit), '#ef4444')
    b.addLed(b.pinTap(regAHi, q173[bit]), R1, 42 + (3 - bit) * 2, 'red', `led-a-${bit + 4}`)
  }

  // ============================================================================
  // R3: REGISTER B (2× 74LS173 + 8 Red LEDs) + FLAGS (2× 74LS02 + 74LS08 + 74LS173 + 2 Green LEDs)
  // ============================================================================
  const regBHi = b.placeIC(R3, '74LS173', 'SAP1-REG-B-HI', 4)
  const regBLo = b.placeIC(R3, '74LS173', 'SAP1-REG-B-LO', 14)
  const zfNorLo = b.placeIC(R3, '74LS02', 'SAP1-ZF-NOR-LO', 25)
  const zfNorHi = b.placeIC(R3, '74LS02', 'SAP1-ZF-NOR-HI', 34)
  const zfAnd = b.placeIC(R3, '74LS08', 'SAP1-ZF-AND', 43)
  const flagsReg = b.placeIC(R3, '74LS173', 'SAP1-FLAGS', 52)
  for (const ic of [regBHi, regBLo, zfNorLo, zfNorHi, zfAnd, flagsReg]) b.powerIC(ic)

  for (const reg of [regBHi, regBLo, flagsReg]) {
    b.tiePin(reg, 1, 'gnd')
    b.tiePin(reg, 2, 'gnd')
    b.tiePin(reg, 15, 'gnd')
  }
  b.tiePin(flagsReg, 12, 'gnd') // Unused 3D
  b.tiePin(flagsReg, 11, 'gnd') // Unused 4D
  for (let bit = 0; bit < 4; bit++) {
    tapBus(bit, b.pinTap(regBLo, d173[bit]), '#ef4444')
    tapBus(bit + 4, b.pinTap(regBHi, d173[bit]), '#ef4444')
  }

  // ============================================================================
  // R2: 8-BIT ALU (2× 74LS86 + 2× 74LS283 + 74LS245 + 8 Red Sum LEDs)
  // ============================================================================
  const xorLo = b.placeIC(R2, '74LS86', 'SAP1-ALU-XOR-LO', 4)
  const xorHi = b.placeIC(R2, '74LS86', 'SAP1-ALU-XOR-HI', 13)
  const addLo = b.placeIC(R2, '74LS283', 'SAP1-ALU-ADD-LO', 22)
  const addHi = b.placeIC(R2, '74LS283', 'SAP1-ALU-ADD-HI', 32)
  const aluBus = b.placeIC(R2, '74LS245', 'SAP1-ALU-BUS', 42)
  for (const ic of [xorLo, xorHi, addLo, addHi, aluBus]) b.powerIC(ic)
  b.tiePin(aluBus, 1, 'vcc')

  // Ripple carry: addLo C4 (pin 9) -> addHi C0 (pin 7); addHi C4 (pin 9) -> flagsReg 1D (pin 14, CF)
  b.wirePins(addLo, 9, addHi, 7, '#f59e0b')
  b.wirePins(addHi, 9, flagsReg, 14, '#22c55e') // CF -> flagsReg 1D (1Q = pin 3)

  const xorA = [1, 4, 9, 12] as const
  const xorB = [2, 5, 10, 13] as const
  const xorY = [3, 6, 8, 11] as const
  const addA = [5, 3, 14, 12] as const // A1..A4
  const addB = [6, 2, 15, 11] as const // B1..B4
  const addS = [4, 1, 13, 10] as const // S1..S4

  for (let bit = 0; bit < 4; bit++) {
    // Low nibble (bits 0..3)
    b.wirePins(regALo, q173[bit], addLo, addA[bit], '#ef4444')
    b.wirePins(regBLo, q173[bit], xorLo, xorA[bit], '#f97316')
    b.wirePins(xorLo, xorY[bit], addLo, addB[bit], '#f97316')
    b.wirePins(addLo, addS[bit], aluBus, 2 + bit, '#ef4444')
    tapBus(bit, b.pinTap(aluBus, 18 - bit), '#ef4444')

    // High nibble (bits 4..7)
    b.wirePins(regAHi, q173[bit], addHi, addA[bit], '#ef4444')
    b.wirePins(regBHi, q173[bit], xorHi, xorA[bit], '#f97316')
    b.wirePins(xorHi, xorY[bit], addHi, addB[bit], '#f97316')
    b.wirePins(addHi, addS[bit], aluBus, 6 + bit, '#ef4444')
    tapBus(bit + 4, b.pinTap(aluBus, 14 - bit), '#ef4444')
  }

  // Zero Flag (ZF): !(S0|S1) & !(S2|S3) & !(S4|S5) & !(S6|S7) -> flagsReg 2D (pin 13, 2Q = pin 4)
  b.wirePins(addLo, addS[0], zfNorLo, 2, '#22c55e')
  b.wirePins(addLo, addS[1], zfNorLo, 3, '#22c55e')
  b.wirePins(addLo, addS[2], zfNorLo, 5, '#22c55e')
  b.wirePins(addLo, addS[3], zfNorLo, 6, '#22c55e')
  b.wirePins(addHi, addS[0], zfNorHi, 2, '#22c55e')
  b.wirePins(addHi, addS[1], zfNorHi, 3, '#22c55e')
  b.wirePins(addHi, addS[2], zfNorHi, 5, '#22c55e')
  b.wirePins(addHi, addS[3], zfNorHi, 6, '#22c55e')
  b.wirePins(zfNorLo, 1, zfAnd, 1, '#22c55e')
  b.wirePins(zfNorLo, 4, zfAnd, 2, '#22c55e')
  b.wirePins(zfNorHi, 1, zfAnd, 4, '#22c55e')
  b.wirePins(zfNorHi, 4, zfAnd, 5, '#22c55e')
  b.wirePins(zfAnd, 3, zfAnd, 9, '#22c55e')
  b.wirePins(zfAnd, 6, zfAnd, 10, '#22c55e')
  b.wirePins(zfAnd, 8, flagsReg, 13, '#22c55e') // ZF -> flagsReg 2D (2Q = pin 4)
  b.addLed(b.pinTap(flagsReg, 3), R3, 60, 'green', 'led-flag-cf')
  b.addLed(b.pinTap(flagsReg, 4), R3, 62, 'green', 'led-flag-zf')

  // ============================================================================
  // R4: OUTPUT REGISTER (2× 74LS173 + 8 Bright Yellow Output LEDs)
  // ============================================================================
  const outHi = b.placeIC(R4, '74LS173', 'SAP1-OUT-HI', 12)
  const outLo = b.placeIC(R4, '74LS173', 'SAP1-OUT-LO', 24)
  for (const reg of [outHi, outLo]) {
    b.powerIC(reg)
    b.tiePin(reg, 1, 'gnd')
    b.tiePin(reg, 2, 'gnd')
    b.tiePin(reg, 15, 'gnd')
  }
  for (let bit = 0; bit < 4; bit++) {
    tapBus(bit, b.pinTap(outLo, d173[bit]), '#eab308')
    b.addLed(b.pinTap(outLo, q173[bit]), R4, 48 + (3 - bit) * 2, 'yellow', `led-out-${bit}`)

    tapBus(bit + 4, b.pinTap(outHi, d173[bit]), '#eab308')
    b.addLed(b.pinTap(outHi, q173[bit]), R4, 40 + (3 - bit) * 2, 'yellow', `led-out-${bit + 4}`)
  }

  // ============================================================================
  // L4: MICROCODE CONTROL UNIT (74LS161 Step Counter + 74LS00 T5 Reset + 2× AT28C16)
  // ============================================================================
  const roms = buildMicrocodeRoms()
  const stepCnt = b.placeIC(L4, '74LS161', 'SAP1-STEP-CNT', 4)
  const stepRst = b.placeIC(L4, '74LS00', 'SAP1-STEP-RST', 14)
  const romHi = b.placeIC(L4, 'AT28C16', 'SAP1-ROM-HI', 25, { memory: roms.hi })
  const romLo = b.placeIC(L4, 'AT28C16', 'SAP1-ROM-LO', 42, { memory: roms.lo })
  for (const ic of [stepCnt, stepRst, romHi, romLo]) b.powerIC(ic)

  // Step counter: ENP=1, ENT=1, LOAD̅=1, CLR̅ = !(QC & QA) so T5 (101) resets immediately to T0 (000)
  b.tiePin(stepCnt, 7, 'vcc')  // ENP
  b.tiePin(stepCnt, 10, 'vcc') // ENT
  b.tiePin(stepCnt, 9, 'vcc')  // LOAD̅
  b.wirePins(stepCnt, 14, stepRst, 1, '#a855f7') // QA -> NAND 1A
  b.wirePins(stepCnt, 12, stepRst, 2, '#a855f7') // QC -> NAND 1B
  // 10k pull-downs on QA/QC so 74LS00 sees 'W0' at t=0 before 74LS161 settles at t=20ns
  b.addResistor(b.pinTap(stepRst, 1), b.railTap(L4, 'bottom', 'gnd', stepRst.pinHole(1).x), 10_000, 'r-step-qa-pd')
  b.addResistor(b.pinTap(stepRst, 2), b.railTap(L4, 'bottom', 'gnd', stepRst.pinHole(2).x), 10_000, 'r-step-qc-pd')
  b.wirePins(stepRst, 3, stepCnt, 1, '#a855f7')  // !(QA & QC) -> CLR̅
  // 10k pull-up on stepCnt CLR̅ so it initializes HIGH ('W1') before 74LS00 settles at t=10ns
  b.addResistor(b.pinTap(stepCnt, 1), b.railTap(L4, 'top', 'vcc', stepCnt.pinHole(1).x), 10_000, 'r-step-clr-pu')

  // Both AT28C16 EEPROMs: Read mode (CE̅=0 pin 18, OE̅=0 pin 20, WE̅=1 pin 21), A7=0 (pin 1), A10=0 (pin 19)
  for (const rom of [romHi, romLo]) {
    b.tiePin(rom, 18, 'gnd') // CE̅
    b.tiePin(rom, 20, 'gnd') // OE̅
    b.tiePin(rom, 21, 'vcc') // WE̅
    b.tiePin(rom, 1, 'gnd')  // A7 = 0
    b.tiePin(rom, 19, 'gnd') // A10 = 0
  }

  // Wire shared EEPROM address lines: A0..A2 = Step QA..QC, A3..A6 = IR_HI 1Q..4Q, A8 = ZF, A9 = CF
  const romAddrT = [8, 7, 6] as const       // A0, A1, A2
  const stepQ = [14, 13, 12] as const       // QA, QB, QC
  for (let i = 0; i < 3; i++) {
    b.wireNet(b.pinTap(stepCnt, stepQ[i]), [b.pinTap(romHi, romAddrT[i]), b.pinTap(romLo, romAddrT[i])], '#a855f7')
  }
  const romAddrOp = [5, 4, 3, 2] as const   // A3, A4, A5, A6
  for (let i = 0; i < 4; i++) {
    b.wireNet(b.pinTap(irHi, q173[i]), [b.pinTap(romHi, romAddrOp[i]), b.pinTap(romLo, romAddrOp[i])], '#38bdf8')
  }
  // A8 (pin 23) = ZF (flagsReg 2Q pin 4), A9 (pin 22) = CF (flagsReg 1Q pin 3)
  b.wireNet(b.pinTap(flagsReg, 4), [b.pinTap(romHi, 23), b.pinTap(romLo, 23)], '#22c55e')
  b.wireNet(b.pinTap(flagsReg, 3), [b.pinTap(romHi, 22), b.pinTap(romLo, 22)], '#22c55e')

  // ============================================================================
  // WIRE ALL 16 MICROCODE CONTROL SIGNALS FROM AT28C16-HI & AT28C16-LO
  // ============================================================================
  // AT28C16 I/O pins: I/O0=9, I/O1=10, I/O2=11, I/O3=13, I/O4=14, I/O5=15, I/O6=16, I/O7=17
  // ROM-HI: 17=HLT, 16=MI̅, 15=RI, 14=RO̅, 13=IO̅, 11=II̅, 10=AI̅, 9=AO̅
  b.wirePins(romHi, 17, clkInv, 1, '#ec4899')                                           // HLT -> clkInv
  // 10k pull-down on HLT so clock starts running ('W0') before AT28C16 settles at t=150ns
  b.addResistor(b.pinTap(clkInv, 1), b.railTap(L0, 'top', 'gnd', clkInv.pinHole(1).x), 10_000, 'r-hlt-pd')
  b.wireNet(b.pinTap(romHi, 16), [b.pinTap(mar, 9), b.pinTap(mar, 10)], '#ec4899')      // MI̅ -> MAR G1̅, G2̅
  b.wirePins(romHi, 15, ramWeGate, 1, '#ec4899')                                        // RI -> RAM WE NAND 1A
  b.wirePins(romHi, 14, ramBus, 19, '#ec4899')                                          // RO̅ -> RAM 245 OE̅
  b.wirePins(romHi, 13, irBus, 19, '#ec4899')                                           // IO̅ -> IR 245 OE̅
  b.wireNet(b.pinTap(romHi, 11), [b.pinTap(irHi, 9), b.pinTap(irHi, 10), b.pinTap(irLo, 9), b.pinTap(irLo, 10)], '#ec4899') // II̅
  b.wireNet(b.pinTap(romHi, 10), [b.pinTap(regAHi, 9), b.pinTap(regAHi, 10), b.pinTap(regALo, 9), b.pinTap(regALo, 10)], '#ec4899') // AI̅
  b.wirePins(romHi, 9, regABus, 19, '#ec4899')                                          // AO̅ -> Reg A 245 OE̅

  // ROM-LO: 17=EO̅, 16=SU, 15=BI̅, 14=OI̅, 13=CE, 11=CO̅, 10=J̅, 9=FI̅
  b.wirePins(romLo, 17, aluBus, 19, '#ec4899')                                          // EO̅ -> ALU 245 OE̅
  b.wireNet(
    b.pinTap(romLo, 16),
    [
      b.pinTap(addLo, 7), // C0
      ...xorB.map((p) => b.pinTap(xorLo, p)),
      ...xorB.map((p) => b.pinTap(xorHi, p)),
    ],
    '#ec4899',
  ) // SU -> ALU XORs + Carry-In
  b.wireNet(b.pinTap(romLo, 15), [b.pinTap(regBHi, 9), b.pinTap(regBHi, 10), b.pinTap(regBLo, 9), b.pinTap(regBLo, 10)], '#ec4899') // BI̅
  b.wireNet(b.pinTap(romLo, 14), [b.pinTap(outHi, 9), b.pinTap(outHi, 10), b.pinTap(outLo, 9), b.pinTap(outLo, 10)], '#ec4899')     // OI̅
  b.wireNet(b.pinTap(romLo, 13), [b.pinTap(pc, 7), b.pinTap(pc, 10)], '#ec4899')        // CE -> PC ENP, ENT
  b.wirePins(romLo, 11, pcBus, 19, '#ec4899')                                           // CO̅ -> PC 245 OE̅
  b.wirePins(romLo, 10, pc, 9, '#ec4899')                                               // J̅ -> PC LOAD̅
  b.wireNet(b.pinTap(romLo, 9), [b.pinTap(flagsReg, 9), b.pinTap(flagsReg, 10)], '#ec4899') // FI̅ -> Flags G1̅, G2̅

  // ============================================================================
  // MASTER CLOCK DISTRIBUTION (CLK -> all registers, PC, RAM WE; CLK̅ -> Step Counter)
  // ============================================================================
  b.wireNet(
    b.pinTap(clkAnd, 3),
    [
      b.pinTap(mar, 7),
      b.pinTap(ramWeGate, 2),
      b.pinTap(irHi, 7),
      b.pinTap(irLo, 7),
      b.pinTap(pc, 2),
      b.pinTap(regAHi, 7),
      b.pinTap(regALo, 7),
      b.pinTap(regBHi, 7),
      b.pinTap(regBLo, 7),
      b.pinTap(flagsReg, 7),
      b.pinTap(outHi, 7),
      b.pinTap(outLo, 7),
    ],
    '#38bdf8',
  )
  // Inverted clock (CLK̅ from clkInv pin 4) clocks Microcode Step Counter on falling CLK edge
  b.wirePins(clkInv, 4, stepCnt, 2, '#6366f1')

  return {
    boards: b.boards,
    wires: b.wires,
    parts: b.parts,
    powerPins: b.powerPins,
    resistors: b.resistors,
    capacitors: b.capacitors,
    pots: b.pots,
    slideSwitches: [],
    leds: b.leds,
  }
}
