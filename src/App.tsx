import { useEffect, useRef, useState } from 'react'
import { Breadboard, BOARD_W, BOARD_H } from './ui/Breadboard'

// Camera: screen = world * k + (x, y). World units are breadboard pitches (0.1").
type View = { x: number; y: number; k: number }

const fit = (): View => {
  const k = Math.min(innerWidth / BOARD_W, innerHeight / BOARD_H) * 0.85
  return { k, x: (innerWidth - BOARD_W * k) / 2, y: (innerHeight - BOARD_H * k) / 2 }
}

export default function App() {
  const ref = useRef<HTMLDivElement>(null)
  const [view, setView] = useState(fit)
  const last = useRef<{ x: number; y: number } | null>(null)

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

  const grid = view.k < 8 ? view.k * 10 : view.k // one dot per pitch, coarser when zoomed out

  return (
    <div
      ref={ref}
      className="h-full w-full touch-none select-none bg-[#16181d] active:cursor-grabbing"
      style={{
        backgroundImage: 'radial-gradient(circle, #2c3039 1.2px, transparent 1.2px)',
        backgroundSize: `${grid}px ${grid}px`,
        backgroundPosition: `${view.x}px ${view.y}px`,
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        last.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerMove={(e) => {
        const p = last.current
        if (!p) return
        setView((v) => ({ ...v, x: v.x + e.clientX - p.x, y: v.y + e.clientY - p.y }))
        last.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerUp={() => (last.current = null)}
    >
      <svg className="h-full w-full">
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          <Breadboard />
        </g>
      </svg>

      <div className="pointer-events-none fixed left-4 top-4 font-semibold tracking-wide text-slate-200">
        BoardLogic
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
