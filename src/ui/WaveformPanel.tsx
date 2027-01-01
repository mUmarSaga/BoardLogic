import type { LogicLevel } from '../engine/logic'

export type WaveTimebase = 'auto' | 50_000_000 | 5_000_000 | 500_000 | 50_000

export interface WaveformChannel {
  readonly id: string
  readonly label: string
  readonly samples: readonly LogicLevel[]
  readonly capacity: number
}

const TIMEBASES: readonly { value: WaveTimebase; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 50_000_000, label: '50ms' },
  { value: 5_000_000, label: '5ms' },
  { value: 500_000, label: '500µs' },
  { value: 50_000, label: '50µs' },
]

function formatNs(ns: number): string {
  if (ns >= 1e9) return `${(ns / 1e9).toFixed(2)}s`
  if (ns >= 1e6) return `${(ns / 1e6).toFixed(ns >= 10e6 ? 0 : 1)}ms`
  if (ns >= 1e3) return `${(ns / 1e3).toFixed(ns >= 10e3 ? 0 : 1)}µs`
  return `${Math.round(ns)}ns`
}

function formatHz(hz: number): string {
  if (hz >= 1000) return `${(hz / 1000).toFixed(2)} kHz`
  return `${hz >= 10 ? hz.toFixed(1) : hz.toFixed(2)} Hz`
}

const Y_HIGH = 6
const Y_MID = 17
const Y_LOW = 28

function levelY(level: LogicLevel): number {
  if (level === '1' || level === 'W1') return Y_HIGH
  if (level === '0' || level === 'W0') return Y_LOW
  return Y_MID
}

function levelColor(level: LogicLevel): string {
  if (level === '1') return '#34d399'
  if (level === 'W1') return '#6ee7b7'
  if (level === '0') return '#38bdf8'
  if (level === 'W0') return '#7dd3fc'
  if (level === 'X') return '#ef4444'
  return '#64748b'
}

function WaveRow({ channel }: { readonly channel: WaveformChannel }) {
  const { samples, capacity } = channel
  const stepX = 10
  const width = capacity * stepX
  const latest = samples[samples.length - 1] ?? 'Z'

  return (
    <div className="grid grid-cols-[156px_44px_1fr] items-center gap-2 border-b border-white/[0.05] px-3 py-1.5 last:border-b-0">
      <span className="truncate font-mono text-[11px] text-slate-200" title={channel.label}>
        {channel.label}
      </span>
      <span
        className="rounded px-1.5 py-0.5 text-center font-mono text-[10px] font-semibold"
        style={{ color: levelColor(latest), background: 'rgba(255,255,255,0.05)' }}
      >
        {latest}
      </span>

      <div className="overflow-hidden rounded bg-[#0c0e13] px-1 py-0.5">
        <svg viewBox={`0 0 ${width} 34`} className="h-7 w-full" preserveAspectRatio="none">
          {/* Reference grid lines */}
          <line x1={0} y1={Y_HIGH} x2={width} y2={Y_HIGH} stroke="#1e293b" strokeWidth={0.6} strokeDasharray="2 4" />
          <line x1={0} y1={Y_LOW} x2={width} y2={Y_LOW} stroke="#1e293b" strokeWidth={0.6} strokeDasharray="2 4" />

          {samples.map((lvl, i) => {
            const x1 = i * stepX
            const x2 = x1 + stepX
            const y = levelY(lvl)
            const color = levelColor(lvl)
            const prev = i > 0 ? samples[i - 1] : null
            const prevY = prev ? levelY(prev) : y

            return (
              <g key={i}>
                {prev && prevY !== y && (
                  <line x1={x1} y1={prevY} x2={x1} y2={y} stroke={color} strokeWidth={1.6} />
                )}
                {lvl === 'X' ? (
                  <rect x={x1} y={Y_HIGH + 2} width={stepX} height={Y_LOW - Y_HIGH - 4} fill="#ef4444" fillOpacity={0.35} />
                ) : (
                  <line
                    x1={x1}
                    y1={y}
                    x2={x2}
                    y2={y}
                    stroke={color}
                    strokeWidth={lvl === 'Z' ? 1.2 : 1.8}
                    strokeDasharray={lvl === 'Z' ? '3 2' : undefined}
                  />
                )}
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}

export function WaveformPanel({
  channels,
  simRunning,
  capacity,
  timebase,
  effectiveSampleNs,
  fastestHz,
  onChangeTimebase,
  onClear,
  onClose,
}: {
  readonly channels: readonly WaveformChannel[]
  readonly simRunning: boolean
  readonly capacity: number
  readonly timebase: WaveTimebase
  readonly effectiveSampleNs: number
  readonly fastestHz: number | null
  readonly onChangeTimebase: (tb: WaveTimebase) => void
  readonly onClear: () => void
  readonly onClose: () => void
}) {
  const sampleCount = channels[0]?.samples.length ?? 0
  const windowNs = effectiveSampleNs * capacity

  return (
    <div
      data-ui-scroll
      className="fixed bottom-12 left-1/2 z-40 flex max-h-64 w-[min(94vw,820px)] -translate-x-1/2 flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#14171d]/95 text-xs text-slate-200 shadow-2xl backdrop-blur-md"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#101318] px-3.5 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-100">Logic Analyzer</span>
          <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
            {formatNs(effectiveSampleNs)}/pt · {formatNs(windowNs)} win ({sampleCount}/{capacity})
          </span>
          {fastestHz !== null && simRunning && (
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
              {formatHz(fastestHz)}
            </span>
          )}
          {!simRunning && (
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
              Press ▶ Simulate to record
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <div className="flex rounded-md border border-white/10 bg-black/30 p-0.5 font-mono text-[10px]">
            {TIMEBASES.map((tb) => (
              <button
                key={String(tb.value)}
                onClick={() => onChangeTimebase(tb.value)}
                className={`rounded px-1.5 py-0.5 transition-colors ${
                  timebase === tb.value
                    ? 'bg-sky-500/30 text-sky-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tb.label}
              </button>
            ))}
          </div>
          <button
            className="rounded-md bg-white/[0.06] px-2 py-1 text-[11px] text-slate-300 hover:bg-white/12"
            onClick={onClear}
          >
            Clear
          </button>
          <button
            className="rounded-md px-2 py-1 text-slate-400 hover:bg-white/10 hover:text-white"
            onClick={onClose}
          >
            ✕
          </button>
        </div>
      </div>

      {/* Channels */}
      <div className="sidebar-scroll flex-1 overflow-y-auto">
        {channels.length === 0 ? (
          <div className="px-4 py-6 text-center text-slate-400">
            Place an IC (like <code className="text-slate-200">NE555</code>, <code className="text-slate-200">74LS161</code>, or <code className="text-slate-200">74LS04</code>) or an LED and press <strong className="text-emerald-300">▶ Simulate</strong> to stream live waveforms.
          </div>
        ) : (
          channels.map((ch) => <WaveRow key={ch.id} channel={ch} />)
        )}
      </div>
    </div>
  )
}
