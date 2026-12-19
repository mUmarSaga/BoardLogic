import { fromBoolean, toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * SAMPLE IC TEMPLATE — 74LS04 Hex Inverter (6 × NOT gates).
 *
 * How to add a new chip:
 *   1. Copy this file to `src/ics/<CHIP_ID>.ts` (e.g. `src/ics/74LS32.ts`).
 *   2. Fill in `id`, `name`, `category`, `pinsPerSide`, `propagationDelayNs`, and all `pins` (1..2*pinsPerSide).
 *   3. Implement pure `evaluate(inputs, state, ctx)` returning `{ outputs }` (no need to check VCC/GND — the engine does it).
 *      - For stateful/sequential chips (registers, counters, RAM, NE555), also add `createState` and `cloneState`
 *        and return `nextState` (and `nextWakeupNs` for timers).
 *   4. Register your exported `IC_<CHIP_ID>` in `src/ics/index.ts` — it will automatically appear in the UI & simulator.
 *   5. Copy `tests/74LS04.test.ts` to test your chip's truth table with `npm test`.
 *
 * Physical DIP-14 pinout (notch on left, pin 1 bottom-left):
 *        14  13  12  11  10   9   8
 *      [ VCC 6A  6Y  5A  5Y  4A  4Y ]
 *     (                             )
 *      [ 1A  1Y  2A  2Y  3A  3Y  GND]
 *         1   2   3   4   5   6   7
 */
const GATES: readonly (readonly [input: number, output: number])[] = [
  [1, 2],
  [3, 4],
  [5, 6],
  [9, 8],
  [11, 10],
  [13, 12],
]

export const IC_74LS04: ICDef = {
  id: '74LS04',
  name: 'Hex Inverter (6× NOT)',
  category: 'gate',
  pinsPerSide: 7, // DIP-14 (7 pins per side)
  propagationDelayNs: 10, // Typical 74LS04 propagation delay (~10 ns)
  pins: [
    { pin: 1, label: '1A', role: 'INPUT' },
    { pin: 2, label: '1Y', role: 'OUTPUT' },
    { pin: 3, label: '2A', role: 'INPUT' },
    { pin: 4, label: '2Y', role: 'OUTPUT' },
    { pin: 5, label: '3A', role: 'INPUT' },
    { pin: 6, label: '3Y', role: 'OUTPUT' },
    { pin: 7, label: 'GND', role: 'GND' },
    { pin: 8, label: '4Y', role: 'OUTPUT' },
    { pin: 9, label: '4A', role: 'INPUT' },
    { pin: 10, label: '5Y', role: 'OUTPUT' },
    { pin: 11, label: '5A', role: 'INPUT' },
    { pin: 12, label: '6Y', role: 'OUTPUT' },
    { pin: 13, label: '6A', role: 'INPUT' },
    { pin: 14, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const outputs: Record<number, LogicLevel> = {}
    for (const [aPin, yPin] of GATES) {
      const a = toBoolean(inputs[aPin])
      // Floating ('Z') or contended ('X') input produces unknown ('X'); otherwise invert.
      outputs[yPin] = a === null ? 'X' : fromBoolean(!a)
    }
    return { outputs }
  },
}
