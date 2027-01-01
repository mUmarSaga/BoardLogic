import type { Netlist } from '../engine/NetlistExtractor'
import type { SimulatorSnapshot } from '../engine/EventSimulator'
import type { SchematicGraph } from '../engine/SchematicLayout'
import type { HistoryEntry } from '../utils/HistoryManager'
import type { WaveformChannel } from './WaveformPanel'

interface DsaInspectorModalProps {
  netlist: Netlist
  snapshot: SimulatorSnapshot | null
  schematic: SchematicGraph
  simRunning: boolean
  undoEntries: readonly HistoryEntry[]
  redoEntries: readonly HistoryEntry[]
  waveformChannels: readonly WaveformChannel[]
  waveformCapacity: number
  onOpenBooleanModal: () => void
  onClose: () => void
}

export function DsaInspectorModal({
  netlist,
  snapshot,
  schematic,
  simRunning,
  undoEntries,
  redoEntries,
  waveformChannels,
  waveformCapacity,
  onOpenBooleanModal,
  onClose,
}: DsaInspectorModalProps) {
  // Compute active merged nets (more than 5 holes = wired across strips/rails)
  const mergedNets = [...netlist.netToHoles.entries()]
    .filter(([, holes]) => holes.length > 5)
    .sort((a, b) => b[1].length - a[1].length)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onPointerDown={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#14171d] text-slate-200 shadow-2xl"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-white">Live DSA Runtime Inspector</h2>
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                6 Custom Data Structures
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Real-time state of every custom Data Structure &amp; Algorithm powering your active circuit
            </p>
          </div>
          <button
            className="rounded-lg px-2 py-1 text-slate-400 hover:bg-white/10 hover:text-white"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        {/* Grid of 6 DSA Cards */}
        <div data-ui-scroll className="grid flex-1 grid-cols-1 gap-3.5 overflow-y-auto p-5 md:grid-cols-2">
          {/* 1. DisjointSet (Union-Find) */}
          <section className="flex flex-col rounded-xl border border-white/10 bg-[#0e1117] p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-sky-300">1. DisjointSet (Union-Find)</h3>
                <div className="font-mono text-[10px] text-slate-500">src/dsa/DisjointSet.ts</div>
              </div>
              <span className="rounded bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] text-sky-300">
                O(α(N))
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Unions breadboard tie-strips, rails, jumper wires &amp; closed switches into electrical nets.
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-white/[0.04] p-2">
                <div className="font-mono text-sm font-bold text-white">{netlist.holeToNet.size}</div>
                <div className="text-[10px] text-slate-400">Total Holes</div>
              </div>
              <div className="rounded-lg bg-white/[0.04] p-2">
                <div className="font-mono text-sm font-bold text-white">{netlist.netToHoles.size}</div>
                <div className="text-[10px] text-slate-400">Disjoint Nets</div>
              </div>
              <div className="rounded-lg bg-white/[0.04] p-2">
                <div className="font-mono text-sm font-bold text-sky-300">{mergedNets.length}</div>
                <div className="text-[10px] text-slate-400">Wired Nets</div>
              </div>
            </div>
            {mergedNets.length > 0 && (
              <div className="mt-2.5 max-h-24 overflow-y-auto rounded-lg bg-black/30 p-2 font-mono text-[10px]">
                {mergedNets.slice(0, 6).map(([netId, holes]) => {
                  const lvl = snapshot?.netStates.get(netId)
                  return (
                    <div key={netId} className="flex items-center justify-between py-0.5 text-slate-300">
                      <span className="truncate">{netId}</span>
                      <span className="ml-2 shrink-0 text-slate-400">
                        {holes.length} holes{lvl ? ` · ${lvl}` : ''}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* 2. Binary Min-Heap Event Queue */}
          <section className="flex flex-col rounded-xl border border-white/10 bg-[#0e1117] p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-amber-300">2. Binary Min-Heap (Event Queue)</h3>
                <div className="font-mono text-[10px] text-slate-500">src/dsa/MinHeap.ts</div>
              </div>
              <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                O(log E)
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Schedules nanosecond propagation delays &amp; NE555 RC timer wakeups deterministically by (timeNs, seq).
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-white/[0.04] p-2">
                <div className="font-mono text-sm font-bold text-white">
                  {simRunning ? (snapshot ? `${(snapshot.timeNs / 1e6).toFixed(1)}ms` : '0ms') : 'OFF'}
                </div>
                <div className="text-[10px] text-slate-400">Sim Time</div>
              </div>
              <div className="rounded-lg bg-white/[0.04] p-2">
                <div className="font-mono text-sm font-bold text-amber-300">
                  {snapshot?.pendingEvents ?? 0}
                </div>
                <div className="text-[10px] text-slate-400">Queued Events</div>
              </div>
              <div className="rounded-lg bg-white/[0.04] p-2">
                <div className="font-mono text-sm font-bold text-white">{netlist.ics.length}</div>
                <div className="text-[10px] text-slate-400">Active ICs</div>
              </div>
            </div>
            <div className="mt-2.5 rounded-lg bg-black/30 px-2.5 py-2 text-[11px] text-slate-400">
              {simRunning
                ? `Incremental updates: each event re-resolves only the touched nets + their ${netlist.resistors.length}-edge resistor neighbors (weak pull-up/down).`
                : 'Press ▶ Simulate to see live Min-Heap events and nanosecond timestamps.'}
            </div>
          </section>

          {/* 3. Directed Graph + Kahn's Topological Sort */}
          <section className="flex flex-col rounded-xl border border-white/10 bg-[#0e1117] p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-violet-300">3. Graph + Kahn&apos;s Topological Sort</h3>
                <div className="font-mono text-[10px] text-slate-500">src/dsa/Graph.ts</div>
              </div>
              <span className="rounded bg-violet-500/15 px-2 py-0.5 font-mono text-[10px] text-violet-300">
                O(V + E)
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Synthesizes left-to-right auto-schematic layers and detects sequential feedback cycles.
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-white/[0.04] p-2">
                <div className="font-mono text-sm font-bold text-white">{schematic.stats.vertices}</div>
                <div className="text-[10px] text-slate-400">Vertices (V)</div>
              </div>
              <div className="rounded-lg bg-white/[0.04] p-2">
                <div className="font-mono text-sm font-bold text-white">{schematic.stats.edges}</div>
                <div className="text-[10px] text-slate-400">Signal Edges (E)</div>
              </div>
              <div className="rounded-lg bg-white/[0.04] p-2">
                <div className="font-mono text-sm font-bold text-violet-300">{schematic.columnCount}</div>
                <div className="text-[10px] text-slate-400">Kahn Layers</div>
              </div>
            </div>
            <div className="mt-2.5 flex items-center justify-between rounded-lg bg-black/30 px-2.5 py-2 text-[11px]">
              <span className="text-slate-400">Cycle Detection:</span>
              <span className={schematic.hasCycle ? 'font-mono text-amber-300' : 'font-mono text-emerald-300'}>
                {schematic.hasCycle ? `Cycle (${schematic.cycleNodes.length} nodes)` : 'Acyclic DAG'}
              </span>
            </div>
          </section>

          {/* 4. Dual LIFO Stack (Undo / Redo) */}
          <section className="flex flex-col rounded-xl border border-white/10 bg-[#0e1117] p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-emerald-300">4. Dual LIFO Stack (Undo / Redo)</h3>
                <div className="font-mono text-[10px] text-slate-500">src/dsa/Stack.ts</div>
              </div>
              <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                O(1)
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Command-history undo/redo stacks plus Shunting-Yard operator &amp; AST builder stacks.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-[10px]">
              <div className="rounded-lg bg-black/30 p-2">
                <div className="mb-1 flex justify-between text-slate-400">
                  <span>undoStack</span>
                  <span className="font-mono text-emerald-300">{undoEntries.length}</span>
                </div>
                {undoEntries.length === 0 ? (
                  <div className="text-slate-600 italic">Empty</div>
                ) : (
                  <div className="max-h-16 overflow-y-auto font-mono text-slate-300">
                    {[...undoEntries].reverse().slice(0, 4).map((e, i) => (
                      <div key={i} className="truncate">
                        {i === 0 ? '→ ' : '  '}
                        {e.label}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="rounded-lg bg-black/30 p-2">
                <div className="mb-1 flex justify-between text-slate-400">
                  <span>redoStack</span>
                  <span className="font-mono text-sky-300">{redoEntries.length}</span>
                </div>
                {redoEntries.length === 0 ? (
                  <div className="text-slate-600 italic">Empty</div>
                ) : (
                  <div className="max-h-16 overflow-y-auto font-mono text-slate-300">
                    {[...redoEntries].reverse().slice(0, 4).map((e, i) => (
                      <div key={i} className="truncate">
                        {i === 0 ? '→ ' : '  '}
                        {e.label}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 5. CircularBuffer (Ring Buffer Waveforms) */}
          <section className="flex flex-col rounded-xl border border-white/10 bg-[#0e1117] p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-cyan-300">5. CircularBuffer (Ring Buffer)</h3>
                <div className="font-mono text-[10px] text-slate-500">src/dsa/CircularBuffer.ts</div>
              </div>
              <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
                O(1)
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Fixed-capacity O(1) overwrite-oldest ring buffer powering the Digital Logic Analyzer.
            </p>
            <div className="mt-3 flex items-center justify-between rounded-lg bg-white/[0.04] px-3 py-2 text-xs">
              <span className="text-slate-400">Active Channels</span>
              <span className="font-mono font-bold text-cyan-300">
                {waveformChannels.length} · cap {waveformCapacity}
              </span>
            </div>
            {waveformChannels.length > 0 && (
              <div className="mt-2 max-h-20 overflow-y-auto rounded-lg bg-black/30 p-2 font-mono text-[10px]">
                {waveformChannels.slice(0, 5).map((ch) => (
                  <div key={ch.id} className="flex justify-between py-0.5 text-slate-300">
                    <span className="truncate">{ch.label}</span>
                    <span className="text-cyan-300">
                      {ch.samples.length}/{waveformCapacity} · {ch.samples[ch.samples.length - 1] ?? 'Z'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 6. ExpressionTree (Shunting-Yard + Binary AST) */}
          <section className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#0e1117] p-4">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-rose-300">6. ExpressionTree (Shunting-Yard + AST)</h3>
                  <div className="font-mono text-[10px] text-slate-500">src/dsa/ExpressionTree.ts</div>
                </div>
                <span className="rounded bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] text-rose-300">
                  O(N) / O(2^k)
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">
                Parses Boolean formulas with Shunting-Yard (Stack), constructs a Binary AST, and evaluates full 2^k truth tables &amp; SOP forms.
              </p>
            </div>
            <button
              className="mt-3 w-full rounded-lg bg-rose-500/20 px-3 py-2 text-xs font-medium text-rose-200 ring-1 ring-rose-400/40 hover:bg-rose-500/30"
              onClick={() => {
                onClose()
                onOpenBooleanModal()
              }}
            >
              Open Boolean AST &amp; Truth Table Parser →
            </button>
          </section>
        </div>
      </div>
    </div>
  )
}
