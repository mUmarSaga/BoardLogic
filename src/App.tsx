import { useEffect, useRef, useState } from 'react'
import {
  Breadboard,
  BOARD_W,
  BOARD_H,
  RAIL_H,
  adjacentSlot,
  boardAt,
  boardBounds,
  boardsOverlap,
  holeAt,
  onBoard,
  onRail,
  snapBoard,
  type Board,
  type Pt,
  type RailSide,
  type SnapGuide,
} from './ui/Breadboard'
import { RAVINE_Y, type DipPart } from './parts/DipPart'
import { DipSwitch } from './parts/DipSwitch'
import { DipIC } from './parts/DipIC'
import { listICDefs } from './ics'

// Camera: screen = world * k + (x, y). World units are breadboard pitches (0.1").
type View = { x: number; y: number; k: number }
type Wire = { pts: Pt[]; color: string } // hole, bend…, hole

type RemoveTarget =
  | { kind: 'part'; part: DipPart }
  | { kind: 'wire'; index: number }
  | { kind: 'rail'; boardId: string; side: RailSide }

type BoardDrag = {
  boardId: string
  startClient: Pt
  offset: Pt
  dragging: boolean
  origBoard: Board
  origParts: { part: DipPart; x: number; y: number }[]
  origWires: Wire[]
  valid: boolean
  guides: SnapGuide[]
}

const WIRE_COLORS = ['#e53935', '#212121', '#1e63d6', '#fdd835', '#43a047', '#fb8c00', '#f5f5f5', '#8e24aa']

let boardSeq = 1
const nextBoardId = () => `b${++boardSeq}`
const makeBoard = (x: number, y: number, id = nextBoardId()): Board => ({ id, x, y, topRail: true, bottomRail: true })

const fit = (boards: Board[]): View => {
  if (!boards.length) {
    const k = Math.min(innerWidth / BOARD_W, innerHeight / BOARD_H) * 0.85
    return { k, x: (innerWidth - BOARD_W * k) / 2, y: (innerHeight - BOARD_H * k) / 2 }
  }
  const boxes = boards.map(boardBounds)
  const minX = Math.min(...boxes.map((r) => r.left))
  const minY = Math.min(...boxes.map((r) => r.top))
  const maxX = Math.max(...boxes.map((r) => r.right))
  const maxY = Math.max(...boxes.map((r) => r.bottom))
  const w = maxX - minX
  const h = maxY - minY
  const k = Math.min(innerWidth / w, innerHeight / h) * 0.85
  return { k, x: (innerWidth - w * k) / 2 - minX * k, y: (innerHeight - h * k) / 2 - minY * k }
}

const same = (p: Pt, q: Pt) => p.x === q.x && p.y === q.y
// Bend points: lock the new segment to horizontal/vertical and snap to a half-pitch grid (lets wires run between holes).
const half = (v: number) => Math.round(v * 2) / 2
const orth = (from: Pt, p: Pt): Pt =>
  Math.abs(p.x - from.x) >= Math.abs(p.y - from.y) ? { x: half(p.x), y: from.y } : { x: from.x, y: half(p.y) }

const round = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const

// 22 AWG solid-core look: thick insulation that stops short of each hole, leaving a stripped silver lead.
const STRIP = 0.4
const toward = (p: Pt, q: Pt, d: number): Pt => {
  const len = Math.hypot(q.x - p.x, q.y - p.y) || 1
  const t = Math.min(d, len / 2) / len
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }
}

/** Shift internal wires rigidly with a moving board, and keep cross-board wires attached at their moving end. */
function shiftWiresForBoard(origWires: Wire[], origBoard: Board, dx: number, dy: number): Wire[] {
  return origWires.map((w) => {
    const lastIdx = w.pts.length - 1
    const startOn = onBoard(w.pts[0], origBoard)
    const endOn = onBoard(w.pts[lastIdx], origBoard)
    if (!startOn && !endOn) return w
    if (startOn && endOn) {
      return { ...w, pts: w.pts.map((pt) => ({ x: pt.x + dx, y: pt.y + dy })) }
    }
    const pts = w.pts.map((pt) => ({ ...pt }))
    if (startOn) {
      if (pts.length >= 3) {
        if (pts[0].y === pts[1].y) pts[1].y += dy
        else if (pts[0].x === pts[1].x) pts[1].x += dx
      }
      pts[0] = { x: pts[0].x + dx, y: pts[0].y + dy }
    } else {
      if (pts.length >= 3) {
        if (pts[lastIdx].y === pts[lastIdx - 1].y) pts[lastIdx - 1].y += dy
        else if (pts[lastIdx].x === pts[lastIdx - 1].x) pts[lastIdx - 1].x += dx
      }
      pts[lastIdx] = { x: pts[lastIdx].x + dx, y: pts[lastIdx].y + dy }
    }
    return { ...w, pts }
  })
}

function WireView({
  pts,
  color,
  ghost,
  removing,
  highlighted,
  onHover,
  onDelete,
}: Wire & {
  ghost?: boolean
  removing?: boolean
  highlighted?: boolean
  onHover?: (over: boolean) => void
  onDelete?: () => void
}) {
  const n = pts.length
  const [a, b] = [toward(pts[0], pts[1], STRIP), toward(pts[n - 1], pts[n - 2], STRIP)]
  const line = [a, ...pts.slice(1, -1), b].map((p) => `${p.x},${p.y}`).join(' ')
  const full = pts.map((p) => `${p.x},${p.y}`).join(' ')
  const lead = (p: Pt, q: Pt) => <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#c9cdd2" strokeWidth={0.2} strokeLinecap="round" />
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
      {highlighted && <polyline points={full} stroke="#ef4444" strokeOpacity={0.75} strokeWidth={1.05} {...round} />}
      <polyline points={line} transform="translate(0.08 0.18)" stroke="#000" strokeOpacity={0.35} strokeWidth={0.5} {...round} />
      {lead(pts[0], a)}
      {lead(pts[n - 1], b)}
      <polyline points={line} stroke={highlighted ? '#ef4444' : '#0009'} strokeWidth={0.56} {...round} />
      <polyline points={line} stroke={color} strokeWidth={0.48} {...round} />
      <polyline points={line} transform="translate(-0.06 -0.08)" stroke="#fff" strokeOpacity={0.22} strokeWidth={0.1} {...round} />
      {removing && <polyline points={full} stroke="transparent" strokeWidth={1.15} {...round} />}
    </g>
  )
}

export default function App() {
  const ref = useRef<HTMLDivElement>(null)
  const [boards, setBoards] = useState<Board[]>(() => [makeBoard(0, 0, 'b1')])
  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(null)
  const [placingBoard, setPlacingBoard] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [removeHover, setRemoveHover] = useState<RemoveTarget | null>(null)
  const [view, setView] = useState<View>(() => fit([makeBoard(0, 0, 'b1')]))
  const [wires, setWires] = useState<Wire[]>([])
  const [tool, setTool] = useState<string | null>(null) // selected wire color
  const [path, setPath] = useState<Pt[]>([]) // wire being placed: start hole + bends so far
  const [mouse, setMouse] = useState<Pt>({ x: 0, y: 0 }) // cursor in world units
  const [parts, setParts] = useState<DipPart[]>([])
  // Part following the cursor, waiting to be dropped. from = where it was picked up from (Esc puts it back).
  const [held, setHeld] = useState<{ part: DipPart; from?: Pt } | null>(null)
  const [dragVisual, setDragVisual] = useState<{ boardId: string; valid: boolean; guides: SnapGuide[] } | null>(null)

  const pan = useRef<{ x: number; y: number } | null>(null)
  const boardDrag = useRef<BoardDrag | null>(null)
  const spaceDown = useRef(false)

  // React registers wheel listeners as passive, so preventDefault needs a native listener.
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement | null)?.closest('[data-sidebar]')) return
      e.preventDefault()
      setView((v) => {
        if (!e.ctrlKey) return { ...v, x: v.x - e.deltaX, y: v.y - e.deltaY } // two-finger scroll = pan
        const k = Math.min(200, Math.max(2, v.k * Math.exp(-e.deltaY * 0.01))) // pinch / ctrl+wheel = zoom at cursor
        return { k, x: e.clientX - ((e.clientX - v.x) * k) / v.k, y: e.clientY - ((e.clientY - v.y) * k) / v.k }
      })
    }
    const el = ref.current!
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const restoreBoardDrag = (drag: BoardDrag) => {
    setBoards((bs) => bs.map((b) => (b.id === drag.boardId ? drag.origBoard : b)))
    for (const op of drag.origParts) {
      op.part.x = op.x
      op.part.y = op.y
    }
    setParts((ps) => [...ps])
    setWires(drag.origWires)
  }

  // Esc: cancel board placement/drag, exit remove tool, drop held part, drop half-placed wire, or put wire tool away.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') { spaceDown.current = true; return }
      if (e.key === 'x' || e.key === 'X') {
        if (!boardDrag.current && !held) {
          setRemoving((r) => !r)
          setRemoveHover(null)
          setTool(null)
          setPath([])
          setPlacingBoard(false)
        }
        return
      }
      if (e.key === 'Escape') {
        if (boardDrag.current) {
          restoreBoardDrag(boardDrag.current)
          boardDrag.current = null
          setDragVisual(null)
          return
        }
        if (placingBoard) { setPlacingBoard(false); return }
        if (removing) { setRemoving(false); setRemoveHover(null); return }
        if (held) {
          if (held.from) {
            held.part.x = held.from.x
            held.part.y = held.from.y
            setParts((ps) => [...ps, held.part])
          }
          setHeld(null)
          return
        }
        if (path.length) setPath([])
        else if (tool) setTool(null)
        else setSelectedBoardId(null)
      }
      if (e.key === 'Backspace' && path.length > 1) setPath(path.slice(0, -1))
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDown.current = false
    }
    addEventListener('keydown', onKeyDown)
    addEventListener('keyup', onKeyUp)
    return () => {
      removeEventListener('keydown', onKeyDown)
      removeEventListener('keyup', onKeyUp)
    }
  }, [path, held, placingBoard, removing, tool])

  const toWorld = (e: React.PointerEvent): Pt => ({ x: (e.clientX - view.x) / view.k, y: (e.clientY - view.y) / view.k })
  const last = path[path.length - 1]
  // Next point: with a wire in progress it's locked to 90° from the last point, otherwise the hole under the cursor.
  const next = last ? orth(last, mouse) : mouse
  const hole = holeAt(next, boards)
  const hover = tool && hole && same(hole, next) ? hole : null
  // A breadboard hole takes exactly one lead: a wire end or a part pin.
  const free = (p: Pt) =>
    !wires.some((w) => same(w.pts[0], p) || same(w.pts[w.pts.length - 1], p)) &&
    !parts.some((part) => part.pins().some((q) => same(q, p)))
  const fits = (part: DipPart) =>
    part.pins().every((p) => {
      const h = holeAt(p, boards)
      return h !== null && same(h, p) && free(p)
    })
  const refresh = () => setParts((ps) => [...ps]) // parts mutate themselves (toggles); re-render

  const removeRail = (boardId: string, side: RailSide) => {
    const target = boards.find((b) => b.id === boardId)
    if (!target) return
    setBoards((bs) =>
      bs.map((b) =>
        b.id === boardId ? { ...b, topRail: side === 'top' ? false : b.topRail, bottomRail: side === 'bottom' ? false : b.bottomRail } : b,
      ),
    )
    setWires((ws) => ws.filter((w) => !onRail(w.pts[0], target, side) && !onRail(w.pts[w.pts.length - 1], target, side)))
    setRemoveHover(null)
  }

  const restoreRail = (boardId: string, side: RailSide) => {
    const target = boards.find((b) => b.id === boardId)
    if (!target) return
    const nextBoard: Board = {
      ...target,
      topRail: side === 'top' ? true : target.topRail,
      bottomRail: side === 'bottom' ? true : target.bottomRail,
    }
    if (boardsOverlap(nextBoard, boards, boardId)) return
    setBoards((bs) => bs.map((b) => (b.id === boardId ? nextBoard : b)))
  }

  const duplicateBoard = (id: string) => {
    const src = boards.find((b) => b.id === id)
    if (!src) return
    const slot = adjacentSlot(src, boards)
    const dx = slot.x - src.x
    const dy = slot.y - src.y
    const copy: Board = { id: nextBoardId(), x: slot.x, y: slot.y, topRail: src.topRail, bottomRail: src.bottomRail }
    const clonedParts = parts
      .filter((p) => onBoard({ x: p.x, y: p.y }, src))
      .map((p) => {
        const c = p.clone()
        c.x += dx
        c.y += dy
        return c
      })
    const clonedWires = wires
      .filter((w) => onBoard(w.pts[0], src) && onBoard(w.pts[w.pts.length - 1], src))
      .map((w) => ({ color: w.color, pts: w.pts.map((pt) => ({ x: pt.x + dx, y: pt.y + dy })) }))
    setBoards((bs) => [...bs, copy])
    if (clonedParts.length) setParts((ps) => [...ps, ...clonedParts])
    if (clonedWires.length) setWires((ws) => [...ws, ...clonedWires])
    setSelectedBoardId(copy.id)
  }

  const deleteBoard = (id: string) => {
    const target = boards.find((b) => b.id === id)
    if (!target) return
    setBoards((bs) => bs.filter((b) => b.id !== id))
    setParts((ps) => ps.filter((p) => !onBoard({ x: p.x, y: p.y }, target)))
    setWires((ws) => ws.filter((w) => !onBoard(w.pts[0], target) && !onBoard(w.pts[w.pts.length - 1], target)))
    if (selectedBoardId === id) setSelectedBoardId(null)
  }

  const selectedBoard = boards.find((b) => b.id === selectedBoardId) ?? null
  const canRestoreTop = selectedBoard ? !selectedBoard.topRail && !boardsOverlap({ ...selectedBoard, topRail: true }, boards, selectedBoard.id) : false
  const canRestoreBottom = selectedBoard
    ? !selectedBoard.bottomRail && !boardsOverlap({ ...selectedBoard, bottomRail: true }, boards, selectedBoard.id)
    : false

  // Ghost preview when spawning a new breadboard
  const placedShape = { topRail: true, bottomRail: true }
  const placedSnap = placingBoard
    ? snapBoard({ x: mouse.x - BOARD_W / 2, y: mouse.y - BOARD_H / 2 }, placedShape, boards)
    : null
  const placedValid = placedSnap ? !boardsOverlap({ ...placedSnap.pos, ...placedShape }, boards) : false

  const drawPart = (part: DipPart, i: number) => {
    const highlighted = removing && removeHover?.kind === 'part' && removeHover.part === part
    return (
      <g
        key={i}
        transform={`translate(${part.x} ${part.y})`}
        className={removing ? 'cursor-pointer' : 'cursor-grab'}
        pointerEvents={tool || held || placingBoard ? 'none' : undefined}
        onPointerEnter={removing ? () => setRemoveHover({ kind: 'part', part }) : undefined}
        onPointerLeave={
          removing
            ? () => setRemoveHover((h) => (h?.kind === 'part' && h.part === part ? null : h))
            : undefined
        }
        onPointerDown={(e) => {
          if (e.button !== 0 || spaceDown.current) return
          e.stopPropagation()
          if (removing) {
            setParts((ps) => ps.filter((q) => q !== part))
            setRemoveHover(null)
            return
          }
          setParts((ps) => ps.filter((q) => q !== part))
          setHeld({ part, from: { x: part.x, y: part.y } })
        }}
        onContextMenu={(e) => { e.preventDefault(); setParts((ps) => ps.filter((q) => q !== part)) }}
      >
        <g pointerEvents={removing ? 'none' : undefined}>{part.body(refresh)}</g>
        {removing && (
          <rect
            x={-0.55}
            y={-3.5}
            width={part.pinsPerSide + 0.1}
            height={4.0}
            rx={0.22}
            fill={highlighted ? '#ef4444' : 'transparent'}
            fillOpacity={highlighted ? 0.28 : 0}
            stroke={highlighted ? '#ef4444' : 'none'}
            strokeWidth={0.2}
          />
        )}
      </g>
    )
  }

  const finish = (end: Pt) => {
    if (!tool || !path.length || same(path[0], end) || !free(end)) return
    setWires((ws) => [...ws, { pts: [...path, end], color: tool }])
    setPath([])
  }

  const activeGuides: SnapGuide[] = dragVisual?.guides ?? (placingBoard && placedValid ? placedSnap?.guides ?? [] : [])
  const grid = view.k < 8 ? view.k * 10 : view.k // one dot per pitch, coarser when zoomed out
  const fitBase = fit(boards).k || 1

  return (
    <div
      ref={ref}
      className={`h-full w-full touch-none select-none bg-[#16181d] ${
        tool || placingBoard || removing ? 'cursor-crosshair' : 'active:cursor-grabbing'
      }`}
      style={{
        backgroundImage: 'radial-gradient(circle, #2c3039 1.2px, transparent 1.2px)',
        backgroundSize: `${grid}px ${grid}px`,
        backgroundPosition: `${view.x}px ${view.y}px`,
      }}
      onPointerDown={(e) => {
        // Middle-click or Space+click always pans
        if (e.button === 1 || (e.button === 0 && spaceDown.current)) {
          e.preventDefault()
          e.currentTarget.setPointerCapture(e.pointerId)
          pan.current = { x: e.clientX, y: e.clientY }
          return
        }
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)

        if (removing) {
          // Clicking non-removable space in remove mode still lets you pan the canvas.
          pan.current = { x: e.clientX, y: e.clientY }
          return
        }
        if (placingBoard && placedSnap) {
          if (placedValid) {
            const added = makeBoard(placedSnap.pos.x, placedSnap.pos.y)
            setBoards((bs) => [...bs, added])
            setSelectedBoardId(added.id)
            setPlacingBoard(false)
          }
          return
        }
        if (held) {
          if (fits(held.part)) { setParts((ps) => [...ps, held.part]); setHeld(null) }
          return
        }

        const p = toWorld(e)
        if (tool) {
          const h = holeAt(p, boards)
          if (last) {
            // Every click adds a 90° bend (over holes too). Clicking the last point again plugs it into that hole.
            const q = orth(last, p)
            if (!same(q, last)) setPath([...path, q])
            else if (path.length > 1 && same(holeAt(last, boards) ?? p, last) && free(last)) {
              setWires((ws) => [...ws, { pts: path, color: tool }])
              setPath([])
            }
          } else if (h && free(h)) setPath([h])
          else pan.current = { x: e.clientX, y: e.clientY }
          return
        }

        // No active tool: clicking a board selects & prepares to drag it; clicking empty space pans.
        const hitBoard = boardAt(p, boards)
        if (hitBoard) {
          setSelectedBoardId(hitBoard.id)
          boardDrag.current = {
            boardId: hitBoard.id,
            startClient: { x: e.clientX, y: e.clientY },
            offset: { x: p.x - hitBoard.x, y: p.y - hitBoard.y },
            dragging: false,
            origBoard: { ...hitBoard },
            origParts: parts
              .filter((pt) => onBoard({ x: pt.x, y: pt.y }, hitBoard))
              .map((part) => ({ part, x: part.x, y: part.y })),
            origWires: wires,
            valid: true,
            guides: [],
          }
        } else {
          setSelectedBoardId(null)
          pan.current = { x: e.clientX, y: e.clientY }
        }
      }}
      onPointerMove={(e) => {
        const w = toWorld(e)
        setMouse(w)

        if (held) {
          const b = boardAt(w, boards)
          held.part.x = Math.round(w.x - (held.part.pinsPerSide - 1) / 2)
          held.part.y = b ? b.y + RAVINE_Y : Math.round(w.y)
        }

        const drag = boardDrag.current
        if (drag) {
          if (!drag.dragging) {
            if (Math.hypot(e.clientX - drag.startClient.x, e.clientY - drag.startClient.y) < 4) return
            drag.dragging = true
          }
          const raw = { x: w.x - drag.offset.x, y: w.y - drag.offset.y }
          const shape = { topRail: drag.origBoard.topRail, bottomRail: drag.origBoard.bottomRail }
          const { pos, guides } = snapBoard(raw, shape, boards, drag.boardId)
          const valid = !boardsOverlap({ ...pos, ...shape }, boards, drag.boardId)
          const dx = pos.x - drag.origBoard.x
          const dy = pos.y - drag.origBoard.y
          drag.valid = valid
          drag.guides = valid ? guides : []

          setBoards((bs) => bs.map((b) => (b.id === drag.boardId ? { ...b, x: pos.x, y: pos.y } : b)))
          for (const op of drag.origParts) {
            op.part.x = op.x + dx
            op.part.y = op.y + dy
          }
          setParts((ps) => [...ps])
          setWires(shiftWiresForBoard(drag.origWires, drag.origBoard, dx, dy))
          setDragVisual({ boardId: drag.boardId, valid, guides: drag.guides })
          return
        }

        const p = pan.current
        if (!p) return
        setView((v) => ({ ...v, x: v.x + e.clientX - p.x, y: v.y + e.clientY - p.y }))
        pan.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerUp={(e) => {
        pan.current = null
        const drag = boardDrag.current
        if (drag) {
          if (drag.dragging && !drag.valid) restoreBoardDrag(drag)
          boardDrag.current = null
          setDragVisual(null)
          return
        }
        // Moving an existing part is a drag: drop on release (a plain click just puts it back where it was).
        if (held?.from && fits(held.part)) { setParts((ps) => [...ps, held.part]); setHeld(null); return }
        const h = holeAt(toWorld(e), boards)
        if (h && path.length === 1 && !same(h, path[0])) finish(h) // end of a drag
      }}
    >
      <svg className="h-full w-full">
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          {boards.map((b) => {
            const isSelected = !removing && selectedBoardId === b.id
            const isDragging = dragVisual?.boardId === b.id
            const invalid = isDragging && !dragVisual.valid
            const top = b.topRail ? 0 : RAIL_H
            const height = BOARD_H - (b.topRail ? 0 : RAIL_H) - (b.bottomRail ? 0 : RAIL_H)
            const topHover = removing && removeHover?.kind === 'rail' && removeHover.boardId === b.id && removeHover.side === 'top'
            const botHover = removing && removeHover?.kind === 'rail' && removeHover.boardId === b.id && removeHover.side === 'bottom'
            return (
              <g
                key={b.id}
                transform={`translate(${b.x} ${b.y})`}
                className={!tool && !held && !placingBoard && !removing ? 'cursor-grab' : undefined}
                opacity={invalid ? 0.55 : 1}
              >
                <Breadboard topRail={b.topRail} bottomRail={b.bottomRail} />
                {(isSelected || invalid) && (
                  <rect
                    x={-0.15}
                    y={top - 0.15}
                    width={BOARD_W + 0.3}
                    height={height + 0.3}
                    rx={0.65}
                    fill={invalid ? '#ef4444' : 'none'}
                    fillOpacity={invalid ? 0.18 : 0}
                    stroke={invalid ? '#ef4444' : '#38bdf8'}
                    strokeWidth={0.22}
                    pointerEvents="none"
                  />
                )}
                {removing && b.topRail && (
                  <rect
                    x={0}
                    y={0}
                    width={BOARD_W}
                    height={RAIL_H}
                    rx={0.45}
                    className="cursor-pointer"
                    fill={topHover ? '#ef4444' : 'transparent'}
                    fillOpacity={topHover ? 0.26 : 0}
                    stroke={topHover ? '#ef4444' : 'none'}
                    strokeWidth={0.25}
                    onPointerEnter={() => setRemoveHover({ kind: 'rail', boardId: b.id, side: 'top' })}
                    onPointerLeave={() =>
                      setRemoveHover((h) => (h?.kind === 'rail' && h.boardId === b.id && h.side === 'top' ? null : h))
                    }
                    onPointerDown={(e) => {
                      if (e.button !== 0 || spaceDown.current) return
                      e.stopPropagation()
                      removeRail(b.id, 'top')
                    }}
                  />
                )}
                {removing && b.bottomRail && (
                  <rect
                    x={0}
                    y={BOARD_H - RAIL_H}
                    width={BOARD_W}
                    height={RAIL_H}
                    rx={0.45}
                    className="cursor-pointer"
                    fill={botHover ? '#ef4444' : 'transparent'}
                    fillOpacity={botHover ? 0.26 : 0}
                    stroke={botHover ? '#ef4444' : 'none'}
                    strokeWidth={0.25}
                    onPointerEnter={() => setRemoveHover({ kind: 'rail', boardId: b.id, side: 'bottom' })}
                    onPointerLeave={() =>
                      setRemoveHover((h) => (h?.kind === 'rail' && h.boardId === b.id && h.side === 'bottom' ? null : h))
                    }
                    onPointerDown={(e) => {
                      if (e.button !== 0 || spaceDown.current) return
                      e.stopPropagation()
                      removeRail(b.id, 'bottom')
                    }}
                  />
                )}
              </g>
            )
          })}

          {placingBoard && placedSnap && (
            <g transform={`translate(${placedSnap.pos.x} ${placedSnap.pos.y})`} opacity={placedValid ? 0.72 : 0.35} pointerEvents="none">
              <Breadboard />
              <rect
                x={-0.15}
                y={-0.15}
                width={BOARD_W + 0.3}
                height={BOARD_H + 0.3}
                rx={0.65}
                fill={placedValid ? 'none' : '#ef4444'}
                fillOpacity={placedValid ? 0 : 0.25}
                stroke={placedValid ? '#38bdf8' : '#ef4444'}
                strokeWidth={0.25}
                strokeDasharray="1 0.6"
              />
            </g>
          )}

          {wires.map((w, i) => (
            <WireView
              key={i}
              {...w}
              removing={removing}
              highlighted={removing && removeHover?.kind === 'wire' && removeHover.index === i}
              onHover={(over) =>
                setRemoveHover((h) =>
                  over ? { kind: 'wire', index: i } : h?.kind === 'wire' && h.index === i ? null : h,
                )
              }
              onDelete={() => {
                setWires((ws) => ws.filter((_, j) => j !== i))
                setRemoveHover(null)
              }}
            />
          ))}
          {parts.map(drawPart)}
          {held && <g opacity={fits(held.part) ? 0.75 : 0.3}>{drawPart(held.part, -1)}</g>}
          {hover && <circle cx={hover.x} cy={hover.y} r={0.45} fill="none" stroke={tool!} strokeWidth={0.12} pointerEvents="none" />}
          {last && tool && <WireView pts={[...path, next]} color={tool} ghost />}

          {/* Magnetic snap edge guides */}
          {activeGuides.map((g, i) => (
            <line
              key={i}
              x1={g.x1}
              y1={g.y1}
              x2={g.x2}
              y2={g.y2}
              stroke="#38bdf8"
              strokeWidth={0.35}
              strokeLinecap="round"
              pointerEvents="none"
            />
          ))}
        </g>
      </svg>

      <div className="pointer-events-none fixed left-4 top-4 font-semibold tracking-wide text-slate-200">
        BoardLogic
      </div>

     <div
     data-sidebar
     className="sidebar-scroll fixed left-4 top-14 flex max-h-[calc(100vh-4.5rem)] w-44 flex-col gap-3 overflow-y-auto overscroll-contain rounded-xl bg-black/40 p-3 text-xs text-slate-300 backdrop-blur"
     onPointerDown={(e) => e.stopPropagation()}
   >
        <div className="font-medium uppercase tracking-wider text-slate-400">Tools</div>
        <button
          className={`flex items-center justify-between rounded-md px-2 py-1 text-left ${
            removing ? 'bg-red-500/30 text-red-200 ring-1 ring-red-400/70' : 'bg-white/5 hover:bg-white/10'
          }`}
          onClick={() => {
            setRemoving((r) => !r)
            setRemoveHover(null)
            setTool(null)
            setPath([])
            setPlacingBoard(false)
            setHeld(null)
          }}
        >
          <span>{removing ? 'Removing…' : 'Remove'}</span>
          <span className="text-[10px] text-slate-400">X</span>
        </button>
        {removing && (
          <div className="leading-snug text-red-300/80">
            Hover &amp; click any IC, wire, or power rail strip to remove it. Esc exits.
          </div>
        )}

        <div className="mt-1 font-medium uppercase tracking-wider text-slate-400">Boards</div>
        <button
          className={`rounded-md px-2 py-1 text-left ${placingBoard ? 'bg-sky-500/30 text-sky-200 ring-1 ring-sky-400/60' : 'bg-white/5 hover:bg-white/10'}`}
          onClick={() => {
            setPlacingBoard((v) => !v)
            setRemoving(false)
            setRemoveHover(null)
            setTool(null)
            setPath([])
            setHeld(null)
          }}
        >
          {placingBoard ? 'Click to Snap…' : '+ Breadboard'}
        </button>
        {selectedBoard && (
          <div className="flex flex-col gap-1.5">
            <div className="flex gap-1.5">
              <button
                className="flex-1 rounded-md bg-white/5 px-2 py-1 text-center hover:bg-white/10"
                onClick={() => duplicateBoard(selectedBoard.id)}
              >
                Duplicate
              </button>
              <button
                className="rounded-md bg-red-500/15 px-2 py-1 text-red-300 hover:bg-red-500/25"
                onClick={() => deleteBoard(selectedBoard.id)}
              >
                Del
              </button>
            </div>
            {(!selectedBoard.topRail || !selectedBoard.bottomRail) && (
              <div className="flex gap-1.5">
                {!selectedBoard.topRail && (
                  <button
                    disabled={!canRestoreTop}
                    className="flex-1 rounded-md bg-white/5 px-1.5 py-1 text-center hover:bg-white/10 disabled:opacity-35"
                    onClick={() => restoreRail(selectedBoard.id, 'top')}
                  >
                    + Top Rail
                  </button>
                )}
                {!selectedBoard.bottomRail && (
                  <button
                    disabled={!canRestoreBottom}
                    className="flex-1 rounded-md bg-white/5 px-1.5 py-1 text-center hover:bg-white/10 disabled:opacity-35"
                    onClick={() => restoreRail(selectedBoard.id, 'bottom')}
                  >
                    + Bot Rail
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        <div className="leading-snug text-slate-500">
          Drag a board to snap edges. Space+drag pans.
        </div>

        <div className="mt-1 font-medium uppercase tracking-wider text-slate-400">Wires</div>
        <div className="grid grid-cols-4 gap-2">
          {WIRE_COLORS.map((c) => (
            <button
              key={c}
              title="Pick wire color"
              className={`h-5 w-5 rounded-full ring-offset-2 ring-offset-[#1d2026] ${tool === c ? 'ring-2 ring-slate-200' : 'hover:ring-1 hover:ring-slate-500'}`}
              style={{ background: c }}
              onClick={() => { setTool(tool === c ? null : c); setPath([]); setPlacingBoard(false); setRemoving(false); setRemoveHover(null) }}
            />
          ))}
        </div>
        <div className="leading-snug text-slate-500">
          {tool ? 'Click a hole to start, click anywhere to bend, double-click a hole to plug in. ⌫ undo bend, Esc stop.' : 'Pick a color.'}
        </div>

        <div className="mt-1 font-medium uppercase tracking-wider text-slate-400">Parts</div>
        {([1, 2, 4, 8] as const).map((n) => (
          <button
            key={n}
            className="rounded-md bg-white/5 px-2 py-1 text-left hover:bg-white/10"
            onClick={() => {
              const part = new DipSwitch(n)
              const b = boardAt(mouse, boards) ?? boards[0]
              part.x = Math.round(mouse.x - (n - 1) / 2)
              part.y = b ? b.y + RAVINE_Y : RAVINE_Y
              setHeld({ part }); setTool(null); setPath([]); setPlacingBoard(false); setRemoving(false); setRemoveHover(null)
            }}
          >
            DIP Switch ×{n}
          </button>
        ))}

        <div className="mt-1 font-medium uppercase tracking-wider text-slate-400">ICs</div>
        {listICDefs().map((def) => (
          <button
            key={def.id}
            title={def.name}
            className="flex items-center justify-between rounded-md bg-white/5 px-2 py-1 text-left hover:bg-white/10"
            onClick={() => {
              const part = new DipIC(def)
              const b = boardAt(mouse, boards) ?? boards[0]
              part.x = Math.round(mouse.x - (def.pinsPerSide - 1) / 2)
              part.y = b ? b.y + RAVINE_Y : RAVINE_Y
              setHeld({ part }); setTool(null); setPath([]); setPlacingBoard(false); setRemoving(false); setRemoveHover(null)
            }}
          >
            <span className="font-mono">{def.id}</span>
            <span className="text-[10px] text-slate-400">{def.pinsPerSide * 2}p</span>
          </button>
        ))}
      </div>

      <div className="fixed bottom-4 right-4 flex items-center gap-2 rounded-lg bg-black/40 px-3 py-1.5 text-xs text-slate-300 backdrop-blur">
        {boards.length > 1 && <span className="text-slate-400">{boards.length} boards ·</span>}
        <span className="tabular-nums">{Math.round((view.k / fitBase) * 100)}%</span>
        <button className="rounded px-2 py-0.5 hover:bg-white/10" onPointerDown={(e) => e.stopPropagation()} onClick={() => setView(fit(boards))}>
          Fit
        </button>
      </div>
    </div>
  )
}
