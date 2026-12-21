import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * CY7C199 — 32K × 8 (256K-Bit) High-Speed CMOS Static RAM (15 ns).
 * Cypress CY7C199 28-pin 300-mil narrow DIP (rowSpan: 3) pinout: pin 14 = GND, pin 28 = VCC.
 *
 * Operating modes (CE̅ = pin 20, OE̅ = pin 22, WE̅ = pin 27):
 * - Standby:        CE̅=1              -> outputs 'Z'.
 * - Write:          CE̅=0, WE̅=0        -> stores I/O7..I/O0 at A14..A0 (outputs 'Z', OE̅ don't care).
 * - Read:           CE̅=0, WE̅=1, OE̅=0  -> drives byte at A14..A0 onto I/O7..I/O0.
 * - Output Disable: CE̅=0, WE̅=1, OE̅=1  -> outputs 'Z'.
 *
 * SRAM initializes to 0x00.
 */
const ADDR_PINS: readonly number[] = [21, 23, 24, 25, 26, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] // A0..A14
const IO_PINS: readonly number[] = [11, 12, 13, 15, 16, 17, 18, 19] // I/O0..I/O7
const MEMORY_SIZE = 32768

export interface StateCY7C199 {
  readonly memory: Uint8Array
}

function readAddress(inputs: Readonly<Record<number, LogicLevel>>): number | null {
  let addr = 0
  for (let i = 0; i < ADDR_PINS.length; i++) {
    const bit = toBoolean(inputs[ADDR_PINS[i]])
    if (bit === null) return null
    if (bit) addr |= 1 << i
  }
  return addr
}

function fillIO(level: LogicLevel): Record<number, LogicLevel> {
  const outputs: Record<number, LogicLevel> = {}
  for (const pin of IO_PINS) outputs[pin] = level
  return outputs
}

export const IC_CY7C199: ICDef<StateCY7C199> = {
  id: 'CY7C199',
  name: '32K×8 High-Speed Static RAM (15ns)',
  category: 'memory',
  pinsPerSide: 14,
  rowSpan: 3, // Narrow 300-mil skinny DIP-28 package per Cypress datasheet
  propagationDelayNs: 15,
  pins: [
    { pin: 1, label: 'A5', role: 'INPUT' },
    { pin: 2, label: 'A6', role: 'INPUT' },
    { pin: 3, label: 'A7', role: 'INPUT' },
    { pin: 4, label: 'A8', role: 'INPUT' },
    { pin: 5, label: 'A9', role: 'INPUT' },
    { pin: 6, label: 'A10', role: 'INPUT' },
    { pin: 7, label: 'A11', role: 'INPUT' },
    { pin: 8, label: 'A12', role: 'INPUT' },
    { pin: 9, label: 'A13', role: 'INPUT' },
    { pin: 10, label: 'A14', role: 'INPUT' },
    { pin: 11, label: 'I/O0', role: 'BIDIRECTIONAL' },
    { pin: 12, label: 'I/O1', role: 'BIDIRECTIONAL' },
    { pin: 13, label: 'I/O2', role: 'BIDIRECTIONAL' },
    { pin: 14, label: 'GND', role: 'GND' },
    { pin: 15, label: 'I/O3', role: 'BIDIRECTIONAL' },
    { pin: 16, label: 'I/O4', role: 'BIDIRECTIONAL' },
    { pin: 17, label: 'I/O5', role: 'BIDIRECTIONAL' },
    { pin: 18, label: 'I/O6', role: 'BIDIRECTIONAL' },
    { pin: 19, label: 'I/O7', role: 'BIDIRECTIONAL' },
    { pin: 20, label: 'CE̅', role: 'INPUT' },
    { pin: 21, label: 'A0', role: 'INPUT' },
    { pin: 22, label: 'OE̅', role: 'INPUT' },
    { pin: 23, label: 'A1', role: 'INPUT' },
    { pin: 24, label: 'A2', role: 'INPUT' },
    { pin: 25, label: 'A3', role: 'INPUT' },
    { pin: 26, label: 'A4', role: 'INPUT' },
    { pin: 27, label: 'WE̅', role: 'INPUT' },
    { pin: 28, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return { memory: new Uint8Array(MEMORY_SIZE) }
  },
  cloneState(state) {
    return { memory: new Uint8Array(state.memory) }
  },
  evaluate(inputs, state) {
    const ceBar = toBoolean(inputs[20])
    const oeBar = toBoolean(inputs[22])
    const weBar = toBoolean(inputs[27])

    if (ceBar === true) {
      return { outputs: fillIO('Z'), nextState: state }
    }
    if (ceBar === null || weBar === null) {
      return { outputs: fillIO('X'), nextState: state }
    }

    const addr = readAddress(inputs)

    // Write mode: CE̅=0, WE̅=0 (OE̅ don't care).
    if (!weBar) {
      if (addr === null) return { outputs: fillIO('Z'), nextState: state }
      let value = 0
      for (let i = 0; i < 8; i++) {
        const bit = toBoolean(inputs[IO_PINS[i]])
        if (bit === null) return { outputs: fillIO('Z'), nextState: state }
        if (bit) value |= 1 << i
      }
      if (state.memory[addr] === value) {
        return { outputs: fillIO('Z'), nextState: state }
      }
      const nextMemory = new Uint8Array(state.memory)
      nextMemory[addr] = value
      return { outputs: fillIO('Z'), nextState: { memory: nextMemory } }
    }

    // Read mode: CE̅=0, WE̅=1, OE̅=0.
    if (oeBar === true) return { outputs: fillIO('Z'), nextState: state }
    if (oeBar === null || addr === null) return { outputs: fillIO('X'), nextState: state }

    const byte = state.memory[addr]
    const outputs: Record<number, LogicLevel> = {}
    for (let i = 0; i < 8; i++) {
      outputs[IO_PINS[i]] = fromBoolean((byte & (1 << i)) !== 0)
    }
    return { outputs, nextState: state }
  },
}
