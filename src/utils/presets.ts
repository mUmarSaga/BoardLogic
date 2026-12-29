import type { Board } from '../ui/Breadboard'
import type { CircuitState, WireData } from './circuitIO'
import { DipIC } from '../parts/DipIC'
import { DipSwitch } from '../parts/DipSwitch'
import { getICDef } from '../ics'
import { buildSap1Preset } from './sap1Preset'
import type {
  CapacitorItem,
  LedItem,
  PotentiometerItem,
  PowerPinItem,
  ResistorItem,
} from '../parts/BoardComponents'

export interface CircuitPreset {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly build: () => CircuitState
}

function makePowerRails(): { powerPins: PowerPinItem[]; railWires: WireData[] } {
  return {
    powerPins: [
      { id: 'pwr-vcc', pos: { x: 4, y: 2.5 }, level: '1' },
      { id: 'pwr-gnd', pos: { x: 4, y: 1.5 }, level: '0' },
    ],
    railWires: [
      { color: '#ef4444', pts: [{ x: 5, y: 2.5 }, { x: 5, y: 20.5 }] },
      { color: '#3b82f6', pts: [{ x: 6, y: 1.5 }, { x: 6, y: 19.5 }] },
    ],
  }
}

function makeIC(defId: string, instanceId: string, x: number, y = 12): DipIC {
  const def = getICDef(defId)
  if (!def) throw new Error(`Preset references unknown IC: ${defId}`)
  const ic = new DipIC(def, instanceId)
  ic.x = x
  ic.y = y
  return ic
}

function build555ClockPreset(): CircuitState {
  const board: Board = { id: 'b1', x: 0, y: 0, topRail: true, bottomRail: true }
  const { powerPins, railWires } = makePowerRails()

  // NE555 at x=16..19, y=12 (bottom pins 1..4) / y=9 (top pins 8..5)
  const timer = makeIC('NE555', 'NE555-clock', 16, 12)

  const wires: WireData[] = [
    ...railWires,
    // Pin 1 (GND) -> bottom GND rail
    { color: '#3b82f6', pts: [{ x: 16, y: 16 }, { x: 16, y: 19.5 }] },
    // Pin 8 (VCC) -> top +5V rail
    { color: '#ef4444', pts: [{ x: 16, y: 5 }, { x: 16, y: 2.5 }] },
    // Pin 4 (RESET) -> bottom +5V rail
    { color: '#ef4444', pts: [{ x: 19, y: 16 }, { x: 19, y: 20.5 }] },
    // Pin 2 (TRIG, col 17 bot) <-> Pin 6 (THRES, col 18 top)
    { color: '#f59e0b', pts: [{ x: 17, y: 14 }, { x: 18, y: 14 }, { x: 18, y: 7 }] },
    // Pin 7 (DISCH, col 17 top) -> Pot A (col 23 top)
    { color: '#22c55e', pts: [{ x: 17, y: 6 }, { x: 23, y: 6 }] },
    // Pot Wiper (col 24 top) -> Pin 6 (THRES, col 18 top)
    { color: '#eab308', pts: [{ x: 24, y: 6 }, { x: 18, y: 6 }] },
  ]

  const resistors: ResistorItem[] = [
    // R1 = 1kΩ between VCC (+5V) and Pin 7 (DISCH)
    { id: 'r1-555', a: { x: 17, y: 5 }, b: { x: 17, y: 2.5 }, ohms: 1000 },
    // 470Ω LED current-limiting resistor from Pin 3 (OUT) to col 24 bot
    { id: 'r-led', a: { x: 18, y: 15 }, b: { x: 24, y: 15 }, ohms: 470 },
  ]

  const pots: PotentiometerItem[] = [
    // R2 = 100kΩ adjustable potentiometer (pins at x=23, 24, 25, y=7)
    { id: 'pot-555', pos: { x: 24, y: 7 }, maxOhms: 100_000, wiper: 0.5 },
  ]

  const capacitors: CapacitorItem[] = [
    // Timing capacitor C = 10uF between Pin 2/6 and bottom GND rail
    { id: 'c-timing', a: { x: 17, y: 15 }, b: { x: 17, y: 19.5 }, value: '10uF' },
    // Bypass capacitor 0.01uF on Pin 5 (CTRL) to top GND rail
    { id: 'c-ctrl', a: { x: 19, y: 6 }, b: { x: 19, y: 1.5 }, value: '0.01uF' },
  ]

  const leds: LedItem[] = [
    { id: 'led-clk', anode: { x: 24, y: 14 }, cathode: { x: 24, y: 19.5 }, color: 'red' },
  ]

  return {
    boards: [board],
    wires,
    parts: [timer],
    powerPins,
    resistors,
    capacitors,
    pots,
    slideSwitches: [],
    leds,
  }
}

function buildLogicGatesPreset(): CircuitState {
  const board: Board = { id: 'b1', x: 0, y: 0, topRail: true, bottomRail: true }
  const { powerPins, railWires } = makePowerRails()

  // 4-bit DIP Switch at x=10..13, y=12 (Switch 1 = A, Switch 2 = B)
  const sw = new DipSwitch(4)
  sw.x = 10
  sw.y = 12
  sw.on[0] = true
  sw.on[1] = true

  const icAnd = makeIC('74LS08', '74LS08-1', 22, 12)
  const icXor = makeIC('74LS86', '74LS86-1', 34, 12)
  const icNot = makeIC('74LS04', '74LS04-1', 46, 12)

  const wires: WireData[] = [
    ...railWires,
    // Switch A & B top pins -> +5V rail
    { color: '#ef4444', pts: [{ x: 10, y: 5 }, { x: 10, y: 2.5 }] },
    { color: '#ef4444', pts: [{ x: 11, y: 5 }, { x: 11, y: 2.5 }] },

    // IC VCC & GND
    { color: '#ef4444', pts: [{ x: 22, y: 5 }, { x: 22, y: 2.5 }] },
    { color: '#3b82f6', pts: [{ x: 28, y: 16 }, { x: 28, y: 19.5 }] },
    { color: '#ef4444', pts: [{ x: 34, y: 5 }, { x: 34, y: 2.5 }] },
    { color: '#3b82f6', pts: [{ x: 40, y: 16 }, { x: 40, y: 19.5 }] },
    { color: '#ef4444', pts: [{ x: 46, y: 5 }, { x: 46, y: 2.5 }] },
    { color: '#3b82f6', pts: [{ x: 52, y: 16 }, { x: 52, y: 19.5 }] },

    // Switch A (col 10) -> 74LS08 1A (col 22) -> 74LS86 1A (col 34)
    { color: '#22c55e', pts: [{ x: 10, y: 14 }, { x: 22, y: 14 }] },
    { color: '#22c55e', pts: [{ x: 22, y: 15 }, { x: 34, y: 15 }] },

    // Switch B (col 11) -> 74LS08 1B (col 23) -> 74LS86 1B (col 35)
    { color: '#f59e0b', pts: [{ x: 11, y: 13 }, { x: 23, y: 13 }] },
    { color: '#f59e0b', pts: [{ x: 23, y: 14 }, { x: 35, y: 14 }] },

    // Cascade: 74LS08 1Y (col 24) -> 74LS04 1A (col 46) to form NAND = !(A & B)
    { color: '#a855f7', pts: [{ x: 24, y: 13 }, { x: 46, y: 13 }] },
  ]

  const resistors: ResistorItem[] = [
    // Pull-down 10kΩ on Switch A & B
    { id: 'r-pd-a', a: { x: 10, y: 16 }, b: { x: 10, y: 19.5 }, ohms: 10_000 },
    { id: 'r-pd-b', a: { x: 11, y: 16 }, b: { x: 11, y: 19.5 }, ohms: 10_000 },
    // 470Ω LED resistors on AND (col 24->26), XOR (col 36->38), NAND (col 47->49)
    { id: 'r-and', a: { x: 24, y: 15 }, b: { x: 26, y: 15 }, ohms: 470 },
    { id: 'r-xor', a: { x: 36, y: 15 }, b: { x: 38, y: 15 }, ohms: 470 },
    { id: 'r-nand', a: { x: 47, y: 15 }, b: { x: 49, y: 15 }, ohms: 470 },
  ]

  const leds: LedItem[] = [
    { id: 'led-and', anode: { x: 26, y: 14 }, cathode: { x: 26, y: 19.5 }, color: 'green' },
    { id: 'led-xor', anode: { x: 38, y: 14 }, cathode: { x: 38, y: 19.5 }, color: 'yellow' },
    { id: 'led-nand', anode: { x: 49, y: 14 }, cathode: { x: 49, y: 19.5 }, color: 'red' },
  ]

  return {
    boards: [board],
    wires,
    parts: [sw, icAnd, icXor, icNot],
    powerPins,
    resistors,
    capacitors: [],
    pots: [],
    slideSwitches: [],
    leds,
  }
}

function build4BitCounterPreset(): CircuitState {
  const base = build555ClockPreset()
  const counter = makeIC('74LS161', '74LS161-1', 34, 12)

  // 74LS161 at x=34..41, y=12 (bottom pins 1..8) / y=9 (top pins 16..9)
  // Note: col 39..41 -> 40, 41 are in RAIL_X (40..44), 34..38 are in RAIL_X (34..38)
  const extraWires: WireData[] = [
    // Pin 16 (VCC, col 34 top) -> top +5V
    { color: '#ef4444', pts: [{ x: 34, y: 5 }, { x: 34, y: 2.5 }] },
    // Pin 8 (GND, col 41 bot) -> bottom GND
    { color: '#3b82f6', pts: [{ x: 41, y: 16 }, { x: 41, y: 19.5 }] },
    // Pin 1 (CLR̅, col 34 bot) -> bottom +5V
    { color: '#ef4444', pts: [{ x: 34, y: 16 }, { x: 34, y: 20.5 }] },
    // Pin 7 (ENP, col 40 bot) -> bottom +5V
    { color: '#ef4444', pts: [{ x: 40, y: 16 }, { x: 40, y: 20.5 }] },
    // Pin 9 (LOAD̅, col 41 top) -> top +5V
    { color: '#ef4444', pts: [{ x: 41, y: 5 }, { x: 41, y: 2.5 }] },
    // Pin 10 (ENT, col 40 top) -> top +5V
    { color: '#ef4444', pts: [{ x: 40, y: 5 }, { x: 40, y: 2.5 }] },

    // NE555 OUT (pin 3, col 18 bot) -> 74LS161 CLK (pin 2, col 35 bot)
    { color: '#38bdf8', pts: [{ x: 18, y: 13 }, { x: 35, y: 13 }] },

    // QA..QD (pins 14, 13, 12, 11 -> cols 36, 37, 38, 39 top) -> LED columns 46, 48, 50, 52
    { color: '#22c55e', pts: [{ x: 36, y: 6 }, { x: 46, y: 6 }] },
    { color: '#22c55e', pts: [{ x: 37, y: 5 }, { x: 48, y: 5 }] },
    { color: '#22c55e', pts: [{ x: 38, y: 7 }, { x: 50, y: 7 }] },
    { color: '#22c55e', pts: [{ x: 39, y: 8 }, { x: 52, y: 8 }] },
  ]

  const extraResistors: ResistorItem[] = [
    { id: 'r-qa', a: { x: 46, y: 8 }, b: { x: 46, y: 13 }, ohms: 470 },
    { id: 'r-qb', a: { x: 48, y: 8 }, b: { x: 48, y: 13 }, ohms: 470 },
    { id: 'r-qc', a: { x: 50, y: 8 }, b: { x: 50, y: 13 }, ohms: 470 },
    { id: 'r-qd', a: { x: 52, y: 8 }, b: { x: 52, y: 13 }, ohms: 470 },
  ]

  const extraLeds: LedItem[] = [
    { id: 'led-qa', anode: { x: 46, y: 15 }, cathode: { x: 46, y: 19.5 }, color: 'green' },
    { id: 'led-qb', anode: { x: 48, y: 15 }, cathode: { x: 48, y: 19.5 }, color: 'green' },
    { id: 'led-qc', anode: { x: 50, y: 15 }, cathode: { x: 50, y: 19.5 }, color: 'green' },
    { id: 'led-qd', anode: { x: 52, y: 15 }, cathode: { x: 52, y: 19.5 }, color: 'green' },
  ]

  return {
    ...base,
    parts: [...base.parts, counter],
    wires: [...base.wires, ...extraWires],
    resistors: [...base.resistors, ...extraResistors],
    leds: [...base.leds.map((l) => ({ ...l, color: 'blue' as const })), ...extraLeds],
  }
}

export const CIRCUIT_PRESETS: readonly CircuitPreset[] = [
  {
    id: '555-clock',
    name: '555 Astable Clock',
    description: 'Ben Eater NE555 clock with 1kΩ + 100kΩ pot + 10µF RC timing & blinking LED',
    build: build555ClockPreset,
  },
  {
    id: 'logic-gates',
    name: '74LS Logic Gates (AND/XOR/NAND)',
    description: 'DIP switch inputs driving 74LS08, 74LS86, and 74LS04 — great for Schematic & Probe demo',
    build: buildLogicGatesPreset,
  },
  {
    id: '4bit-counter',
    name: '4-Bit Binary Counter (555 + 74LS161)',
    description: 'NE555 clock driving a 74LS161 4-bit counter with 4 output LEDs & live waveforms',
    build: build4BitCounterPreset,
  },
  {
    id: 'ben-eater-sap1',
    name: 'Ben Eater SAP-1 (Full 8-Bit CPU)',
    description: '10-board 35-IC 8-bit breadboard computer with W-Bus, Flags (CF/ZF), & 2x AT28C16 microcode running 14 + 28 = 42',
    build: () => buildSap1Preset(),
  },
]
