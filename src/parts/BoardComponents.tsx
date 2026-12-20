import type { Pt } from '../ui/Breadboard'

export type ResistorOhms = number
export type PotOhms = 10000 | 100000 | 1000000
export type LedColor = 'red' | 'green' | 'yellow' | 'blue'
export type CapacitorValue =
  | '10pF'
  | '22pF'
  | '100pF'
  | '1nF'
  | '0.01uF'
  | '0.1uF'
  | '1uF'
  | '10uF'
  | '47uF'
  | '100uF'
  | '470uF'
  | '1000uF'

export const STANDARD_RESISTORS: readonly ResistorOhms[] = [
  10, 47, 100, 220, 330, 470, 1000, 2200, 4700, 10000, 22000, 47000, 100000, 220000, 470000, 1000000, 10000000,
]

export const STANDARD_CAPACITORS: readonly CapacitorValue[] = [
  '10pF',
  '22pF',
  '100pF',
  '1nF',
  '0.01uF',
  '0.1uF',
  '1uF',
  '10uF',
  '47uF',
  '100uF',
  '470uF',
  '1000uF',
]

export const STANDARD_POTS: readonly PotOhms[] = [10000, 100000, 1000000]

export interface PowerPinItem {
  readonly id: string
  readonly pos: Pt
  readonly level: '0' | '1'
}

export interface ResistorItem {
  readonly id: string
  readonly a: Pt
  readonly b: Pt
  readonly ohms: ResistorOhms
}

export interface LedItem {
  readonly id: string
  readonly anode: Pt
  readonly cathode: Pt
  readonly color: LedColor
}

export interface CapacitorItem {
  readonly id: string
  readonly a: Pt
  readonly b: Pt
  readonly value: CapacitorValue
}

export interface PotentiometerItem {
  readonly id: string
  /** Center wiper pin hole; terminal A is at (pos.x - 1, pos.y), terminal B is at (pos.x + 1, pos.y). */
  readonly pos: Pt
  readonly maxOhms: PotOhms
  /** Wiper position from 0.01 (1%) to 1.0 (100%). R(A↔W) = wiper * maxOhms, R(W↔B) = (1 - wiper) * maxOhms. */
  readonly wiper: number
}

export interface SlideSwitchItem {
  readonly id: string
  /** Center common pin hole; left throw is (pos.x - 1, pos.y), right throw is (pos.x + 1, pos.y). */
  readonly pos: Pt
  /** Active throw: 'left' shorts A↔C, 'right' shorts C↔B. */
  readonly side: 'left' | 'right'
}

export function potPins(pos: Pt): [Pt, Pt, Pt] {
  return [{ x: pos.x - 1, y: pos.y }, pos, { x: pos.x + 1, y: pos.y }]
}

const DIGIT_COLORS = [
  '#171717', // 0 black
  '#854d0e', // 1 brown
  '#dc2626', // 2 red
  '#ea580c', // 3 orange
  '#eab308', // 4 yellow
  '#16a34a', // 5 green
  '#2563eb', // 6 blue
  '#7e22ce', // 7 violet
  '#6b7280', // 8 grey
  '#f8fafc', // 9 white
] as const

/** Compute accurate EIA 4-band color code for any resistance value (1Ω – 99MΩ). */
export function resistorBands(ohms: number): readonly [string, string, string, string] {
  const clamped = Math.max(1, ohms)
  const exp = Math.floor(Math.log10(clamped))
  const norm = Math.round((clamped / 10 ** exp) * 10) // 10..99
  const d1 = Math.min(9, Math.max(0, Math.floor(norm / 10)))
  const d2 = Math.min(9, Math.max(0, norm % 10))
  const multExp = exp - 1
  const multColor =
    multExp === -1
      ? '#d4af37' // gold (×0.1)
      : multExp === -2
        ? '#cbd5e1' // silver (×0.01)
        : DIGIT_COLORS[Math.min(9, Math.max(0, multExp))]
  return [DIGIT_COLORS[d1], DIGIT_COLORS[d2], multColor, '#d4af37']
}

export function formatOhms(ohms: number): string {
  if (ohms >= 1_000_000) return `${+(ohms / 1_000_000).toFixed(2)}MΩ`
  if (ohms >= 1_000) return `${+(ohms / 1_000).toFixed(2)}kΩ`
  return `${ohms}Ω`
}

export const CAPACITOR_LABEL: Record<CapacitorValue, { label: string; code: string; electrolytic: boolean }> = {
  '10pF': { label: '10pF', code: '100', electrolytic: false },
  '22pF': { label: '22pF', code: '220', electrolytic: false },
  '100pF': { label: '100pF', code: '101', electrolytic: false },
  '1nF': { label: '1nF', code: '102', electrolytic: false },
  '0.01uF': { label: '0.01µF', code: '103', electrolytic: false },
  '0.1uF': { label: '0.1µF', code: '104', electrolytic: false },
  '1uF': { label: '1µF', code: '1µ', electrolytic: true },
  '10uF': { label: '10µF', code: '10µ', electrolytic: true },
  '47uF': { label: '47µF', code: '47µ', electrolytic: true },
  '100uF': { label: '100µF', code: '100µ', electrolytic: true },
  '470uF': { label: '470µF', code: '470µ', electrolytic: true },
  '1000uF': { label: '1000µF', code: '1mF', electrolytic: true },
}

const LED_PALETTE: Record<LedColor, { off: string; on: string; glow: string; rim: string }> = {
  red: { off: '#7f1d1d', on: '#ff3b30', glow: '#ff453a', rim: '#450a0a' },
  green: { off: '#14532d', on: '#22c55e', glow: '#4ade80', rim: '#052e16' },
  yellow: { off: '#713f12', on: '#facc15', glow: '#fde047', rim: '#422006' },
  blue: { off: '#1e3a8a', on: '#38bdf8', glow: '#7dd3fc', rim: '#172554' },
}

export function PowerPinView({
  item,
  ghost,
  removing,
  highlighted,
  onHover,
  onDelete,
}: {
  item: PowerPinItem
  ghost?: boolean
  removing?: boolean
  highlighted?: boolean
  onHover?: (over: boolean) => void
  onDelete?: () => void
}) {
  const isVcc = item.level === '1'
  const fill = isVcc ? '#dc2626' : '#1d4ed8'
  const stroke = isVcc ? '#7f1d1d' : '#1e3a8a'
  return (
    <g
      transform={`translate(${item.pos.x} ${item.pos.y})`}
      opacity={ghost ? 0.65 : 1}
      pointerEvents={ghost ? 'none' : undefined}
      className={ghost ? '' : 'cursor-pointer'}
      onPointerEnter={removing ? () => onHover?.(true) : undefined}
      onPointerLeave={removing ? () => onHover?.(false) : undefined}
      onPointerDown={
        removing
          ? (e) => {
              if (e.button !== 0) return
              e.stopPropagation()
              onDelete?.()
            }
          : undefined
      }
      onContextMenu={(e) => { e.preventDefault(); onDelete?.() }}
    >
      {highlighted && <circle cx={0} cy={0} r={0.78} fill="#ef4444" fillOpacity={0.35} stroke="#ef4444" strokeWidth={0.16} />}
      <circle cx={0.07} cy={0.14} r={0.52} fill="#000" opacity={0.35} />
      <circle cx={0} cy={0} r={0.5} fill={fill} stroke={stroke} strokeWidth={0.1} />
      <text
        x={0}
        y={0.15}
        textAnchor="middle"
        fontSize={0.38}
        fontWeight={700}
        fill="#fff"
        fontFamily="ui-sans-serif, system-ui"
      >
        {isVcc ? '5V' : '0V'}
      </text>
    </g>
  )
}

export function ResistorView({
  item,
  ghost,
  removing,
  highlighted,
  onHover,
  onDelete,
}: {
  item: ResistorItem
  ghost?: boolean
  removing?: boolean
  highlighted?: boolean
  onHover?: (over: boolean) => void
  onDelete?: () => void
}) {
  const mx = (item.a.x + item.b.x) / 2
  const my = (item.a.y + item.b.y) / 2
  const angle = (Math.atan2(item.b.y - item.a.y, item.b.x - item.a.x) * 180) / Math.PI
  const bands = resistorBands(item.ohms)
  const bodyW = 1.65
  const bodyH = 0.62

  return (
    <g
      opacity={ghost ? 0.6 : 1}
      pointerEvents={ghost ? 'none' : undefined}
      className={ghost ? '' : 'cursor-pointer'}
      onPointerEnter={removing ? () => onHover?.(true) : undefined}
      onPointerLeave={removing ? () => onHover?.(false) : undefined}
      onPointerDown={
        removing
          ? (e) => {
              if (e.button !== 0) return
              e.stopPropagation()
              onDelete?.()
            }
          : undefined
      }
      onContextMenu={(e) => { e.preventDefault(); onDelete?.() }}
    >
      {highlighted && (
        <line
          x1={item.a.x}
          y1={item.a.y}
          x2={item.b.x}
          y2={item.b.y}
          stroke="#ef4444"
          strokeOpacity={0.7}
          strokeWidth={1.1}
          strokeLinecap="round"
        />
      )}
      <line
        x1={item.a.x}
        y1={item.a.y}
        x2={item.b.x}
        y2={item.b.y}
        stroke="#cbd5e1"
        strokeWidth={0.2}
        strokeLinecap="round"
      />
      <g transform={`translate(${mx} ${my}) rotate(${angle})`}>
        <rect x={-bodyW / 2 + 0.06} y={-bodyH / 2 + 0.12} width={bodyW} height={bodyH} rx={0.22} fill="#000" opacity={0.3} />
        <rect x={-bodyW / 2} y={-bodyH / 2} width={bodyW} height={bodyH} rx={0.22} fill="#d6b48c" stroke="#8a6c4a" strokeWidth={0.06} />
        <rect x={-0.52} y={-bodyH / 2 + 0.03} width={0.18} height={bodyH - 0.06} fill={bands[0]} />
        <rect x={-0.2} y={-bodyH / 2 + 0.03} width={0.18} height={bodyH - 0.06} fill={bands[1]} />
        <rect x={0.12} y={-bodyH / 2 + 0.03} width={0.18} height={bodyH - 0.06} fill={bands[2]} />
        <rect x={0.44} y={-bodyH / 2 + 0.03} width={0.14} height={bodyH - 0.06} fill={bands[3]} />
      </g>
      {removing && (
        <line
          x1={item.a.x}
          y1={item.a.y}
          x2={item.b.x}
          y2={item.b.y}
          stroke="transparent"
          strokeWidth={1.1}
          strokeLinecap="round"
        />
      )}
    </g>
  )
}

export function LedView({
  item,
  status = 'off',
  brightness = 0,
  currentMa = 0,
  ghost,
  removing,
  highlighted,
  onHover,
  onDelete,
}: {
  item: LedItem
  status?: 'off' | 'lit' | 'burned'
  brightness?: number
  currentMa?: number
  ghost?: boolean
  removing?: boolean
  highlighted?: boolean
  onHover?: (over: boolean) => void
  onDelete?: () => void
}) {
  const mx = (item.anode.x + item.cathode.x) / 2
  const my = (item.anode.y + item.cathode.y) / 2
  const angle = (Math.atan2(item.cathode.y - item.anode.y, item.cathode.x - item.anode.x) * 180) / Math.PI
  const pal = LED_PALETTE[item.color]
  const lit = status === 'lit' && brightness > 0
  const burned = status === 'burned'

  const tooltip = burned
    ? `LED burned out (${Number.isFinite(currentMa) ? `${Math.round(currentMa)}mA` : 'direct short'}) — add a 220Ω–1kΩ series resistor!`
    : lit
      ? `${item.color} LED · ${currentMa.toFixed(1)} mA (${Math.round(brightness * 100)}% brightness)`
      : `${item.color} LED (off)`

  return (
    <g
      opacity={ghost ? 0.6 : 1}
      pointerEvents={ghost ? 'none' : undefined}
      className={ghost ? '' : 'cursor-pointer'}
      onPointerEnter={removing ? () => onHover?.(true) : undefined}
      onPointerLeave={removing ? () => onHover?.(false) : undefined}
      onPointerDown={
        removing
          ? (e) => {
              if (e.button !== 0) return
              e.stopPropagation()
              onDelete?.()
            }
          : undefined
      }
      onContextMenu={(e) => { e.preventDefault(); onDelete?.() }}
    >
      {!ghost && <title>{tooltip}</title>}
      {highlighted && (
        <line
          x1={item.anode.x}
          y1={item.anode.y}
          x2={item.cathode.x}
          y2={item.cathode.y}
          stroke="#ef4444"
          strokeOpacity={0.75}
          strokeWidth={1.25}
          strokeLinecap="round"
        />
      )}
      {/* Leads */}
      <line x1={item.anode.x} y1={item.anode.y} x2={mx} y2={my} stroke="#cbd5e1" strokeWidth={0.2} strokeLinecap="round" />
      <line x1={item.cathode.x} y1={item.cathode.y} x2={mx} y2={my} stroke="#94a3b8" strokeWidth={0.2} strokeLinecap="round" />

      <g transform={`translate(${mx} ${my}) rotate(${angle})`}>
        {lit && (
          <>
            <circle cx={0} cy={0} r={0.8 + brightness * 0.7} fill={pal.glow} opacity={0.1 + brightness * 0.22} />
            <circle cx={0} cy={0} r={0.65 + brightness * 0.4} fill={pal.glow} opacity={0.18 + brightness * 0.35} />
          </>
        )}
        {burned && (
          <circle cx={0} cy={0} r={0.95} fill="#ef4444" opacity={0.25} />
        )}
        <circle cx={0.07} cy={0.14} r={0.65} fill="#000" opacity={0.35} />
        {/* Base dark dome */}
        <circle cx={0} cy={0} r={0.62} fill={burned ? '#27201e' : pal.off} stroke={burned ? '#ef4444' : pal.rim} strokeWidth={burned ? 0.14 : 0.1} />
        {/* Lit bright overlay scaled by brightness */}
        {lit && <circle cx={0} cy={0} r={0.58} fill={pal.on} opacity={0.25 + brightness * 0.75} />}
        {/* Flat cathode rim indicator on +x side */}
        <line x1={0.5} y1={-0.36} x2={0.5} y2={0.36} stroke="#e2e8f0" strokeWidth={0.1} strokeLinecap="round" />
        {/* Specular highlight or burned-out crack/X */}
        {burned ? (
          <g stroke="#f97316" strokeWidth={0.14} strokeLinecap="round">
            <line x1={-0.28} y1={-0.28} x2={0.28} y2={0.28} />
            <line x1={0.28} y1={-0.28} x2={-0.28} y2={0.28} />
          </g>
        ) : (
          <circle cx={-0.18} cy={-0.18} r={0.18} fill="#fff" opacity={lit ? 0.25 + brightness * 0.55 : 0.22} />
        )}
      </g>
      {removing && (
        <line
          x1={item.anode.x}
          y1={item.anode.y}
          x2={item.cathode.x}
          y2={item.cathode.y}
          stroke="transparent"
          strokeWidth={1.25}
          strokeLinecap="round"
        />
      )}
    </g>
  )
}

export function CapacitorView({
  item,
  ghost,
  removing,
  highlighted,
  onHover,
  onDelete,
}: {
  item: CapacitorItem
  ghost?: boolean
  removing?: boolean
  highlighted?: boolean
  onHover?: (over: boolean) => void
  onDelete?: () => void
}) {
  const mx = (item.a.x + item.b.x) / 2
  const my = (item.a.y + item.b.y) / 2
  const angle = (Math.atan2(item.b.y - item.a.y, item.b.x - item.a.x) * 180) / Math.PI
  const meta = CAPACITOR_LABEL[item.value]

  return (
    <g
      opacity={ghost ? 0.6 : 1}
      pointerEvents={ghost ? 'none' : undefined}
      className={ghost ? '' : 'cursor-pointer'}
      onPointerEnter={removing ? () => onHover?.(true) : undefined}
      onPointerLeave={removing ? () => onHover?.(false) : undefined}
      onPointerDown={
        removing
          ? (e) => {
              if (e.button !== 0) return
              e.stopPropagation()
              onDelete?.()
            }
          : undefined
      }
      onContextMenu={(e) => { e.preventDefault(); onDelete?.() }}
    >
      {highlighted && (
        <line
          x1={item.a.x}
          y1={item.a.y}
          x2={item.b.x}
          y2={item.b.y}
          stroke="#ef4444"
          strokeOpacity={0.7}
          strokeWidth={1.15}
          strokeLinecap="round"
        />
      )}
      <line
        x1={item.a.x}
        y1={item.a.y}
        x2={item.b.x}
        y2={item.b.y}
        stroke="#cbd5e1"
        strokeWidth={0.19}
        strokeLinecap="round"
      />
      <g transform={`translate(${mx} ${my}) rotate(${angle})`}>
        {meta.electrolytic ? (
          <>
            {/* Cylindrical electrolytic capacitor (1µF): dark navy body with silver negative stripe on +x side */}
            <circle cx={0.07} cy={0.14} r={0.68} fill="#000" opacity={0.35} />
            <circle cx={0} cy={0} r={0.66} fill="#1e293b" stroke="#0f172a" strokeWidth={0.08} />
            <path d="M 0.36 -0.54 A 0.66 0.66 0 0 1 0.36 0.54 Z" fill="#cbd5e1" opacity={0.85} />
            <circle cx={0} cy={0} r={0.46} fill="none" stroke="#475569" strokeWidth={0.05} />
            <text
              x={-0.08}
              y={0.13}
              textAnchor="middle"
              fontSize={0.34}
              fontWeight={700}
              fill="#e2e8f0"
              fontFamily="ui-monospace, monospace"
            >
              {meta.code}
            </text>
          </>
        ) : (
          <>
            {/* Classic ceramic disc capacitor (0.01µF = 103, 0.1µF = 104) */}
            <rect x={-0.68 + 0.06} y={-0.36 + 0.12} width={1.36} height={0.72} rx={0.36} fill="#000" opacity={0.32} />
            <rect x={-0.68} y={-0.36} width={1.36} height={0.72} rx={0.36} fill="#d97706" stroke="#92400e" strokeWidth={0.07} />
            <text
              x={0}
              y={0.13}
              textAnchor="middle"
              fontSize={0.36}
              fontWeight={700}
              fill="#451a03"
              fontFamily="ui-monospace, monospace"
            >
              {meta.code}
            </text>
          </>
        )}
      </g>
      {removing && (
        <line
          x1={item.a.x}
          y1={item.a.y}
          x2={item.b.x}
          y2={item.b.y}
          stroke="transparent"
          strokeWidth={1.15}
          strokeLinecap="round"
        />
      )}
    </g>
  )
}

export function PotentiometerView({
  item,
  ghost,
  removing,
  highlighted,
  onHover,
  onDelete,
  onChangeWiper,
}: {
  item: PotentiometerItem
  ghost?: boolean
  removing?: boolean
  highlighted?: boolean
  onHover?: (over: boolean) => void
  onDelete?: () => void
  onChangeWiper?: (wiper: number) => void
}) {
  const angle = -135 + item.wiper * 270
  const activeOhms = Math.max(100, Math.round(item.maxOhms * item.wiper))

  const startTwist = (e: React.PointerEvent<SVGGElement>) => {
    if (e.button !== 0 || ghost) return
    e.stopPropagation()
    if (removing) {
      onDelete?.()
      return
    }
    const startY = e.clientY
    const startX = e.clientX
    const startWiper = item.wiper
    const onMove = (ev: PointerEvent) => {
      const delta = (startY - ev.clientY + (ev.clientX - startX)) / 140
      const next = Math.min(1, Math.max(0.01, startWiper + delta))
      onChangeWiper?.(next)
    }
    const onUp = () => {
      removeEventListener('pointermove', onMove)
      removeEventListener('pointerup', onUp)
    }
    addEventListener('pointermove', onMove)
    addEventListener('pointerup', onUp)
  }

  return (
    <g
      transform={`translate(${item.pos.x} ${item.pos.y})`}
      opacity={ghost ? 0.65 : 1}
      pointerEvents={ghost ? 'none' : undefined}
      className={ghost ? '' : removing ? 'cursor-pointer' : 'cursor-ns-resize'}
      onPointerEnter={removing ? () => onHover?.(true) : undefined}
      onPointerLeave={removing ? () => onHover?.(false) : undefined}
      onPointerDown={startTwist}
      onContextMenu={(e) => { e.preventDefault(); onDelete?.() }}
    >
      <title>
        {formatOhms(item.maxOhms)} Potentiometer ({Math.round(item.wiper * 100)}% · A–W: {formatOhms(activeOhms)}) — Drag knob to adjust
      </title>
      {highlighted && (
        <rect x={-1.55} y={-2.55} width={3.1} height={3.05} rx={0.3} fill="#ef4444" fillOpacity={0.28} stroke="#ef4444" strokeWidth={0.2} />
      )}
      {/* 3 silver pins: A (-1, 0), W (0, 0), B (+1, 0) */}
      {[-1, 0, 1].map((px) => (
        <rect key={px} x={px - 0.14} y={-0.35} width={0.28} height={0.55} rx={0.05} fill="#cbd5e1" stroke="#475569" strokeWidth={0.03} />
      ))}
      {/* Drop shadow + blue trimmer housing */}
      <rect x={-1.32} y={-2.25} width={2.8} height={2.25} rx={0.25} fill="#000" opacity={0.35} />
      <rect x={-1.4} y={-2.4} width={2.8} height={2.25} rx={0.25} fill="#1d4ed8" stroke="#1e3a8a" strokeWidth={0.08} />
      {/* White rotary dial */}
      <circle cx={0} cy={-1.35} r={0.78} fill="#f8fafc" stroke="#94a3b8" strokeWidth={0.08} />
      <g transform={`translate(0 -1.35) rotate(${angle})`}>
        <line x1={0} y1={0.18} x2={0} y2={-0.64} stroke="#1e293b" strokeWidth={0.18} strokeLinecap="round" />
        <circle cx={0} cy={0} r={0.16} fill="#334155" />
      </g>
      {/* Live A-W resistance label */}
      <text
        x={0}
        y={-0.25}
        textAnchor="middle"
        fontSize={0.34}
        fontWeight={700}
        fill="#dbeafe"
        fontFamily="ui-monospace, monospace"
      >
        {formatOhms(activeOhms)}
      </text>
    </g>
  )
}

export function SlideSwitchView({
  item,
  ghost,
  removing,
  highlighted,
  onHover,
  onDelete,
  onToggle,
}: {
  item: SlideSwitchItem
  ghost?: boolean
  removing?: boolean
  highlighted?: boolean
  onHover?: (over: boolean) => void
  onDelete?: () => void
  onToggle?: () => void
}) {
  const isLeft = item.side === 'left'
  return (
    <g
      transform={`translate(${item.pos.x} ${item.pos.y})`}
      opacity={ghost ? 0.65 : 1}
      pointerEvents={ghost ? 'none' : undefined}
      className={ghost ? '' : 'cursor-pointer'}
      onPointerEnter={removing ? () => onHover?.(true) : undefined}
      onPointerLeave={removing ? () => onHover?.(false) : undefined}
      onPointerDown={(e) => {
        if (e.button !== 0 || ghost) return
        e.stopPropagation()
        if (removing) onDelete?.()
        else onToggle?.()
      }}
      onContextMenu={(e) => { e.preventDefault(); onDelete?.() }}
    >
      <title>SPDT Slide Switch ({isLeft ? 'Left ↔ Center' : 'Center ↔ Right'}) — Click to flip</title>
      {highlighted && (
        <rect x={-1.55} y={-1.5} width={3.1} height={2.0} rx={0.28} fill="#ef4444" fillOpacity={0.28} stroke="#ef4444" strokeWidth={0.2} />
      )}
      {/* 3 silver pins */}
      {[-1, 0, 1].map((px) => (
        <rect key={px} x={px - 0.14} y={-0.3} width={0.28} height={0.5} rx={0.05} fill="#cbd5e1" stroke="#475569" strokeWidth={0.03} />
      ))}
      {/* Shadow + metallic casing */}
      <rect x={-1.32} y={-1.22} width={2.8} height={1.2} rx={0.18} fill="#000" opacity={0.35} />
      <rect x={-1.4} y={-1.32} width={2.8} height={1.2} rx={0.18} fill="#475569" stroke="#1e293b" strokeWidth={0.08} />
      {/* Slot track */}
      <rect x={-1.0} y={-1.02} width={2.0} height={0.6} rx={0.12} fill="#0f172a" />
      {/* Sliding handle */}
      <rect x={isLeft ? -0.94 : 0.06} y={-0.96} width={0.88} height={0.48} rx={0.08} fill="#f8fafc" stroke="#94a3b8" strokeWidth={0.05} />
    </g>
  )
}
