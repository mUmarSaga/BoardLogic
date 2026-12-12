import { useEffect, useRef, useState } from 'react'
import { Breadboard, BOARD_W, BOARD_H, holeAt, type Pt } from './ui/Breadboard'
import type { DipPart } from './parts/DipPart'
import { DipSwitch } from './parts/DipSwitch'

// Camera: screen = world * k + (x, y). World units are breadboard pitches (0.1").
type View = { x: number; y: number; k: number }
type Wire = { pts: Pt[]; color: string } // hole, bend…, hole

const WIRE_COLORS = ['#e53935', '#212121', '#1e63d6', '#fdd835', '#43a047', '#fb8c00', '#f5f5f5', '#8e24aa']

const fit = (): View => {
  const k = Math.min(innerWidth / BOARD_W, innerHeight / BOARD_H) * 0.85
  return { k, x: (innerWidth - BOARD_W * k) / 2, y: (innerHeight - BOARD_H * k) / 2 }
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

function WireView({ pts, color, ghost, onDelete }: Wire & { ghost?: boolean; onDelete?: () => void }) {
  const n = pts.length
  const [a, b] = [toward(pts[0], pts[1], STRIP), toward(pts[n - 1], pts[n - 2], STRIP)]
  const line = [a, ...pts.slice(1, -1), b].map((p) => `${p.x},${p.y}`).join(' ')
  const lead = (p: Pt, q: Pt) => <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#c9cdd2" strokeWidth={0.2} strokeLinecap="round" />
  return (
    <g
      opacity={ghost ? 0.6 : 1}
      pointerEvents={ghost ? 'none' : undefined}
      className={ghost ? '' : 'cursor-pointer'}
      onContextMenu={(e) => { e.preventDefault(); onDelete?.() }}
    >
      <polyline points={line} transform="translate(0.08 0.18)" stroke="#000" strokeOpacity={0.35} strokeWidth={0.5} {...round} />
      {lead(pts[0], a)}
      {lead(pts[n - 1], b)}
      <polyline points={line} stroke="#0009" strokeWidth={0.56} {...round} />
      <polyline points={line} stroke={color} strokeWidth={0.48} {...round} />
      <polyline points={line} transform="translate(-0.06 -0.08)" stroke="#fff" strokeOpacity={0.22} strokeWidth={0.1} {...round} />
    </g>
  )
}

export default function App() {
  const ref = useRef<HTMLDivElement>(null)
  const [view, setView] = useState(fit)
  const [wires, setWires] = useState<Wire[]>([])
  const [tool, setTool] = useState<string | null>(null) // selected wire color
  const [path, setPath] = useState<Pt[]>([]) // wire being placed: start hole + bends so far
  const [mouse, setMouse] = useState<Pt>({ x: 0, y: 0 }) // cursor in world units
  const [parts, setParts] = useState<DipPart[]>([])
  // Part following the cursor, waiting to be dropped. fromX = where it was picked up from (Esc puts it back).
  const [held, setHeld] = useState<{ part: DipPart; fromX?: number } | null>(null)
  const pan = useRef<{ x: number; y: number } | null>(null)

  // React registers wheel listeners as passive, so preventDefault needs a native listener.
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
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

  // Esc: drop the half-placed wire, then put the wire tool away. Backspace: undo the last bend.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && held) {
        if (held.fromX !== undefined) {
          held.part.x = held.fromX
          setParts((ps) => [...ps, held.part])
        }
        return setHeld(null)
      }
      if (e.key === 'Escape') path.length ? setPath([]) : setTool(null)
      if (e.key === 'Backspace' && path.length > 1) setPath(path.slice(0, -1))
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [path, held])

  const toWorld = (e: React.PointerEvent): Pt => ({ x: (e.clientX - view.x) / view.k, y: (e.clientY - view.y) / view.k })
  const last = path[path.length - 1]
  // Next point: with a wire in progress it's locked to 90° from the last point, otherwise the hole under the cursor.
  const next = last ? orth(last, mouse) : mouse
  const hole = holeAt(next)
  const hover = tool && hole && same(hole, next) ? hole : null
  // A breadboard hole takes exactly one lead: a wire end or a part pin.
  const free = (p: Pt) =>
    !wires.some((w) => same(w.pts[0], p) || same(w.pts[w.pts.length - 1], p)) &&
    !parts.some((part) => part.pins().some((q) => same(q, p)))
  const fits = (part: DipPart) => part.pins().every((p) => same(holeAt(p) ?? { x: NaN, y: 0 }, p) && free(p))
  const refresh = () => setParts((ps) => [...ps]) // parts mutate themselves (toggles); re-render

  const drawPart = (part: DipPart, i: number) => (
    <g
      key={i}
      transform={`translate(${part.x} ${part.y})`}
      className="cursor-grab"
      pointerEvents={tool || held ? 'none' : undefined}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.stopPropagation() // pick it up instead of panning
        setParts((ps) => ps.filter((q) => q !== part))
        setHeld({ part, fromX: part.x })
      }}
      onContextMenu={(e) => { e.preventDefault(); setParts((ps) => ps.filter((q) => q !== part)) }}
    >
      {part.body(refresh)}
    </g>
  )
  const finish = (end: Pt) => {
    if (!tool || !path.length || same(path[0], end) || !free(end)) return
    setWires((ws) => [...ws, { pts: [...path, end], color: tool }])
    setPath([])
  }

  const grid = view.k < 8 ? view.k * 10 : view.k // one dot per pitch, coarser when zoomed out

  return (
    <div
      ref={ref}
      className={`h-full w-full touch-none select-none bg-[#16181d] ${tool ? 'cursor-crosshair' : 'active:cursor-grabbing'}`}
      style={{
        backgroundImage: 'radial-gradient(circle, #2c3039 1.2px, transparent 1.2px)',
        backgroundSize: `${grid}px ${grid}px`,
        backgroundPosition: `${view.x}px ${view.y}px`,
      }}
      // Wire tool: click hole → (click empty spots to bend) → click hole, or drag hole → hole. Otherwise drag pans.
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        if (held) {
          if (fits(held.part)) { setParts((ps) => [...ps, held.part]); setHeld(null) }
          return
        }
        const p = toWorld(e)
        const h = tool ? holeAt(p) : null
        if (last) {
          // Every click adds a 90° bend (over holes too). Clicking the last point again plugs it into that hole.
          const q = orth(last, p)
          if (!same(q, last)) setPath([...path, q])
          else if (path.length > 1 && same(holeAt(last) ?? p, last) && free(last)) {
            setWires((ws) => [...ws, { pts: path, color: tool! }])
            setPath([])
          }
        } else if (h && free(h)) setPath([h])
        else pan.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerMove={(e) => {
        const w = toWorld(e)
        setMouse(w)
        if (held) held.part.x = Math.round(w.x - (held.part.pinsPerSide - 1) / 2) // snap: pins on columns, across the ravine
        const p = pan.current
        if (!p) return
        setView((v) => ({ ...v, x: v.x + e.clientX - p.x, y: v.y + e.clientY - p.y }))
        pan.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerUp={(e) => {
        pan.current = null
        // Moving an existing part is a drag: drop on release (a plain click just puts it back where it was).
        if (held?.fromX !== undefined && fits(held.part)) { setParts((ps) => [...ps, held.part]); setHeld(null); return }
        const h = holeAt(toWorld(e))
        if (h && path.length === 1 && !same(h, path[0])) finish(h) // end of a drag
      }}
    >
      <svg className="h-full w-full">
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          <Breadboard />
          {wires.map((w, i) => (
            <WireView key={i} {...w} onDelete={() => setWires((ws) => ws.filter((_, j) => j !== i))} />
          ))}
          {parts.map(drawPart)}
          {held && <g opacity={fits(held.part) ? 0.75 : 0.3}>{drawPart(held.part, -1)}</g>}
          {hover && <circle cx={hover.x} cy={hover.y} r={0.45} fill="none" stroke={tool!} strokeWidth={0.12} pointerEvents="none" />}
          {last && tool && <WireView pts={[...path, next]} color={tool} ghost />}
        </g>
      </svg>

      <div className="pointer-events-none fixed left-4 top-4 font-semibold tracking-wide text-slate-200">
        BoardLogic
      </div>

      <div
        className="fixed left-4 top-14 flex w-36 flex-col gap-3 rounded-xl bg-black/40 p-3 text-xs text-slate-300 backdrop-blur"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="font-medium uppercase tracking-wider text-slate-400">Wires</div>
        <div className="grid grid-cols-4 gap-2">
          {WIRE_COLORS.map((c) => (
            <button
              key={c}
              title="Pick wire color"
              className={`h-5 w-5 rounded-full ring-offset-2 ring-offset-[#1d2026] ${tool === c ? 'ring-2 ring-slate-200' : 'hover:ring-1 hover:ring-slate-500'}`}
              style={{ background: c }}
              onClick={() => { setTool(tool === c ? null : c); setPath([]) }}
            />
          ))}
        </div>
        <div className="leading-snug text-slate-500">
          {tool ? 'Click a hole to start, click anywhere to bend, double-click a hole to plug in. ⌫ undo bend, Esc stop.' : 'Pick a color.'}
          <br />Right-click a wire to delete.
        </div>

        <div className="mt-1 font-medium uppercase tracking-wider text-slate-400">Parts</div>
        {([1, 2, 4, 8] as const).map((n) => (
          <button
            key={n}
            className="rounded-md bg-white/5 px-2 py-1 text-left hover:bg-white/10"
            onClick={() => {
              const part = new DipSwitch(n)
              part.x = Math.round(mouse.x - (n - 1) / 2)
              setHeld({ part }); setTool(null); setPath([])
            }}
          >
            DIP Switch ×{n}
          </button>
        ))}
        <div className="leading-snug text-slate-500">
          Click to drop across the ravine. Drag a part to move it, right-click to delete. Click a toggle to flip it.
        </div>
      </div>

      <div className="fixed bottom-4 right-4 flex items-center gap-2 rounded-lg bg-black/40 px-3 py-1.5 text-xs text-slate-300 backdrop-blur">
        <span className="tabular-nums">{Math.round((view.k / fit().k) * 100)}%</span>
        <button className="rounded px-2 py-0.5 hover:bg-white/10" onPointerDown={(e) => e.stopPropagation()} onClick={() => setView(fit())}>
          Fit
        </button>
      </div>
    </div>
  )
}
