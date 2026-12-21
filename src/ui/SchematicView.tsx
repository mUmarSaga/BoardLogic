import { useEffect, useMemo, useRef, useState } from 'react'
import type { LogicLevel } from '../engine/logic'
import type { SchematicGraph, SchematicNode } from '../engine/SchematicLayout'

type View = { x: number; y: number; k: number }

const fitSchematic = (g: SchematicGraph): View => {
  const k = Math.min(1.2, Math.min(innerWidth / g.width, innerHeight / g.height) * 0.85)
  return {
    k,
    x: (innerWidth - g.width * k) / 2,
    y: (innerHeight - g.height * k) / 2,
  }
}

function wireColor(level: LogicLevel | undefined, isFeedback: boolean, simRunning: boolean): string {
  if (isFeedback) return '#f59e0b'
  if (!simRunning || !level) return '#64748b'
  if (level === '1') return '#34d399'
  if (level === 'W1') return '#6ee7b7'
  if (level === '0') return '#38bdf8'
  if (level === 'W0') return '#7dd3fc'
  if (level === 'X') return '#ef4444'
  return '#64748b'
}

export function SchematicView({
  schematic,
  simRunning,
}: {
  readonly schematic: SchematicGraph
  readonly simRunning: boolean
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>(() => fitSchematic(schematic))
  const pan = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    setView(fitSchematic(schematic))
  }, [schematic.width, schematic.height, schematic.nodes.length])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setView((v) => {
        if (!e.ctrlKey) return { ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }
        const k = Math.min(3, Math.max(0.25, v.k * Math.exp(-e.deltaY * 0.01)))
        return { k, x: e.clientX - ((e.clientX - v.x) * k) / v.k, y: e.clientY - ((e.clientY - v.y) * k) / v.k }
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const nodeMap = useMemo(() => new Map<string, SchematicNode>(schematic.nodes.map((n) => [n.id, n])), [schematic.nodes])

  const portPos = (nodeId: string, portId: string): { x: number; y: number } | null => {
    const n = nodeMap.get(nodeId)
    if (!n) return null
    const p = n.ports.find((pt) => pt.id === portId)
    if (!p) return null
    return {
      x: p.side === 'left' ? n.x : n.x + n.width,
      y: n.y + p.dy,
    }
  }

  if (schematic.nodes.length === 0) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#12151a] text-center text-slate-400">
        <div className="text-sm font-semibold text-slate-200">No schematic components yet</div>
        <div className="mt-1 max-w-md text-xs text-slate-400">
          Switch to <strong className="text-sky-300">Breadboard</strong>, place `+5V`/`GND`, ICs, resistors, or LEDs, and wire them together — BoardLogic will synthesize a Kahn-layered logic schematic here automatically.
        </div>
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className="h-full w-full cursor-grab touch-none select-none bg-[#12151a] active:cursor-grabbing"
      style={{
        backgroundImage: 'radial-gradient(circle, #252a34 1px, transparent 1px)',
        backgroundSize: `${24 * view.k}px ${24 * view.k}px`,
        backgroundPosition: `${view.x}px ${view.y}px`,
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 && e.button !== 1) return
        e.currentTarget.setPointerCapture(e.pointerId)
        pan.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerMove={(e) => {
        if (!pan.current) return
        const dx = e.clientX - pan.current.x
        const dy = e.clientY - pan.current.y
        setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }))
        pan.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerUp={() => {
        pan.current = null
      }}
    >
      <svg className="h-full w-full">
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          {/* Kahn's Topological Layer Columns */}
          {Array.from({ length: schematic.columnCount }, (_, col) => (
            <g key={col}>
              <rect
                x={44 + col * 260}
                y={24}
                width={210}
                height={schematic.height - 48}
                rx={12}
                fill="#ffffff"
                fillOpacity={0.02}
                stroke="#ffffff"
                strokeOpacity={0.05}
              />
              <text
                x={149 + col * 260}
                y={48}
                textAnchor="middle"
                fontSize={11}
                fontWeight={600}
                fill="#64748b"
                fontFamily="ui-monospace, monospace"
              >
                {col === 0 ? 'LAYER 0 · SOURCES' : `LAYER ${col}`}
              </text>
            </g>
          ))}

          {/* Directed Signal Edges */}
          {schematic.edges.map((edge) => {
            const a = portPos(edge.fromNode, edge.fromPort)
            const b = portPos(edge.toNode, edge.toPort)
            if (!a || !b) return null
            const stroke = wireColor(edge.level, edge.isFeedback, simRunning)
            const dx = Math.max(48, Math.abs(b.x - a.x) * 0.45)
            const d = edge.isFeedback
              ? `M ${a.x} ${a.y} C ${a.x + 64} ${a.y - 54}, ${b.x - 64} ${b.y - 54}, ${b.x} ${b.y}`
              : `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`
            return (
              <g key={edge.id}>
                <path
                  d={d}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={simRunning && (edge.level === '1' || edge.level === 'X') ? 2.6 : 2}
                  strokeDasharray={edge.isFeedback ? '6 4' : undefined}
                  opacity={0.9}
                />
                <circle cx={b.x} cy={b.y} r={3} fill={stroke} />
              </g>
            )
          })}

          {/* Schematic Nodes */}
          {schematic.nodes.map((n) => (
            <g key={n.id} transform={`translate(${n.x} ${n.y})`}>
              <rect
                x={0}
                y={0}
                width={n.width}
                height={n.height}
                rx={10}
                fill={
                  n.kind === 'power'
                    ? n.powerLevel === '1'
                      ? '#3b1215'
                      : '#10203a'
                    : '#1a1f28'
                }
                stroke={
                  n.inCycle
                    ? '#f59e0b'
                    : n.kind === 'power'
                      ? n.powerLevel === '1'
                        ? '#ef4444'
                        : '#3b82f6'
                      : n.kind === 'led'
                        ? '#f43f5e'
                        : '#334155'
                }
                strokeWidth={n.inCycle ? 2 : 1.4}
              />

              {/* Header */}
              <text
                x={12}
                y={n.kind === 'ic' ? 21 : 20}
                fontSize={13}
                fontWeight={700}
                fill={n.kind === 'power' ? '#fff' : '#e2e8f0'}
                fontFamily="ui-monospace, monospace"
              >
                {n.title}
              </text>
              {n.subtitle && (
                <text x={12} y={n.kind === 'ic' ? 32 : 34} fontSize={9.5} fill="#64748b" fontFamily="ui-monospace, monospace">
                  {n.subtitle}
                </text>
              )}

              {/* IC Power Status Dot */}
              {n.kind === 'ic' && (
                <circle
                  cx={n.width - 14}
                  cy={17}
                  r={4}
                  fill={n.powered ? '#22c55e' : '#f59e0b'}
                >
                  <title>{n.powered ? 'VCC & GND powered' : 'Missing VCC or GND connection'}</title>
                </circle>
              )}

              {/* Ports */}
              {n.ports.map((p) => {
                const px = p.side === 'left' ? 0 : n.width
                return (
                  <g key={p.id}>
                    <circle cx={px} cy={p.dy} r={3.5} fill="#cbd5e1" stroke="#0f172a" strokeWidth={1.2} />
                    <text
                      x={p.side === 'left' ? 9 : n.width - 9}
                      y={p.dy + 3.5}
                      textAnchor={p.side === 'left' ? 'start' : 'end'}
                      fontSize={10}
                      fill="#94a3b8"
                      fontFamily="ui-monospace, monospace"
                    >
                      {p.label}
                    </text>
                  </g>
                )
              })}
            </g>
          ))}
        </g>
      </svg>

      {/* Bottom-Left Kahn's Algorithm Metadata Badge */}
      <div className="pointer-events-none fixed bottom-4 left-4 flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#14171d]/90 px-3 py-1.5 text-xs text-slate-300 backdrop-blur">
        <span className="font-mono text-sky-300">Kahn&apos;s Topological Sort</span>
        <span className="text-slate-500">·</span>
        <span className="font-mono">{schematic.stats.vertices}V / {schematic.stats.edges}E</span>
        <span className="text-slate-500">·</span>
        <span className="font-mono">{schematic.columnCount} layers</span>
        {schematic.hasCycle && (
          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-medium text-amber-300">
            Feedback Cycle ({schematic.cycleNodes.length})
          </span>
        )}
      </div>

      {/* Bottom-Right Fit Button */}
      <div className="fixed bottom-4 right-4 flex items-center gap-2 rounded-lg bg-black/50 px-3 py-1.5 text-xs text-slate-300 backdrop-blur">
        <span className="tabular-nums">{Math.round(view.k * 100)}%</span>
        <button
          className="rounded px-2 py-0.5 hover:bg-white/10"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setView(fitSchematic(schematic))}
        >
          Fit
        </button>
      </div>
    </div>
  )
}
