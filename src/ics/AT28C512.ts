import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * AT28C512 — 64K × 8 (512K-Bit) Parallel EEPROM.
 * Configured as wide DIP-28 (600-mil, rowSpan: 6) per BoardLogic Phase 2 spec:
 * pin 14 = GND, pin 28 = VCC, backing store = Uint8Array(65536).
 *
 * Note: A DIP-28 package has 15 address pins (A0..A14) alongside 8 I/O, 3 control,
 * and 2 power pins (real Atmel AT28C512 adds A15 in DIP-32). This model exposes
 * the JEDEC DIP-28 A0..A14 pinout directly against the 64 KiB backing array.
 *
 * Operating modes (CE̅ = pin 20, OE̅ = pin 22, WE̅ = pin 27):
 * - Read:                 CE̅=0, OE̅=0, WE̅=1 -> drives byte at A14..A0 onto I/O7..I/O0.
 * - Write:                CE̅=0, OE̅=1, WE̅=0 -> stores I/O7..I/O0 at A14..A0 (outputs 'Z').
 * - Standby:              CE̅=1              -> outputs 'Z'.
 * - Output/Write Inhibit: CE̅=0 with OE̅=WE̅  -> outputs 'Z', no write.
 *
 * Erased cells initialize to 0xFF (standard EEPROM blank state).
 */
const ADDR_PINS: readonly number[] = [10, 9, 8, 7, 6, 5, 4, 3, 25, 24, 21, 23, 2, 26, 1] // A0..A14
const IO_PINS: readonly number[] = [11, 12, 13, 15, 16, 17, 18, 19] // I/O0..I/O7
const MEMORY_SIZE = 65536

export interface StateAT28C512 {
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

export const IC_AT28C512: ICDef<StateAT28C512> = {
  id: 'AT28C512',
  name: '64K×8 Parallel EEPROM',
  category: 'memory',
  pinsPerSide: 14,
  rowSpan: 6,
  propagationDelayNs: 150,
  pins: [
    { pin: 1, label: 'A14', role: 'INPUT' },
    { pin: 2, label: 'A12', role: 'INPUT' },
    { pin: 3, label: 'A7', role: 'INPUT' },
    { pin: 4, label: 'A6', role: 'INPUT' },
    { pin: 5, label: 'A5', role: 'INPUT' },
    { pin: 6, label: 'A4', role: 'INPUT' },
    { pin: 7, label: 'A3', role: 'INPUT' },
    { pin: 8, label: 'A2', role: 'INPUT' },
    { pin: 9, label: 'A1', role: 'INPUT' },
    { pin: 10, label: 'A0', role: 'INPUT' },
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
    { pin: 21, label: 'A10', role: 'INPUT' },
    { pin: 22, label: 'OE̅', role: 'INPUT' },
    { pin: 23, label: 'A11', role: 'INPUT' },
    { pin: 24, label: 'A9', role: 'INPUT' },
    { pin: 25, label: 'A8', role: 'INPUT' },
    { pin: 26, label: 'A13', role: 'INPUT' },
    { pin: 27, label: 'WE̅', role: 'INPUT' },
    { pin: 28, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return { memory: new Uint8Array(MEMORY_SIZE).fill(0xff) }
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
    if (ceBar === null || oeBar === null || weBar === null) {
      return { outputs: fillIO('X'), nextState: state }
    }

    if (oeBar === weBar) {
      return { outputs: fillIO('Z'), nextState: state }
    }

    const addr = readAddress(inputs)

    if (oeBar && !weBar) {
      if (addr === null) {
        return { outputs: fillIO('Z'), nextState: state }
      }
      let value = 0
      for (let i = 0; i < 8; i++) {
        const bit = toBoolean(inputs[IO_PINS[i]])
        if (bit === null) {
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
