import type { LogicLevel } from '../engine/logic'

export type WaveTimebase = 'auto' | 50_000_000 | 5_000_000 | 500_000 | 50_000

export interface WaveformChannel {
  readonly id: string
  readonly label: string
  readonly color: string
  readonly samples: readonly LogicLevel[]
  readonly capacity: number
  readonly freqHz: number | null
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

export function formatHz(hz: number): string {
  if (hz >= 1_000_000) return `${(hz / 1_000_000).toFixed(2)} MHz`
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

function levelColor(level: LogicLevel, channelColor: string): string {
  if (level === 'X') return '#ef4444'
  if (level === 'Z') return '#64748b'
  return channelColor
}

function WaveRow({
  channel,
  onRemove,
}: {
  readonly channel: WaveformChannel
  readonly onRemove: () => void
}) {
  const { samples, capacity, color, freqHz } = channel
  const stepX = 10
  const width = capacity * stepX
  const latest = samples[samples.length - 1] ?? 'Z'

  return (
    <div className="grid grid-cols-[164px_38px_72px_1fr_24px] items-center gap-2 border-b border-white/[0.05] px-3 py-1.5 last:border-b-0">
      <div className="flex min-w-0 items-center gap-1.5" title={channel.label}>
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
        <span className="truncate font-mono text-[11px] text-slate-200">{channel.label}</span>
      </div>

      <span
        className="rounded px-1.5 py-0.5 text-center font-mono text-[10px] font-semibold"
        style={{ color: levelColor(latest, color), background: 'rgba(255,255,255,0.05)' }}
      >
        {latest}
      </span>

      <span
        className={`rounded px-1.5 py-0.5 text-right font-mono text-[10px] tabular-nums ${
          freqHz !== null ? 'bg-emerald-500/12 text-emerald-300' : 'text-slate-500'
        }`}
        title={freqHz !== null ? `Measured waveform frequency: ${formatHz(freqHz)}` : 'Steady / DC signal'}
      >
        {freqHz !== null ? formatHz(freqHz) : 'DC'}
      </span>

      <div className="overflow-hidden rounded bg-[#0c0e13] px-1 py-0.5">
        <svg viewBox={`0 0 ${width} 34`} className="h-7 w-full" preserveAspectRatio="none">
          <line x1={0} y1={Y_HIGH} x2={width} y2={Y_HIGH} stroke="#1e293b" strokeWidth={0.6} strokeDasharray="2 4" />
          <line x1={0} y1={Y_LOW} x2={width} y2={Y_LOW} stroke="#1e293b" strokeWidth={0.6} strokeDasharray="2 4" />

          {samples.map((lvl, i) => {
            const x1 = i * stepX
            const x2 = x1 + stepX
            const y = levelY(lvl)
            const stroke = levelColor(lvl, color)
            const prev = i > 0 ? samples[i - 1] : null
            const prevY = prev ? levelY(prev) : y

            return (
              <g key={i}>
                {prev && prevY !== y && (
                  <line x1={x1} y1={prevY} x2={x1} y2={y} stroke={stroke} strokeWidth={1.6} />
                )}
                {lvl === 'X' ? (
                  <rect x={x1} y={Y_HIGH + 2} width={stepX} height={Y_LOW - Y_HIGH - 4} fill="#ef4444" fillOpacity={0.35} />
                ) : (
                  <line
                    x1={x1}
                    y1={y}
                    x2={x2}
                    y2={y}
                    stroke={stroke}
                    strokeWidth={lvl === 'Z' ? 1.2 : 1.8}
                    strokeDasharray={lvl === 'Z' ? '3 2' : undefined}
                  />
                )}
              </g>
            )
          })}
        </svg>
      </div>

      <button
        title="Remove this probe"
        className="rounded p-0.5 text-center text-slate-500 hover:bg-red-500/20 hover:text-red-300"
        onClick={onRemove}
      >
        ✕
      </button>
    </div>
  )
}

export function WaveformPanel({
  channels,
  simRunning,
  capacity,
  timebase,
  effectiveSampleNs,
  placingProbe,
  onTogglePlaceProbe,
  onChangeTimebase,
  onRemoveChannel,
  onClear,
  onClose,
}: {
  readonly channels: readonly WaveformChannel[]
  readonly simRunning: boolean
  readonly capacity: number
  readonly timebase: WaveTimebase
  readonly effectiveSampleNs: number
  readonly placingProbe: boolean
  readonly onTogglePlaceProbe: () => void
  readonly onChangeTimebase: (tb: WaveTimebase) => void
  readonly onRemoveChannel: (id: string) => void
  readonly onClear: () => void
  readonly onClose: () => void
}) {
  const windowNs = effectiveSampleNs * capacity

  return (
    <div
      data-ui-scroll
      className="fixed bottom-12 left-1/2 z-40 flex max-h-64 w-[min(94vw,860px)] -translate-x-1/2 flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#14171d]/95 text-xs text-slate-200 shadow-2xl backdrop-blur-md"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#101318] px-3.5 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-100">Logic Analyzer</span>
          <button
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
              placingProbe
                ? 'bg-amber-500/30 text-amber-200 ring-1 ring-amber-400/70'
                : 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40 hover:bg-sky-500/30'
            }`}
            onClick={onTogglePlaceProbe}
            title="Click any breadboard hole (even occupied pins/wires) to attach an independent logic probe"
          >
            {placingProbe ? 'Click any hole…' : '+ Add Probe'}
          </button>
          <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
            {formatNs(effectiveSampleNs)}/pt · {formatNs(windowNs)} win
          </span>
          {!simRunning && channels.length > 0 && (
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
            No probes attached. Click <strong className="text-sky-300">+ Add Probe</strong> and click any breadboard hole (IC pin, wire, or bus strip) to monitor its waveform and frequency.
          </div>
        ) : (
          channels.map((ch) => (
            <WaveRow key={ch.id} channel={ch} onRemove={() => onRemoveChannel(ch.id)} />
          ))
        )}
      </div>
    </div>
  )
}
