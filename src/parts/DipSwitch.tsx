import { DipPart } from './DipPart'

/** N-position DIP switch. Switch i (0-based) joins pin i+1 to the pin straight across, 2N−i, when ON. */
export class DipSwitch extends DipPart {
  readonly on: boolean[]

  constructor(readonly bits: 1 | 2 | 4 | 8) {
    super(bits)
    this.on = Array(bits).fill(false)
  }

  shorts(): [number, number][] {
    return this.on.flatMap((on, i): [number, number][] => (on ? [[i + 1, 2 * this.bits - i]] : []))
  }

  clone(): DipSwitch {
    const copy = new DipSwitch(this.bits)
    copy.x = this.x
    copy.y = this.y
    this.on.forEach((v, i) => { copy.on[i] = v })
    return copy
  }

  body(onChange: () => void) {
    const text = { fontSize: 0.38, fill: '#fff', fontFamily: 'ui-sans-serif, system-ui', fontWeight: 600 }
    return (
      <g>
        <rect x={-0.42} y={-3.2} width={this.bits} height={3.8} rx={0.15} fill="#000" opacity={0.35} />
        <rect x={-0.5} y={-3.4} width={this.bits} height={3.8} rx={0.15} fill="#c62828" stroke="#8e1b1b" strokeWidth={0.06} />
        <text {...text} x={-0.36} y={-2.78}>ON</text>
        {this.on.map((on, i) => (
          <g
            key={i}
            className="cursor-pointer"
            onPointerDown={(e) => {
              e.stopPropagation() // toggle, don't pick the part up
              this.on[i] = !on
              onChange()
            }}
          >
            <rect x={i - 0.28} y={-2.6} width={0.56} height={2} rx={0.06} fill="#3b0e0e" />
            <rect x={i - 0.24} y={on ? -2.56 : -1.44} width={0.48} height={0.96} rx={0.06} fill="#f5f5f5" />
            <text {...text} x={i} y={-0.12} textAnchor="middle">{i + 1}</text>
          </g>
        ))}
      </g>
    )
  }
}
