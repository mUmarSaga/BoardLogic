import { toBoolean } from '../engine/logic'
import type { ICDef, LogicLevel } from './types'

/**
 * 74LS139 — Dual 2-to-4 Line Decoder / Demultiplexer (Active-LOW outputs).
 * TI SN74LS139A DIP-16 pinout: pin 8 = GND, pin 16 = VCC.
 * Each half has an independent active-LOW enable (1G̅ / 2G̅).
 */
interface DecoderHalf {
  readonly gPin: number
  readonly aPin: number
  readonly bPin: number
  readonly yPins: readonly [number, number, number, number] // Y0̅..Y3̅
}

const DECODERS: readonly DecoderHalf[] = [
  { gPin: 1, aPin: 2, bPin: 3, yPins: [4, 5, 6, 7] },
  { gPin: 15, aPin: 14, bPin: 13, yPins: [12, 11, 10, 9] },
]

export const IC_74LS139: ICDef = {
  id: '74LS139',
  name: 'Dual 2-to-4 Line Decoder',
  category: 'mux',
  pinsPerSide: 8,
  propagationDelayNs: 20,
  pins: [
    { pin: 1, label: '1G̅', role: 'INPUT' },
    { pin: 2, label: '1A', role: 'INPUT' },
    { pin: 3, label: '1B', role: 'INPUT' },
    { pin: 4, label: '1Y0̅', role: 'OUTPUT' },
    { pin: 5, label: '1Y1̅', role: 'OUTPUT' },
    { pin: 6, label: '1Y2̅', role: 'OUTPUT' },
    { pin: 7, label: '1Y3̅', role: 'OUTPUT' },
    { pin: 8, label: 'GND', role: 'GND' },
    { pin: 9, label: '2Y3̅', role: 'OUTPUT' },
    { pin: 10, label: '2Y2̅', role: 'OUTPUT' },
    { pin: 11, label: '2Y1̅', role: 'OUTPUT' },
    { pin: 12, label: '2Y0̅', role: 'OUTPUT' },
    { pin: 13, label: '2B', role: 'INPUT' },
    { pin: 14, label: '2A', role: 'INPUT' },
    { pin: 15, label: '2G̅', role: 'INPUT' },
    { pin: 16, label: 'VCC', role: 'VCC' },
  ],
  evaluate(inputs) {
    const outputs: Record<number, LogicLevel> = {}

    for (const dec of DECODERS) {
      const gBar = toBoolean(inputs[dec.gPin])

      if (gBar === true) {
        for (const pin of dec.yPins) outputs[pin] = '1'
        continue
      }
      if (gBar === null) {
        for (const pin of dec.yPins) outputs[pin] = 'X'
        continue
      }

      const a = toBoolean(inputs[dec.aPin])
      const b = toBoolean(inputs[dec.bPin])
      if (a === null || b === null) {
        for (const pin of dec.yPins) outputs[pin] = 'X'
        continue
      }

      const selected = (b ? 2 : 0) | (a ? 1 : 0)
      for (let i = 0; i < 4; i++) {
        outputs[dec.yPins[i]] = i === selected ? '0' : '1'
      }
    }

    return { outputs }
  },
}
