import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74189 — 64-Bit (16 × 4) Random Access Memory with Tri-State Inverted Outputs.
 * TI SN74LS189 DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 *
 * - CS̅ (pin 2): active-LOW chip select; HIGH forces outputs to 'Z'.
 * - WE̅ (pin 3): active-LOW write enable; LOW writes D1..D4 and forces outputs to 'Z'.
 * - Read (CS̅=0, WE̅=1): outputs the bitwise INVERTED 4-bit word on O1̅..O4̅.
 */
const ADDR_PINS: readonly [number, number, number, number] = [1, 15, 14, 13] // A0..A3
const D_PINS: readonly [number, number, number, number] = [4, 6, 10, 12] // D1..D4
const O_PINS: readonly [number, number, number, number] = [5, 7, 9, 11] // O1̅..O4̅

export interface State74189 {
  readonly data: Uint8Array
  readonly xMask: Uint8Array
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

function fillOutputs(level: LogicLevel): Record<number, LogicLevel> {
  const outputs: Record<number, LogicLevel> = {}
  for (const pin of O_PINS) outputs[pin] = level
  return outputs
}

export const IC_74189: ICDef<State74189> = {
  id: '74189',
  name: '64-Bit (16×4) RAM (Inverted Outputs)',
  category: 'memory',
  pinsPerSide: 8,
  propagationDelayNs: 35,
  pins: [
    { pin: 1, label: 'A0', role: 'INPUT' },
    { pin: 2, label: 'CS̅', role: 'INPUT' },
    { pin: 3, label: 'WE̅', role: 'INPUT' },
    { pin: 4, label: 'D1', role: 'INPUT' },
    { pin: 5, label: 'O1̅', role: 'OUTPUT' },
    { pin: 6, label: 'D2', role: 'INPUT' },
    { pin: 7, label: 'O2̅', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: 'O3̅', role: 'OUTPUT' },
    { pin: 10, label: 'D3', role: 'INPUT' },
    { pin: 11, label: 'O4̅', role: 'OUTPUT' },
    { pin: 12, label: 'D4', role: 'INPUT' },
    { pin: 13, label: 'A3', role: 'INPUT' },
    { pin: 14, label: 'A2', role: 'INPUT' },
    { pin: 15, label: 'A1', role: 'INPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  createState() {
    return {
      data: new Uint8Array(16),
      xMask: new Uint8Array(16),
    }
  },
  cloneState(state) {
    return {
      data: new Uint8Array(state.data),
      xMask: new Uint8Array(state.xMask),
    }
  },
  evaluate(inputs, state) {
    const csBar = toBoolean(inputs[2])
    const weBar = toBoolean(inputs[3])

    if (csBar === true) {
      return { outputs: fillOutputs('Z'), nextState: state }
    }
    if (csBar === null) {
      return { outputs: fillOutputs('X'), nextState: state }
    }

    const addr = readAddress(inputs)

    if (weBar === false) {
      if (addr === null) {
        return { outputs: fillOutputs('Z'), nextState: state }
      }
      let word = 0
      let mask = 0
      for (let i = 0; i < 4; i++) {
        const bit = toBoolean(inputs[D_PINS[i]])
        if (bit === null) mask |= 1 << i
        else if (bit) word |= 1 << i
      }
      if (state.data[addr] === word && state.xMask[addr] === mask) {
        return { outputs: fillOutputs('Z'), nextState: state }
      }
      const nextData = new Uint8Array(state.data)
      const nextXMask = new Uint8Array(state.xMask)
      nextData[addr] = word
      nextXMask[addr] = mask
      return { outputs: fillOutputs('Z'), nextState: { data: nextData, xMask: nextXMask } }
    }

    if (weBar === null || addr === null) {
      return { outputs: fillOutputs('X'), nextState: state }
    }

    // Read mode (CS̅=0, WE̅=1): inverted stored data.
    const outputs: Record<number, LogicLevel> = {}
    const word = state.data[addr]
    const mask = state.xMask[addr]
    for (let i = 0; i < 4; i++) {
      if ((mask & (1 << i)) !== 0) {
        outputs[O_PINS[i]] = 'X'
      } else {
        outputs[O_PINS[i]] = fromBoolean((word & (1 << i)) === 0)
      }
    }
    return { outputs, nextState: state }
  },
}
