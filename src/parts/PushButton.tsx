import { DipPart } from './DipPart'

/**
 * 6mm 4-pin Momentary Tactile Push Button straddling the center ravine.
 * Physical internal wiring (same as a real tact switch placed across the ravine):
 * - The legs facing each other across the ravine are permanently joined: pin 1 <-> pin 4 (left column),
 *   pin 2 <-> pin 3 (right column).
 * - Pressing joins the left column to the right column while held.
 */
export class PushButton extends DipPart {
  pressed = false

  constructor() {
    super(2, 3)
  }

  shorts(): [number, number][] {
    return this.pressed
      ? [
          [1, 4],
          [2, 3],
          [1, 2],
        ]
      : [
          [1, 4],
          [2, 3],
        ]
  }

  clone(): PushButton {
    const copy = new PushButton()
    copy.x = this.x
    copy.y = this.y
    return copy
  }

  body(onChange: () => void) {
    const press = (e: React.PointerEvent) => {
      if (e.button !== 0) return
      e.stopPropagation()
      if (!this.pressed) {
        this.pressed = true
        onChange()
      }
    }
    const release = (e: React.PointerEvent) => {
      e.stopPropagation()
      if (this.pressed) {
        this.pressed = false
        onChange()
      }
    }

    return (
      <g>
        <title>Momentary Push Button — Click &amp; hold to press</title>
        {/* 4 silver pins */}
        {[0, 1].map((i) => (
          <g key={i}>
            <rect x={i - 0.14} y={-3.2} width={0.28} height={0.5} rx={0.05} fill="#cbd5e1" stroke="#475569" strokeWidth={0.03} />
            <rect x={i - 0.14} y={-0.3} width={0.28} height={0.5} rx={0.05} fill="#cbd5e1" stroke="#475569" strokeWidth={0.03} />
          </g>
        ))}

        {/* Shadow + metallic tactile switch housing */}
        <rect x={-0.55} y={-2.68} width={2.25} height={2.5} rx={0.2} fill="#000" opacity={0.35} />
        <rect x={-0.62} y={-2.75} width={2.25} height={2.5} rx={0.2} fill="#94a3b8" stroke="#475569" strokeWidth={0.08} />
        <rect x={-0.46} y={-2.59} width={1.93} height={2.18} rx={0.14} fill="#cbd5e1" />

        {/* 4 corner rivets */}
        {[
          [-0.3, -2.43],
          [1.3, -2.43],
          [-0.3, -0.57],
          [1.3, -0.57],
        ].map(([cx, cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r={0.13} fill="#334155" />
        ))}

        {/* Interactive plunger */}
        <g
          className="cursor-pointer"
          onPointerDown={press}
          onPointerUp={release}
          onPointerLeave={release}
        >
          <circle cx={0.5} cy={-1.5} r={0.68} fill={this.pressed ? '#0f172a' : '#1e293b'} stroke="#0f172a" strokeWidth={0.08} />
          <circle
            cx={0.5}
            cy={this.pressed ? -1.46 : -1.54}
            r={0.52}
            fill={this.pressed ? '#38bdf8' : '#334155'}
            opacity={this.pressed ? 0.85 : 1}
          />
        </g>
      </g>
    )
  }
}
