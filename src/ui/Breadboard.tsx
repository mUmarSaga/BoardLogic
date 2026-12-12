// Full-size 830-point breadboard, drawn in "pitch units": 1 unit = 0.1" (2.54 mm) hole spacing.
// 63 columns × 10 rows (a–e, f–j) = 630 terminal holes + 4 power rails × 50 = 200 rail holes.

export const COLS = 63
export const BOARD_W = 66
export const BOARD_H = 22

const ROWS = 'abcdefghij'
// a–e at y=5..9, ravine, f–j at y=12..16 (e→f is 0.3", the DIP chip spacing)
const rowY = (r: number) => (r < 5 ? 5 + r : 7 + r)
const colX = (c: number) => 2 + c

// Each rail: 10 groups of 5 holes with a 1-pitch gap between groups.
const RAIL_X = Array.from({ length: 50 }, (_, i) => 4 + Math.floor(i / 5) * 6 + (i % 5))
const RAILS = [
  { y: 1.5, sign: '+' }, { y: 2.5, sign: '−' }, // top pair
  { y: 19.5, sign: '+' }, { y: 20.5, sign: '−' }, // bottom pair
]

export type Pt = { x: number; y: number }
const TERM_Y = Array.from({ length: 10 }, (_, r) => rowY(r))

// Snap a world point to the hole under it (every hole sits on an integer x), or null if none.
export function holeAt(p: Pt): Pt | null {
  const y = [...TERM_Y, ...RAILS.map((r) => r.y)].find((y) => Math.abs(p.y - y) < 0.5)
  if (y === undefined) return null
  const x = Math.round(p.x)
  const ok = TERM_Y.includes(y) ? x >= colX(0) && x <= colX(COLS - 1) : RAIL_X.includes(x)
  return ok ? { x, y } : null
}

const HOLE = 0.52
const hole = (x: number, y: number, key: string) => (
  <rect key={key} x={x - HOLE / 2} y={y - HOLE / 2} width={HOLE} height={HOLE} rx={0.1} fill="#2a2925" />
)

const label = { fontSize: 0.55, fill: '#9a9384', fontFamily: 'ui-monospace, monospace', textAnchor: 'middle' as const }

function railStripe(y: number, color: string) {
  return <line x1={3} x2={63} y1={y} y2={y} stroke={color} strokeWidth={0.12} strokeLinecap="round" />
}

function Board() {
  return (
    <g>
      <defs>
        <linearGradient id="body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbf9f4" />
          <stop offset="1" stopColor="#ebe6da" />
        </linearGradient>
      </defs>

      {/* Fake drop shadow: stacked translucent rects (an SVG blur filter re-renders the whole board every zoom frame) */}
      <rect x={-0.1} y={0.2} width={BOARD_W + 0.2} height={BOARD_H + 0.3} rx={0.7} fill="#000" opacity={0.25} />
      <rect x={0} y={0.35} width={BOARD_W} height={BOARD_H} rx={0.6} fill="#000" opacity={0.3} />
      <rect width={BOARD_W} height={BOARD_H} rx={0.5} fill="url(#body)" />

      {/* Center ravine + grooves separating the power rails */}
      <rect x={0.8} y={10.1} width={BOARD_W - 1.6} height={0.8} rx={0.3} fill="#d9d3c4" />
      <line x1={0.8} x2={BOARD_W - 0.8} y1={3.75} y2={3.75} stroke="#e0dacd" strokeWidth={0.1} />
      <line x1={0.8} x2={BOARD_W - 0.8} y1={18.25} y2={18.25} stroke="#e0dacd" strokeWidth={0.1} />

      {/* Rail stripes: red above each + row, blue below each − row */}
      {railStripe(0.75, '#d9473f')}{railStripe(3.25, '#3d6fd1')}
      {railStripe(18.75, '#d9473f')}{railStripe(21.25, '#3d6fd1')}
      {RAILS.map(({ y, sign }) => (
        <g key={y}>
          <text {...label} x={1.6} y={y + 0.2} fill={sign === '+' ? '#d9473f' : '#3d6fd1'}>{sign}</text>
          <text {...label} x={64.4} y={y + 0.2} fill={sign === '+' ? '#d9473f' : '#3d6fd1'}>{sign}</text>
          {RAIL_X.map((x) => hole(x, y, `${y}-${x}`))}
        </g>
      ))}

      {/* Terminal strips */}
      {Array.from({ length: 10 }, (_, r) => (
        <g key={r}>
          <text {...label} x={0.9} y={rowY(r) + 0.2}>{ROWS[r]}</text>
          <text {...label} x={65.1} y={rowY(r) + 0.2}>{ROWS[r]}</text>
          {Array.from({ length: COLS }, (_, c) => hole(colX(c), rowY(r), `${r}-${c}`))}
        </g>
      ))}

      {/* Column numbers: 1 and every 5th, like the real thing */}
      {Array.from({ length: COLS }, (_, c) =>
        c === 0 || (c + 1) % 5 === 0 ? (
          <g key={c}>
            <text {...label} x={colX(c)} y={4.35}>{c + 1}</text>
            <text {...label} x={colX(c)} y={17.05}>{c + 1}</text>
          </g>
        ) : null,
      )}
    </g>
  )
}

// Static geometry: build the 830 holes once, not on every pan/zoom render.
const BOARD = <Board />
export const Breadboard = () => BOARD
