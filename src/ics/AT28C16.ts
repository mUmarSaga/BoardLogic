import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * AT28C16 — 2K × 8 (16K-Bit) Parallel EEPROM.
 * Atmel AT28C16 DIP-24 pinout: pin 12 = GND, pin 24 = VCC.
 *
 * Operating modes (CE̅ = pin 18, OE̅ = pin 20, WE̅ = pin 21):
 * - Read:          CE̅=0, OE̅=0, WE̅=1 -> drives byte at A10..A0 onto I/O7..I/O0.
 * - Write:         CE̅=0, OE̅=1, WE̅=0 -> stores I/O7..I/O0 at A10..A0 (outputs 'Z').
 * - Standby:       CE̅=1              -> outputs 'Z'.
 * - Output/Write Inhibit: CE̅=0 with OE̅=WE̅ -> outputs 'Z', no write.
 *
 * Erased cells initialize to 0xFF (standard EEPROM blank state).
 */
const ADDR_PINS: readonly number[] = [8, 7, 6, 5, 4, 3, 2, 1, 23, 22, 19] // A0..A10
const IO_PINS: readonly number[] = [9, 10, 11, 13, 14, 15, 16, 17] // I/O0..I/O7
const MEMORY_SIZE = 2048

export interface StateAT28C16 {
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

export const IC_AT28C16: ICDef<StateAT28C16> = {
  id: 'AT28C16',
  name: '2K×8 Programmable EEPROM',
  category: 'memory',
  pinsPerSide: 12,
  rowSpan: 6, // Wide 0.600" (600-mil) DIP-24 package (24P6) per Atmel AT28C16 datasheet
  propagationDelayNs: 150,
  pins: [
    { pin: 1, label: 'A7', role: 'INPUT' },
    { pin: 2, label: 'A6', role: 'INPUT' },
    { pin: 3, label: 'A5', role: 'INPUT' },
    { pin: 4, label: 'A4', role: 'INPUT' },
    { pin: 5, label: 'A3', role: 'INPUT' },
    { pin: 6, label: 'A2', role: 'INPUT' },
    { pin: 7, label: 'A1', role: 'INPUT' },
    { pin: 8, label: 'A0', role: 'INPUT' },
    { pin: 9, label: 'I/O0', role: 'BIDIRECTIONAL' },
    { pin: 10, label: 'I/O1', role: 'BIDIRECTIONAL' },
    { pin: 11, label: 'I/O2', role: 'BIDIRECTIONAL' },
    { pin: 12, label: 'GND', role: 'GND' },
    { pin: 13, label: 'I/O3', role: 'BIDIRECTIONAL' },
    { pin: 14, label: 'I/O4', role: 'BIDIRECTIONAL' },
    { pin: 15, label: 'I/O5', role: 'BIDIRECTIONAL' },
    { pin: 16, label: 'I/O6', role: 'BIDIRECTIONAL' },
    { pin: 17, label: 'I/O7', role: 'BIDIRECTIONAL' },
    { pin: 18, label: 'CE̅', role: 'INPUT' },
    { pin: 19, label: 'A10', role: 'INPUT' },
    { pin: 20, label: 'OE̅', role: 'INPUT' },
    { pin: 21, label: 'WE̅', role: 'INPUT' },
    { pin: 22, label: 'A9', role: 'INPUT' },
    { pin: 23, label: 'A8', role: 'INPUT' },
    { pin: 24, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return { memory: new Uint8Array(MEMORY_SIZE).fill(0xff) }
  },
  cloneState(state) {
    return { memory: new Uint8Array(state.memory) }
  },
  evaluate(inputs, state) {
    const ceBar = toBoolean(inputs[18])
    const oeBar = toBoolean(inputs[20])
    const weBar = toBoolean(inputs[21])

    if (ceBar === true) {
      return { outputs: fillIO('Z'), nextState: state }
    }
    if (ceBar === null || oeBar === null || weBar === null) {
      return { outputs: fillIO('X'), nextState: state }
    }

    // Both HIGH (Output Disable) or both LOW (Write Inhibit) -> High-Z, no write.
    if (oeBar === weBar) {
      return { outputs: fillIO('Z'), nextState: state }
    }

    const addr = readAddress(inputs)

    // Write mode: CE̅=0, OE̅=1, WE̅=0
    if (oeBar && !weBar) {
      if (addr === null) {
        return { outputs: fillIO('Z'), nextState: state }
      }
      let value = 0
      for (let i = 0; i < 8; i++) {
        const bit = toBoolean(inputs[IO_PINS[i]])
        if (bit === null) {
          // Ignore corrupted/floating write data to keep byte array valid.
          return { outputs: fillIO('Z'), nextState: state }
        }
        if (bit) value |= 1 << i
      }
      if (state.memory[addr] === value) {
        return { outputs: fillIO('Z'), nextState: state }
      }
      const nextMemory = new Uint8Array(state.memory)
      nextMemory[addr] = value
      return { outputs: fillIO('Z'), nextState: { memory: nextMemory } }
    }

    // Read mode: CE̅=0, OE̅=0, WE̅=1
    if (addr === null) {
      return { outputs: fillIO('X'), nextState: state }
    }
    const byte = state.memory[addr]
    const outputs: Record<number, LogicLevel> = {}
    for (let i = 0; i < 8; i++) {
      outputs[IO_PINS[i]] = fromBoolean((byte & (1 << i)) !== 0)
    }
    return { outputs, nextState: state }
  },
}
