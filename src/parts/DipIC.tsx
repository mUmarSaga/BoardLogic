import { DipPart } from './DipPart'
import type { AnyICDef } from '../ics/types'

let icInstanceSeq = 0
export const nextICInstanceId = (defId: string): string => `${defId}-${++icInstanceSeq}`

/**
 * Generic DIP IC wrapper that renders ANY `ICDef` definition from `src/ics/`.
 * Adding a new chip in `src/ics/<chip>.ts` requires zero changes here.
 */
export class DipIC extends DipPart {
  readonly instanceId: string
  /** Optional initial/programmed state (e.g. AT28C16 EEPROM bytes). Synced into EventSimulator. */
  programmedState?: unknown

  constructor(
    readonly def: AnyICDef,
    instanceId?: string,
    programmedState?: unknown,
  ) {
    super(def.pinsPerSide, def.rowSpan ?? 3)
    this.instanceId = instanceId ?? nextICInstanceId(def.id)
    // Keep the counter ahead of loaded ids (import/presets) so a newly placed chip never reuses one.
    const n = Number(this.instanceId.match(/-(\d+)$/)?.[1])
    if (n > icInstanceSeq) icInstanceSeq = n
    this.programmedState = programmedState ?? def.createState?.()
  }

  /** Return the 1-based pin metadata for a physical pin number. */
  pinDef(pin: number) {
    return this.def.pins.find((p) => p.pin === pin)
  }

  clone(): DipIC {
    const clonedState =
      this.programmedState !== undefined && this.def.cloneState
        ? this.def.cloneState(this.programmedState)
        : this.programmedState
    const copy = new DipIC(this.def, undefined, clonedState)
    copy.x = this.x
    copy.y = this.y
    return copy
  }

  body() {
    const n = this.pinsPerSide
    const span = this.rowSpan
    const width = n
    const bodyLeft = -0.5
    const bodyTop = -span + 0.15
    const bodyHeight = span - 0.3
    const centerX = (n - 1) / 2
    const centerY = bodyTop + bodyHeight / 2
    const notchR = span >= 6 ? 0.65 : 0.42
    const fontSize = span >= 6 ? Math.min(1.15, Math.max(0.7, width / 9)) : Math.min(0.85, Math.max(0.55, width / 9.5))

    return (
      <g>
        {/* Drop shadow */}
        <rect
          x={bodyLeft + 0.08}
          y={bodyTop + 0.16}
          width={width}
          height={bodyHeight}
          rx={0.18}
          fill="#000"
          opacity={0.4}
        />

        {/* Silver DIP legs along top row (y=-span) and bottom row (y=0) */}
        {Array.from({ length: n }, (_, i) => (
          <g key={i}>
            <rect x={i - 0.16} y={-span - 0.22} width={0.32} height={0.5} rx={0.05} fill="#cbd5e1" stroke="#475569" strokeWidth={0.03} />
            <rect x={i - 0.16} y={-0.28} width={0.32} height={0.5} rx={0.05} fill="#cbd5e1" stroke="#475569" strokeWidth={0.03} />
          </g>
        ))}

        {/* Epoxy DIP body */}
        <rect
          x={bodyLeft}
          y={bodyTop}
          width={width}
          height={bodyHeight}
          rx={0.18}
          fill="#1e2024"
          stroke="#0f1115"
          strokeWidth={0.08}
        />

        {/* Subtle bevel highlight */}
        <rect
          x={bodyLeft + 0.08}
          y={bodyTop + 0.08}
          width={width - 0.16}
          height={bodyHeight - 0.16}
          rx={0.12}
          fill="none"
          stroke="#3b4048"
          strokeWidth={0.04}
        />

        {/* Orientation notch on left edge */}
        <path
          d={`M ${bodyLeft} ${centerY - notchR} A ${notchR} ${notchR} 0 0 1 ${bodyLeft} ${centerY + notchR}`}
          fill="#101216"
        />

        {/* Pin 1 dimple (bottom-left) */}
        <circle cx={0} cy={-0.62} r={span >= 6 ? 0.24 : 0.18} fill="#3f444c" />

        {/* Laser-etched IC part label */}
        <text
          x={centerX}
          y={centerY + fontSize * 0.3}
          textAnchor="middle"
          fontSize={fontSize}
          fontWeight={600}
          fill="#cbd5e1"
          fontFamily="ui-monospace, monospace"
          letterSpacing={0.04}
        >
          {this.def.id}
        </text>
      </g>
    )
  }
}
