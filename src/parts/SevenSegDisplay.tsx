import { DipPart } from './DipPart'
import type { LogicLevel } from '../engine/logic'
import { toBoolean } from '../engine/logic'

export type SegmentName = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'dp'
export type SevenSegKind = 'CC' | 'CA'

/** Standard 5161AS (CC) / 5161BS (CA) 10-pin 7-Segment Display pinout (0.6" wide DIP-10). */
export const SEVEN_SEG_PINS: Readonly<Record<number, string>> = {
  1: 'e',
  2: 'd',
  3: 'COM',
  4: 'c',
  5: 'DP',
  6: 'b',
  7: 'a',
  8: 'COM',
  9: 'f',
  10: 'g',
}

const SEG_PIN: Readonly<Record<SegmentName, number>> = {
  a: 7,
  b: 6,
  c: 4,
  d: 2,
  e: 1,
  f: 9,
  g: 10,
  dp: 5,
}

/**
 * 10-pin 0.6" wide 7-Segment Display supporting both:
 * - Common-Cathode ('CC', 5161AS): Pins 3 & 8 -> GND; drive segments HIGH to light.
 * - Common-Anode   ('CA', 5161BS): Pins 3 & 8 -> +5V; drive segments LOW to light.
 */
export class SevenSegDisplay extends DipPart {
  /** Live lit state per segment, updated during Simulating mode. */
  lit: Record<SegmentName, boolean> = {
    a: false,
    b: false,
    c: false,
    d: false,
    e: false,
    f: false,
    g: false,
    dp: false,
  }

  constructor(readonly kind: SevenSegKind = 'CC') {
    super(5, 6)
  }

  /** Pins 3 and 8 (both common pins) are internally shorted like real 5161AS/BS displays. */
  shorts(): [number, number][] {
    return [[3, 8]]
  }

  updateFromLevels(getPinLevel: (pin: number) => LogicLevel): void {
    const comExpected = this.kind === 'CA'
    const segExpected = this.kind === 'CC'
    const comActive = toBoolean(getPinLevel(3)) === comExpected || toBoolean(getPinLevel(8)) === comExpected
    for (const seg of Object.keys(SEG_PIN) as SegmentName[]) {
      this.lit[seg] = comActive && toBoolean(getPinLevel(SEG_PIN[seg])) === segExpected
    }
  }

  clearLit(): void {
    this.lit = { a: false, b: false, c: false, d: false, e: false, f: false, g: false, dp: false }
  }

  clone(): SevenSegDisplay {
    const copy = new SevenSegDisplay(this.kind)
    copy.x = this.x
    copy.y = this.y
    return copy
  }

  body() {
    const off = '#2b1919'
    const on = '#ff3b30'
    const segFill = (s: SegmentName) => (this.lit[s] ? on : off)
    const segGlow = (s: SegmentName) => (this.lit[s] ? 'drop-shadow(0 0 0.25px #ff453a)' : undefined)
    const title =
      this.kind === 'CC'
        ? 'Common-Cathode 7-Segment Display (5161AS) — Pins 3 & 8 = GND, drive segments HIGH'
        : 'Common-Anode 7-Segment Display (5161BS) — Pins 3 & 8 = +5V, drive segments LOW'

    return (
      <g>
        <title>{title}</title>
        {/* 10 silver pins along top (y=-6) and bottom (y=0) */}
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <rect x={i - 0.14} y={-6.22} width={0.28} height={0.5} rx={0.05} fill="#cbd5e1" stroke="#475569" strokeWidth={0.03} />
            <rect x={i - 0.14} y={-0.28} width={0.28} height={0.5} rx={0.05} fill="#cbd5e1" stroke="#475569" strokeWidth={0.03} />
          </g>
        ))}

        {/* Shadow + dark matte display housing */}
        <rect x={-0.42} y={-5.7} width={5} height={5.7} rx={0.22} fill="#000" opacity={0.4} />
        <rect x={-0.5} y={-5.85} width={5} height={5.7} rx={0.22} fill="#18191d" stroke="#0b0c0e" strokeWidth={0.1} />
        <rect x={-0.25} y={-5.6} width={4.5} height={5.2} rx={0.14} fill="#111215" />

        {/* 7-segment digit geometry (centered in x: 0.4..3.2, y: -5.1..-0.9) */}
        {/* a (top) */}
        <polygon points="0.95,-5.05 2.75,-5.05 2.5,-4.65 1.2,-4.65" fill={segFill('a')} style={{ filter: segGlow('a') }} />
        {/* b (top-right) */}
        <polygon points="2.88,-4.95 2.88,-3.12 2.52,-3.32 2.52,-4.58" fill={segFill('b')} style={{ filter: segGlow('b') }} />
        {/* c (bottom-right) */}
        <polygon points="2.88,-2.88 2.88,-1.05 2.52,-1.42 2.52,-2.68" fill={segFill('c')} style={{ filter: segGlow('c') }} />
        {/* d (bottom) */}
        <polygon points="0.95,-0.95 2.75,-0.95 2.5,-1.35 1.2,-1.35" fill={segFill('d')} style={{ filter: segGlow('d') }} />
        {/* e (bottom-left) */}
        <polygon points="0.82,-2.88 0.82,-1.05 1.18,-1.42 1.18,-2.68" fill={segFill('e')} style={{ filter: segGlow('e') }} />
        {/* f (top-left) */}
        <polygon points="0.82,-4.95 0.82,-3.12 1.18,-3.32 1.18,-4.58" fill={segFill('f')} style={{ filter: segGlow('f') }} />
        {/* g (middle) */}
        <polygon points="1.0,-3.0 1.25,-3.22 2.45,-3.22 2.7,-3.0 2.45,-2.78 1.25,-2.78" fill={segFill('g')} style={{ filter: segGlow('g') }} />
        {/* DP (decimal point) */}
        <circle cx={3.45} cy={-1.15} r={0.25} fill={segFill('dp')} style={{ filter: segGlow('dp') }} />

        {/* Subtle CC / CA silkscreen badge */}
        <text x={3.85} y={-5.05} textAnchor="end" fontSize={0.42} fontWeight={700} fill="#64748b" fontFamily="ui-monospace, monospace">
          {this.kind}
        </text>
      </g>
    )
  }
}
