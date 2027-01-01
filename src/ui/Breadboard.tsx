// Full-size 830-point breadboard, drawn in "pitch units": 1 unit = 0.1" (2.54 mm) hole spacing.
// 63 columns × 10 rows (a–e, f–j) = 630 terminal holes + 4 power rails × 50 = 200 rail holes.
// Top and bottom power rails are each 4 pitches tall (y=0..4 and y=18..22) and can be snapped off independently.

export const COLS = 63
export const BOARD_W = 66
export const BOARD_H = 22
export const RAIL_H = 4

const ROWS = 'abcdefghij'
// a–e at y=5..9, ravine, f–j at y=12..16 (e→f is 0.3", the DIP chip spacing)
export const rowY = (r: number) => (r < 5 ? 5 + r : 7 + r)
export const colX = (c: number) => 2 + c

// Each rail: 10 groups of 5 holes with a 1-pitch gap between groups (electrically one continuous 50-hole strip).
export const RAIL_X = Array.from({ length: 50 }, (_, i) => 4 + Math.floor(i / 5) * 6 + (i % 5))
// Ben Eater / 180°-rotated rail orientation: − (blue) on top, + (red) on bottom of each rail.
// That puts + closest to IC VCC (top) and − closest to IC GND (bottom), and aligns shared rails when stacked.
export const TOP_RAILS = [
  { y: 1.5, sign: '−' },
  { y: 2.5, sign: '+' },
]
export const BOTTOM_RAILS = [
  { y: 19.5, sign: '−' },
  { y: 20.5, sign: '+' },
]

export type Pt = { x: number; y: number }
export type RailSide = 'top' | 'bottom'
export type BoardKind = 'breadboard' | 'rail'
export type BoardRotation = 0 | 90
export type BoardShape = {
  topRail: boolean
  bottomRail: boolean
  kind?: BoardKind
  rotation?: BoardRotation
}
export type Board = {
  id: string
  x: number
  y: number
  topRail: boolean
  bottomRail: boolean
  kind?: BoardKind
  rotation?: BoardRotation
}
export type BoardBounds = { left: number; right: number; top: number; bottom: number }
export type HoleHit = Pt & { boardId: string; localX: number; localY: number; key: string }
export type SnapGuide = { x1: number; y1: number; x2: number; y2: number }

/** Canonical board-local hole identity (immune to board dragging/repositioning). */
export function holeKey(boardId: string, localX: number, localY: number): string {
  return `${boardId}:${localX}:${localY}`
}

const TERM_Y = Array.from({ length: 10 }, (_, r) => rowY(r))
const SNAP_DIST = 4 // magnetic edge snap radius in pitch units

export function boardBounds(b: Pick<Board, 'x' | 'y' | 'topRail' | 'bottomRail' | 'kind' | 'rotation'>): BoardBounds {
  if (b.kind === 'rail') {
    const w = b.rotation === 90 ? RAIL_H : BOARD_W
    const h = b.rotation === 90 ? BOARD_W : RAIL_H
    return { left: b.x, right: b.x + w, top: b.y, bottom: b.y + h }
  }
  return {
    left: b.x,
    right: b.x + BOARD_W,
    top: b.y + (b.topRail ? 0 : RAIL_H),
    bottom: b.y + BOARD_H - (b.bottomRail ? 0 : RAIL_H),
  }
}

export function onRail(p: Pt, b: Board, side: RailSide): boolean {
  if (b.kind === 'rail') return false
  if (p.x < b.x || p.x > b.x + BOARD_W) return false
  if (side === 'top') return b.topRail && p.y >= b.y && p.y < b.y + RAIL_H
  return b.bottomRail && p.y > b.y + BOARD_H - RAIL_H && p.y <= b.y + BOARD_H
}

// Snap a board-local point to the hole under it, or null if none.
function localHoleAt(p: Pt, shape: BoardShape): Pt | null {
  if (shape.kind === 'rail') {
    if (shape.rotation === 90) {
      const x = [1.5, 2.5].find((rx) => Math.abs(p.x - rx) < 0.5)
      if (x === undefined) return null
      const y = Math.round(p.y)
      return RAIL_X.includes(y) ? { x, y } : null
    }
    const y = [1.5, 2.5].find((ry) => Math.abs(p.y - ry) < 0.5)
    if (y === undefined) return null
    const x = Math.round(p.x)
    return RAIL_X.includes(x) ? { x, y } : null
  }
  const railYs = [...(shape.topRail ? TOP_RAILS : []), ...(shape.bottomRail ? BOTTOM_RAILS : [])].map((r) => r.y)
  const y = [...TERM_Y, ...railYs].find((y) => Math.abs(p.y - y) < 0.5)
  if (y === undefined) return null
  const x = Math.round(p.x)
  const ok = TERM_Y.includes(y) ? x >= colX(0) && x <= colX(COLS - 1) : RAIL_X.includes(x)
  return ok ? { x, y } : null
}

export function onBoard(p: Pt, b: Board): boolean {
  const r = boardBounds(b)
  return p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom
}

export function boardAt(p: Pt, boards: Board[]): Board | undefined {
  for (let i = boards.length - 1; i >= 0; i--) {
    if (onBoard(p, boards[i])) return boards[i]
  }
  return undefined
}

// Snap a world point to the hole under it across all boards, returning world coordinates + boardId.
export function holeAt(p: Pt, boards: Board[]): HoleHit | null {
  for (let i = boards.length - 1; i >= 0; i--) {
    const b = boards[i]
    if (!onBoard(p, b)) continue
    const h = localHoleAt({ x: p.x - b.x, y: p.y - b.y }, b)
    if (h) {
      return {
        x: b.x + h.x,
        y: b.y + h.y,
        boardId: b.id,
        localX: h.x,
        localY: h.y,
        key: holeKey(b.id, h.x, h.y),
      }
    }
  }
  return null
}

export function boardsOverlap(
  candidate: Pick<Board, 'x' | 'y' | 'topRail' | 'bottomRail' | 'kind' | 'rotation'>,
  boards: Board[],
  ignoreId?: string,
): boolean {
  const a = boardBounds(candidate)
  return boards.some((b) => {
    if (b.id === ignoreId) return false
    const r = boardBounds(b)
    return a.left < r.right && a.right > r.left && a.top < r.bottom && a.bottom > r.top
  })
}

/**
 * Magnetically snap a board or standalone rail strip to any of the 4 active edges of other boards.
 */
export function snapBoard(
  raw: Pt,
  shape: BoardShape,
  boards: Board[],
  ignoreId?: string,
): { pos: Pt; guides: SnapGuide[] } {
  let x = Math.round(raw.x)
  let y = Math.round(raw.y)
  const zeroBounds = boardBounds({ x: 0, y: 0, ...shape })
  const topOff = zeroBounds.top
  const botOff = zeroBounds.bottom
  const w = zeroBounds.right - zeroBounds.left
  const others = boards.filter((b) => b.id !== ignoreId)

  let bestDx = SNAP_DIST + 1
  let snapX = x
  let xAlignedY: number | null = null

  let bestDy = SNAP_DIST + 1
  let snapY = y
  let yAlignedX: number | null = null

  for (const b of others) {
    const ob = boardBounds(b)

    // Vertical stacking (top / bottom edges) when horizontally near
    const horizNear = x < ob.right + SNAP_DIST && x + w > ob.left - SNAP_DIST
    if (horizNear) {
      for (const targetY of [ob.bottom - topOff, ob.top - botOff]) {
        const d = Math.abs(y - targetY)
        if (d < bestDy) {
          bestDy = d
          snapY = targetY
          yAlignedX = Math.abs(x - ob.left) <= SNAP_DIST ? ob.left : Math.abs(x + w - ob.right) <= SNAP_DIST ? ob.right - w : null
        }
      }
    }

    // Horizontal snapping (left / right edges) when vertically near
    const vertNear = y + topOff < ob.bottom + SNAP_DIST && y + botOff > ob.top - SNAP_DIST
    if (vertNear) {
      for (const targetX of [ob.right, ob.left - w]) {
        const d = Math.abs(x - targetX)
        if (d < bestDx) {
          bestDx = d
          snapX = targetX
          xAlignedY =
            Math.abs(y + topOff - ob.top) <= SNAP_DIST
              ? ob.top - topOff
              : Math.abs(y + botOff - ob.bottom) <= SNAP_DIST
                ? ob.bottom - botOff
                : null
        }
      }
    }
  }

  const snappedX = bestDx <= SNAP_DIST
  const snappedY = bestDy <= SNAP_DIST
  if (snappedX) x = snapX
  if (snappedY) y = snapY
  if (snappedY && !snappedX && yAlignedX !== null) x = yAlignedX
  if (snappedX && !snappedY && xAlignedY !== null) y = xAlignedY

  // Collect visual snap guides for every touching edge after snapping
  const me = boardBounds({ x, y, ...shape })
  const guides: SnapGuide[] = []
  for (const b of others) {
    const ob = boardBounds(b)
    const xOverlapStart = Math.max(me.left, ob.left)
    const xOverlapEnd = Math.min(me.right, ob.right)
    if (xOverlapEnd > xOverlapStart) {
      if (me.top === ob.bottom) guides.push({ x1: xOverlapStart, y1: me.top, x2: xOverlapEnd, y2: me.top })
      if (me.bottom === ob.top) guides.push({ x1: xOverlapStart, y1: ob.top, x2: xOverlapEnd, y2: ob.top })
    }
    const yOverlapStart = Math.max(me.top, ob.top)
    const yOverlapEnd = Math.min(me.bottom, ob.bottom)
    if (yOverlapEnd > yOverlapStart) {
      if (me.left === ob.right) guides.push({ x1: me.left, y1: yOverlapStart, x2: me.left, y2: yOverlapEnd })
      if (me.right === ob.left) guides.push({ x1: ob.left, y1: yOverlapStart, x2: ob.left, y2: yOverlapEnd })
    }
  }

  return { pos: { x, y }, guides }
}

/** Pick the first free snapped position adjacent to `b`, preserving `b`'s shape & rotation. */
export function adjacentSlot(b: Board, boards: Board[]): Pt {
  const ob = boardBounds(b)
  const zb = boardBounds({ x: 0, y: 0, topRail: b.topRail, bottomRail: b.bottomRail, kind: b.kind, rotation: b.rotation })
  const w = zb.right - zb.left
  const h = zb.bottom - zb.top
  const candidates: Pt[] =
    b.kind === 'rail' && b.rotation === 90
      ? [
          { x: ob.right, y: b.y },
          { x: ob.left - w, y: b.y },
          { x: b.x, y: ob.bottom - zb.top },
          { x: b.x, y: ob.top - zb.bottom },
        ]
      : [
          { x: b.x, y: ob.bottom - zb.top },
          { x: ob.right, y: b.y },
          { x: b.x, y: ob.top - zb.bottom },
          { x: ob.left - w, y: b.y },
        ]
  const shape = { topRail: b.topRail, bottomRail: b.bottomRail, kind: b.kind, rotation: b.rotation }
  for (const c of candidates) {
    if (!boardsOverlap({ ...c, ...shape }, boards)) return c
  }
  let x = ob.right
  let y = ob.bottom - zb.top + h
  if (b.kind === 'rail' && b.rotation === 90) {
    while (boardsOverlap({ x, y: b.y, ...shape }, boards)) x += w
    return { x, y: b.y }
  }
  while (boardsOverlap({ x: b.x, y, ...shape }, boards)) y += h
  return { x: b.x, y }
}

const HOLE = 0.52
const hole = (x: number, y: number, key: string) => (
  <rect key={key} x={x - HOLE / 2} y={y - HOLE / 2} width={HOLE} height={HOLE} rx={0.1} fill="#2a2925" />
)

const label = { fontSize: 0.55, fill: '#9a9384', fontFamily: 'ui-monospace, monospace', textAnchor: 'middle' as const }

function railStripe(y: number, color: string) {
  return <line x1={3} x2={63} y1={y} y2={y} stroke={color} strokeWidth={0.12} strokeLinecap="round" />
}

// Static geometry pieces: built once, reused across all boards and pan/zoom renders.
const TOP_RAIL_GEO = (
  <g>
    <line x1={0.8} x2={BOARD_W - 0.8} y1={RAIL_H} y2={RAIL_H} stroke="#e0dacd" strokeWidth={0.1} />
    {railStripe(0.75, '#3d6fd1')}
    {railStripe(3.25, '#d9473f')}
    {TOP_RAILS.map(({ y, sign }) => (
      <g key={y}>
        <text {...label} x={1.6} y={y + 0.2} fill={sign === '+' ? '#d9473f' : '#3d6fd1'}>{sign}</text>
        <text {...label} x={64.4} y={y + 0.2} fill={sign === '+' ? '#d9473f' : '#3d6fd1'}>{sign}</text>
        {RAIL_X.map((x) => hole(x, y, `${y}-${x}`))}
      </g>
    ))}
  </g>
)

const BOTTOM_RAIL_GEO = (
  <g>
    <line x1={0.8} x2={BOARD_W - 0.8} y1={BOARD_H - RAIL_H} y2={BOARD_H - RAIL_H} stroke="#e0dacd" strokeWidth={0.1} />
    {railStripe(18.75, '#3d6fd1')}
    {railStripe(21.25, '#d9473f')}
    {BOTTOM_RAILS.map(({ y, sign }) => (
      <g key={y}>
        <text {...label} x={1.6} y={y + 0.2} fill={sign === '+' ? '#d9473f' : '#3d6fd1'}>{sign}</text>
        <text {...label} x={64.4} y={y + 0.2} fill={sign === '+' ? '#d9473f' : '#3d6fd1'}>{sign}</text>
        {RAIL_X.map((x) => hole(x, y, `${y}-${x}`))}
      </g>
    ))}
  </g>
)

const CENTER_GEO = (
  <g>
    {/* Center ravine */}
    <rect x={0.8} y={10.1} width={BOARD_W - 1.6} height={0.8} rx={0.3} fill="#d9d3c4" />

    {/* Terminal strips: left reads a→j top-to-bottom, right reads a→j bottom-to-top (like real reversible breadboards) */}
    {Array.from({ length: 10 }, (_, r) => (
      <g key={r}>
        <text {...label} x={0.9} y={rowY(r) + 0.2}>{ROWS[r]}</text>
        <text {...label} x={65.1} y={rowY(r) + 0.2}>{ROWS[9 - r]}</text>
        {Array.from({ length: COLS }, (_, c) => hole(colX(c), rowY(r), `${r}-${c}`))}
      </g>
    ))}

    {/* Column numbers: top counts 1..60 left→right, bottom counts 1..60 right→left */}
    {Array.from({ length: COLS }, (_, c) => {
      const topNum = c + 1
      const botNum = COLS - c
      return (
        <g key={c}>
          {(topNum === 1 || topNum % 5 === 0) && (
            <text {...label} x={colX(c)} y={4.5}>{topNum}</text>
          )}
          {(botNum === 1 || botNum % 5 === 0) && (
            <text {...label} x={colX(c)} y={17.05}>{botNum}</text>
          )}
        </g>
      )
    })}
  </g>
)

const STANDALONE_RAIL_GEO = (
  <g>
    {railStripe(0.75, '#3d6fd1')}
    {railStripe(3.25, '#d9473f')}
    {TOP_RAILS.map(({ y, sign }) => (
      <g key={y}>
        <text {...label} x={1.6} y={y + 0.2} fill={sign === '+' ? '#d9473f' : '#3d6fd1'}>{sign}</text>
        <text {...label} x={64.4} y={y + 0.2} fill={sign === '+' ? '#d9473f' : '#3d6fd1'}>{sign}</text>
        {RAIL_X.map((x) => hole(x, y, `sr-${y}-${x}`))}
      </g>
    ))}
  </g>
)

export function Breadboard({
  topRail = true,
  bottomRail = true,
  kind = 'breadboard',
  rotation = 0,
}: Partial<BoardShape>) {
  if (kind === 'rail') {
    const inner = (
      <g>
        <rect x={-0.08} y={0.18} width={BOARD_W + 0.16} height={RAIL_H + 0.22} rx={0.55} fill="#000" opacity={0.25} />
        <rect x={0} y={0} width={BOARD_W} height={RAIL_H} rx={0.45} fill="#f6f3eb" stroke="#ded8c9" strokeWidth={0.1} />
        {STANDALONE_RAIL_GEO}
      </g>
    )
    return rotation === 90 ? <g transform={`translate(${RAIL_H} 0) rotate(90)`}>{inner}</g> : inner
  }

  const top = topRail ? 0 : RAIL_H
  const height = BOARD_H - (topRail ? 0 : RAIL_H) - (bottomRail ? 0 : RAIL_H)
  return (
    <g>
      <defs>
        <linearGradient id="body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbf9f4" />
          <stop offset="1" stopColor="#ebe6da" />
        </linearGradient>
      </defs>

      {/* Fake drop shadow: stacked translucent rects (an SVG blur filter re-renders the whole board every zoom frame) */}
      <rect x={-0.1} y={top + 0.2} width={BOARD_W + 0.2} height={height + 0.3} rx={0.7} fill="#000" opacity={0.25} />
      <rect x={0} y={top + 0.35} width={BOARD_W} height={height} rx={0.6} fill="#000" opacity={0.3} />
      <rect x={0} y={top} width={BOARD_W} height={height} rx={0.5} fill="url(#body)" />

      {topRail && TOP_RAIL_GEO}
      {CENTER_GEO}
      {bottomRail && BOTTOM_RAIL_GEO}
    </g>
  )
}
