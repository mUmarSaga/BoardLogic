import { useMemo, useRef, useState } from 'react'
import {
  CAPACITOR_LABEL,
  STANDARD_CAPACITORS,
  STANDARD_POTS,
  STANDARD_RESISTORS,
  formatOhms,
  type CapacitorValue,
  type LedColor,
  type PotOhms,
  type ResistorOhms,
} from '../parts/BoardComponents'
import { listICDefs, type AnyICDef, type ICCategory } from '../ics'
import type { Board, RailSide } from './Breadboard'

export type PlaceTool =
  | { kind: 'power'; level: '0' | '1' }
  | { kind: 'resistor'; ohms: ResistorOhms; start?: { x: number; y: number } }
  | { kind: 'led'; color: LedColor; start?: { x: number; y: number } }
  | { kind: 'capacitor'; value: CapacitorValue; start?: { x: number; y: number } }
  | { kind: 'pot'; maxOhms: PotOhms }
  | { kind: 'slide' }

const WIRE_COLORS = [
  { hex: '#e53935', name: 'Red wire' },
  { hex: '#212121', name: 'Black wire' },
  { hex: '#1e63d6', name: 'Blue wire' },
  { hex: '#fdd835', name: 'Yellow wire' },
  { hex: '#43a047', name: 'Green wire' },
  { hex: '#fb8c00', name: 'Orange wire' },
  { hex: '#f5f5f5', name: 'White wire' },
  { hex: '#8e24aa', name: 'Purple wire' },
]

const LED_COLORS: readonly { color: LedColor; hex: string; name: string }[] = [
  { color: 'red', hex: '#ef4444', name: 'Red LED' },
  { color: 'green', hex: '#22c55e', name: 'Green LED' },
  { color: 'yellow', hex: '#eab308', name: 'Yellow LED' },
  { color: 'blue', hex: '#38bdf8', name: 'Blue LED' },
]
const SWITCH_SIZES = [1, 2, 4, 8] as const

type SidebarTab = 'all' | 'parts' | 'ics'

const IC_GROUP_ORDER: readonly { key: string; label: string; categories: readonly ICCategory[] }[] = [
  { key: 'gates', label: 'Logic Gates', categories: ['gate'] },
  { key: 'reg_bus', label: 'Registers & Bus', categories: ['register', 'bus'] },
  { key: 'alu_cnt', label: 'ALU & Counters', categories: ['alu', 'counter'] },
  { key: 'mux_dec', label: 'Decoders & Mux', categories: ['mux'] },
  { key: 'mem_tmr', label: 'Memory & Timer', categories: ['memory', 'timer'] },
]

export interface SidebarProps {
  readonly collapsed: boolean
  readonly onToggleCollapse: () => void
  readonly removing: boolean
  readonly onToggleRemove: () => void
  readonly placingBoard: boolean
  readonly onTogglePlaceBoard: () => void
  readonly placingRail: boolean
  readonly onTogglePlaceRail: () => void
  readonly selectedBoard: Board | null
  readonly canRestoreTop: boolean
  readonly canRestoreBottom: boolean
  readonly onRotateBoard: (id: string) => void
  readonly onDuplicateBoard: (id: string) => void
  readonly onDeleteBoard: (id: string) => void
  readonly onRestoreRail: (id: string, side: RailSide) => void
  readonly wireTool: string | null
  readonly onPickWire: (color: string) => void
  readonly placeTool: PlaceTool | null
  readonly onPickPlaceTool: (tool: PlaceTool | null) => void
  readonly onSpawnSwitch: (bits: 1 | 2 | 4 | 8) => void
  readonly onSpawnButton: () => void
  readonly onSpawnSevenSeg: (kind: 'CC' | 'CA') => void
  readonly onSpawnIC: (def: AnyICDef) => void
}

function Section({
  title,
  count,
  open,
  onToggle,
  children,
}: {
  title: string
  count?: number
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <div className="border-b border-white/[0.06] pb-2.5 last:border-b-0">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-200"
      >
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 text-[10px] text-slate-500">{open ? '▾' : '▸'}</span>
          {title}
        </span>
        {count !== undefined && <span className="font-mono text-[10px] font-normal text-slate-500">{count}</span>}
      </button>
      {open && <div className="mt-1.5">{children}</div>}
    </div>
  )
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  removing,
  onToggleRemove,
  placingBoard,
  onTogglePlaceBoard,
  placingRail,
  onTogglePlaceRail,
  selectedBoard,
  canRestoreTop,
  canRestoreBottom,
  onRotateBoard,
  onDuplicateBoard,
  onDeleteBoard,
  onRestoreRail,
  wireTool,
  onPickWire,
  placeTool,
  onPickPlaceTool,
  onSpawnSwitch,
  onSpawnButton,
  onSpawnSevenSeg,
  onSpawnIC,
}: SidebarProps) {
  const [tab, setTab] = useState<SidebarTab>('all')
  const [query, setQuery] = useState('')
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    power: true,
    wires: true,
    passives: true,
    io: true,
    gates: true,
    reg_bus: true,
    alu_cnt: true,
    mux_dec: true,
    mem_tmr: true,
  })
  const searchRef = useRef<HTMLInputElement>(null)

  const toggleSection = (key: string) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }))

  const q = query.trim().toLowerCase()
  const searching = q.length > 0

  const allICs = useMemo(() => listICDefs(), [])

  const filteredICs = useMemo(() => {
    if (!q) return allICs
    return allICs.filter(
      (ic) =>
        ic.id.toLowerCase().includes(q) ||
        ic.name.toLowerCase().includes(q) ||
        ic.category.toLowerCase().includes(q),
    )
  }, [allICs, q])

  const matchPower = !q || 'power +5v 5v gnd 0v supply'.includes(q)
  const matchWires = !q || 'wire jumper cable'.includes(q) || WIRE_COLORS.some((w) => w.name.toLowerCase().includes(q))
  const matchingResistors = useMemo(
    () =>
      !q || 'resistor ohm'.includes(q)
        ? STANDARD_RESISTORS
        : STANDARD_RESISTORS.filter((v) => formatOhms(v).toLowerCase().includes(q) || String(v).includes(q)),
    [q],
  )
  const matchingCaps = useMemo(
    () =>
      !q || 'capacitor cap uf pf nf farad'.includes(q)
        ? STANDARD_CAPACITORS
        : STANDARD_CAPACITORS.filter(
            (v) =>
              CAPACITOR_LABEL[v].label.toLowerCase().includes(q) ||
              v.toLowerCase().includes(q) ||
              CAPACITOR_LABEL[v].code.toLowerCase().includes(q),
          ),
    [q],
  )
  const matchingPots = useMemo(
    () =>
      !q || 'potentiometer pot variable resistor trim knob'.includes(q)
        ? STANDARD_POTS
        : STANDARD_POTS.filter((v) => formatOhms(v).toLowerCase().includes(q)),
    [q],
  )
  const matchingLeds = useMemo(
    () =>
      !q || 'led light diode'.includes(q)
        ? LED_COLORS
        : LED_COLORS.filter((l) => l.name.toLowerCase().includes(q)),
    [q],
  )
  const matchSwitches = !q || 'dip switch toggle input button tact push spdt slide'.includes(q)
  const matchSevenSeg = !q || '7-segment 7seg seven segment display digit 5161as 5161bs cathode anode cc ca'.includes(q)

  const showParts = tab === 'all' || tab === 'parts' || searching
  const showICs = tab === 'all' || tab === 'ics' || searching

  if (collapsed) {
    return (
      <div
        className="fixed left-4 top-14 z-30 flex flex-col gap-2 rounded-xl border border-white/10 bg-[#14171d]/90 p-1.5 text-xs text-slate-200 shadow-lg backdrop-blur"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          title="Expand sidebar"
          className="rounded-lg bg-white/5 px-2.5 py-1.5 hover:bg-white/10"
          onClick={onToggleCollapse}
        >
          »
        </button>
        <button
          title="Remove tool (X)"
          className={`rounded-lg px-2.5 py-1.5 font-mono ${removing ? 'bg-red-500/30 text-red-200 ring-1 ring-red-400/70' : 'bg-white/5 hover:bg-white/10'}`}
          onClick={onToggleRemove}
        >
          ✕
        </button>
        <button
          title="Add Breadboard"
          className={`rounded-lg px-2.5 py-1.5 font-mono ${placingBoard ? 'bg-sky-500/30 text-sky-200 ring-1 ring-sky-400/70' : 'bg-white/5 hover:bg-white/10'}`}
          onClick={onTogglePlaceBoard}
        >
          +B
        </button>
      </div>
    )
  }

  return (
    <aside
      data-ui-scroll
      className="fixed bottom-4 left-4 top-14 z-30 flex w-64 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#14171d]/92 text-xs text-slate-200 shadow-2xl backdrop-blur-md"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Pinned Top Dock: Quick Actions + Search + Category Tabs */}
      <div className="flex shrink-0 flex-col gap-2 border-b border-white/10 bg-[#111318]/90 p-3">
        <div className="flex items-center gap-1.5">
          <button
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 font-medium transition-colors ${
              removing
                ? 'bg-red-500/30 text-red-200 ring-1 ring-red-400/70'
                : 'bg-white/[0.06] text-slate-300 hover:bg-white/10'
            }`}
            onClick={onToggleRemove}
            title="Remove any IC, wire, component, or power rail (X)"
          >
            <span>{removing ? 'Removing' : 'Remove'}</span>
            <span className="rounded bg-black/30 px-1 text-[10px] text-slate-400">X</span>
          </button>

          <button
            className={`flex-1 rounded-lg px-2 py-1.5 font-medium transition-colors ${
              placingBoard
                ? 'bg-sky-500/30 text-sky-200 ring-1 ring-sky-400/70'
                : 'bg-white/[0.06] text-slate-300 hover:bg-white/10'
            }`}
            onClick={onTogglePlaceBoard}
            title="Spawn and magnetically snap a new breadboard"
          >
            {placingBoard ? 'Snap…' : '+ Board'}
          </button>

          <button
            className={`flex-1 rounded-lg px-2 py-1.5 font-medium transition-colors ${
              placingRail
                ? 'bg-amber-500/30 text-amber-200 ring-1 ring-amber-400/70'
                : 'bg-white/[0.06] text-slate-300 hover:bg-white/10'
            }`}
            onClick={onTogglePlaceRail}
            title="Spawn a standalone rotatable 2-line Bus / Power Strip (press R to rotate 90°)"
          >
            {placingRail ? 'Snap…' : '+ Strip'}
          </button>

          <button
            title="Collapse sidebar"
            className="rounded-lg bg-white/[0.05] px-2 py-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            onClick={onToggleCollapse}
          >
            «
          </button>
        </div>

        {/* Contextual Selected Board Actions */}
        {selectedBoard && (
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-sky-500/10 p-1.5 ring-1 ring-sky-400/25">
            <span className="mr-auto font-mono text-[10px] text-sky-300">
              {selectedBoard.kind === 'rail' ? `Strip ${selectedBoard.id}` : `Board ${selectedBoard.id}`}
            </span>
            {selectedBoard.kind === 'rail' && (
              <button
                className="rounded bg-amber-500/25 px-2 py-0.5 text-[11px] text-amber-200 hover:bg-amber-500/35"
                title="Rotate bus strip 90° (R)"
                onClick={() => onRotateBoard(selectedBoard.id)}
              >
                Rotate 90°
              </button>
            )}
            <button
              className="rounded bg-white/10 px-2 py-0.5 text-[11px] hover:bg-white/20"
              onClick={() => onDuplicateBoard(selectedBoard.id)}
            >
              Duplicate
            </button>
            <button
              className="rounded bg-red-500/20 px-2 py-0.5 text-[11px] text-red-300 hover:bg-red-500/30"
              onClick={() => onDeleteBoard(selectedBoard.id)}
            >
              Del
            </button>
            {selectedBoard.kind !== 'rail' && !selectedBoard.topRail && (
              <button
                disabled={!canRestoreTop}
                className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] hover:bg-white/20 disabled:opacity-35"
                onClick={() => onRestoreRail(selectedBoard.id, 'top')}
              >
                +Top Rail
              </button>
            )}
            {selectedBoard.kind !== 'rail' && !selectedBoard.bottomRail && (
              <button
                disabled={!canRestoreBottom}
                className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] hover:bg-white/20 disabled:opacity-35"
                onClick={() => onRestoreRail(selectedBoard.id, 'bottom')}
              >
                +Bot Rail
              </button>
            )}
          </div>
        )}

        {/* Active tool hint */}
        {(placeTool || wireTool || removing || placingRail) && (
          <div className="rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[11px] leading-snug text-sky-200/90">
            {placingRail && 'Click to place Bus Strip. Press R to rotate horizontal/vertical. Esc exits.'}
            {removing && 'Hover & click any IC, wire, part, or rail to remove. Esc exits.'}
            {wireTool && 'Click hole → bend → double-click hole. ⌫ undo bend, Esc stop.'}
            {placeTool?.kind === 'power' && `Click any hole to plug ${placeTool.level === '1' ? '+5V' : 'GND'}. Esc exits.`}
            {placeTool?.kind === 'pot' && `Click a hole for the center wiper (uses 3 horizontal holes). Drag knob to turn.`}
            {placeTool?.kind === 'slide' && `Click a hole for the center common pin (3 horizontal holes). Click switch to flip.`}
            {placeTool && placeTool.kind !== 'power' && placeTool.kind !== 'pot' && placeTool.kind !== 'slide' &&
              (placeTool.start
                ? `Click second hole (${placeTool.kind === 'led' ? 'cathode −' : 'lead B'}).`
                : `Click first hole (${placeTool.kind === 'led' ? 'anode +' : 'lead A'}).`)}
          </div>
        )}

        {/* Search Input */}
        <div className="relative">
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ICs, resistors, LEDs…"
            className="w-full rounded-lg border border-white/10 bg-[#0d0f13] py-1.5 pl-2.5 pr-7 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-sky-400/70"
          />
          {searching && (
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              onClick={() => setQuery('')}
            >
              ✕
            </button>
          )}
        </div>

        {/* Category Filter Tabs */}
        {!searching && (
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0d0f13] p-0.5 text-[11px]">
            {(
              [
                ['all', 'All'],
                ['parts', 'Parts'],
                ['ics', `ICs (${allICs.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`rounded-md py-1 font-medium transition-colors ${
                  tab === id ? 'bg-white/12 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Scrollable Component Catalog */}
      <div className="sidebar-scroll flex-1 space-y-2.5 overflow-y-auto p-3">
        {showParts && matchPower && (
          <Section title="Power Supply" open={searching || openSections.power} onToggle={() => toggleSection('power')}>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                className={`rounded-lg px-2 py-1.5 text-center font-semibold ${
                  placeTool?.kind === 'power' && placeTool.level === '1'
                    ? 'bg-red-500/35 text-red-100 ring-1 ring-red-400'
                    : 'bg-red-500/15 text-red-300 hover:bg-red-500/25'
                }`}
                onClick={() =>
                  onPickPlaceTool(placeTool?.kind === 'power' && placeTool.level === '1' ? null : { kind: 'power', level: '1' })
                }
              >
                +5V Pin
              </button>
              <button
                className={`rounded-lg px-2 py-1.5 text-center font-semibold ${
                  placeTool?.kind === 'power' && placeTool.level === '0'
                    ? 'bg-blue-500/35 text-blue-100 ring-1 ring-blue-400'
                    : 'bg-blue-500/15 text-blue-300 hover:bg-blue-500/25'
                }`}
                onClick={() =>
                  onPickPlaceTool(placeTool?.kind === 'power' && placeTool.level === '0' ? null : { kind: 'power', level: '0' })
                }
              >
                GND Pin
              </button>
            </div>
          </Section>
        )}

        {showParts && matchWires && (
          <Section title="Jumper Wires" open={searching || openSections.wires} onToggle={() => toggleSection('wires')}>
            <div className="flex items-center justify-between gap-1 px-0.5">
              {WIRE_COLORS.map((w) => (
                <button
                  key={w.hex}
                  title={w.name}
                  className={`h-5 w-5 rounded-full ring-offset-2 ring-offset-[#14171d] transition-transform hover:scale-110 ${
                    wireTool === w.hex ? 'ring-2 ring-white' : 'ring-1 ring-white/15'
                  }`}
                  style={{ background: w.hex }}
                  onClick={() => onPickWire(w.hex)}
                />
              ))}
            </div>
          </Section>
        )}

        {showParts && (matchingResistors.length > 0 || matchingCaps.length > 0 || matchingPots.length > 0) && (
          <Section
            title="Passives"
            count={matchingResistors.length + matchingCaps.length + matchingPots.length}
            open={searching || openSections.passives}
            onToggle={() => toggleSection('passives')}
          >
            {matchingResistors.length > 0 && (
              <div>
                <div className="mb-1 text-[10px] text-slate-500">Resistors</div>
                <div className="grid grid-cols-3 gap-1">
                  {matchingResistors.map((ohms) => {
                    const active = placeTool?.kind === 'resistor' && placeTool.ohms === ohms
                    return (
                      <button
                        key={ohms}
                        className={`rounded-md py-1 text-center font-mono text-[11px] ${
                          active
                            ? 'bg-amber-500/30 text-amber-200 ring-1 ring-amber-400/70'
                            : 'bg-white/[0.06] text-slate-300 hover:bg-white/12'
                        }`}
                        onClick={() => onPickPlaceTool(active ? null : { kind: 'resistor', ohms })}
                      >
                        {formatOhms(ohms)}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {matchingCaps.length > 0 && (
              <div className={matchingResistors.length > 0 ? 'mt-2' : ''}>
                <div className="mb-1 text-[10px] text-slate-500">Capacitors</div>
                <div className="grid grid-cols-3 gap-1">
                  {matchingCaps.map((val) => {
                    const active = placeTool?.kind === 'capacitor' && placeTool.value === val
                    return (
                      <button
                        key={val}
                        className={`rounded-md py-1 text-center font-mono text-[11px] ${
                          active
                            ? 'bg-amber-500/30 text-amber-200 ring-1 ring-amber-400/70'
                            : 'bg-white/[0.06] text-slate-300 hover:bg-white/12'
                        }`}
                        onClick={() => onPickPlaceTool(active ? null : { kind: 'capacitor', value: val })}
                      >
                        {CAPACITOR_LABEL[val].label}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {matchingPots.length > 0 && (
              <div className={matchingResistors.length > 0 || matchingCaps.length > 0 ? 'mt-2' : ''}>
                <div className="mb-1 text-[10px] text-slate-500">Potentiometers (3-pin)</div>
                <div className="grid grid-cols-3 gap-1">
                  {matchingPots.map((maxOhms) => {
                    const active = placeTool?.kind === 'pot' && placeTool.maxOhms === maxOhms
                    return (
                      <button
                        key={maxOhms}
                        className={`rounded-md py-1 text-center font-mono text-[11px] ${
                          active
                            ? 'bg-sky-500/30 text-sky-200 ring-1 ring-sky-400/70'
                            : 'bg-white/[0.06] text-slate-300 hover:bg-white/12'
                        }`}
                        onClick={() => onPickPlaceTool(active ? null : { kind: 'pot', maxOhms })}
                      >
                        {formatOhms(maxOhms)}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </Section>
        )}

        {showParts && (matchingLeds.length > 0 || matchSwitches || matchSevenSeg) && (
          <Section title="Outputs & Controls" open={searching || openSections.io} onToggle={() => toggleSection('io')}>
            {matchingLeds.length > 0 && (
              <div>
                <div className="mb-1 text-[10px] text-slate-500">LEDs (anode + → cathode −)</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {matchingLeds.map((l) => {
                    const active = placeTool?.kind === 'led' && placeTool.color === l.color
                    return (
                      <button
                        key={l.color}
                        title={l.name}
                        className={`flex items-center justify-center gap-1 rounded-md py-1 text-[11px] ${
                          active ? 'bg-white/15 text-white ring-1 ring-white/70' : 'bg-white/[0.06] text-slate-300 hover:bg-white/12'
                        }`}
                        onClick={() => onPickPlaceTool(active ? null : { kind: 'led', color: l.color })}
                      >
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.hex }} />
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {matchSevenSeg && (
              <div className={matchingLeds.length > 0 ? 'mt-2' : ''}>
                <div className="mb-1 text-[10px] text-slate-500">7-Segment Displays (10p)</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    title="Common-Cathode (pins 3 & 8 -> GND, active HIGH)"
                    className="rounded-md bg-white/[0.06] px-2 py-1 text-center text-[11px] text-slate-200 hover:bg-white/12"
                    onClick={() => onSpawnSevenSeg('CC')}
                  >
                    7-Seg (CC)
                  </button>
                  <button
                    title="Common-Anode (pins 3 & 8 -> +5V, active LOW)"
                    className="rounded-md bg-white/[0.06] px-2 py-1 text-center text-[11px] text-slate-200 hover:bg-white/12"
                    onClick={() => onSpawnSevenSeg('CA')}
                  >
                    7-Seg (CA)
                  </button>
                </div>
              </div>
            )}

            {matchSwitches && (
              <div className={matchingLeds.length > 0 || matchSevenSeg ? 'mt-2' : ''}>
                <div className="mb-1 text-[10px] text-slate-500">Buttons &amp; Switches</div>
                <div className="mb-1.5 grid grid-cols-2 gap-1.5">
                  <button
                    className="rounded-md bg-white/[0.06] px-2 py-1 text-center text-[11px] text-slate-200 hover:bg-white/12"
                    onClick={onSpawnButton}
                  >
                    Push Button
                  </button>
                  <button
                    className={`rounded-md px-2 py-1 text-center text-[11px] ${
                      placeTool?.kind === 'slide'
                        ? 'bg-sky-500/30 text-sky-200 ring-1 ring-sky-400/70'
                        : 'bg-white/[0.06] text-slate-200 hover:bg-white/12'
                    }`}
                    onClick={() => onPickPlaceTool(placeTool?.kind === 'slide' ? null : { kind: 'slide' })}
                  >
                    SPDT Switch
                  </button>
                </div>
                <div className="mb-1 text-[10px] text-slate-500">DIP Switches</div>
                <div className="grid grid-cols-4 gap-1">
                  {SWITCH_SIZES.map((n) => (
                    <button
                      key={n}
                      className="rounded-md bg-white/[0.06] py-1 text-center font-mono text-[11px] text-slate-300 hover:bg-white/12"
                      onClick={() => onSpawnSwitch(n)}
                    >
                      ×{n}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Section>
        )}

        {showICs &&
          IC_GROUP_ORDER.map((group) => {
            const items = filteredICs.filter((ic) => group.categories.includes(ic.category))
            if (items.length === 0) return null
            return (
              <Section
                key={group.key}
                title={group.label}
                count={items.length}
                open={searching || openSections[group.key]}
                onToggle={() => toggleSection(group.key)}
              >
                <div className="flex flex-col gap-1">
                  {items.map((def) => (
                    <button
                      key={def.id}
                      title={`${def.id} — ${def.name}`}
                      className="group flex flex-col rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-left transition-colors hover:bg-white/12"
                      onClick={() => onSpawnIC(def)}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-100 group-hover:text-sky-200">
                          {def.id}
                        </span>
                        <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                          {def.pinsPerSide * 2}p{def.rowSpan === 6 ? ' wide' : ''}
                        </span>
                      </div>
                      <span className="truncate text-[10px] text-slate-400">{def.name}</span>
                    </button>
                  ))}
                </div>
              </Section>
            )
          })}

        {searching &&
          !matchPower &&
          !matchWires &&
          matchingResistors.length === 0 &&
          matchingCaps.length === 0 &&
          matchingPots.length === 0 &&
          matchingLeds.length === 0 &&
          !matchSwitches &&
          !matchSevenSeg &&
          filteredICs.length === 0 && (
            <div className="py-6 text-center text-slate-500">No components matching “{query}”.</div>
          )}
      </div>
    </aside>
  )
}
