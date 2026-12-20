import { useEffect, useRef, useState } from 'react'

const ROM_SIZE = 2048
const COLS = 16
const ROWS = ROM_SIZE / COLS

const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0')
const hex3 = (n: number) => n.toString(16).toUpperCase().padStart(3, '0')
const bin8 = (n: number) => {
  const s = n.toString(2).padStart(8, '0')
  return `${s.slice(0, 4)} ${s.slice(4)}`
}
const toAscii = (n: number) => (n >= 32 && n <= 126 ? String.fromCharCode(n) : '·')

export interface EepromModalProps {
  readonly instanceId: string
  readonly initialMemory: Uint8Array
  readonly onSave: (memory: Uint8Array) => void
  readonly onClose: () => void
}

/**
 * Interactive AT28C16 (2K × 8) EEPROM Programmer:
 * - Import raw `.bin` files directly into the 2048-byte memory array
 * - Export current ROM contents as `.bin`
 * - Manual hex editor with keyboard entry, arrow navigation, jump-to-address, and binary/ASCII inspector
 */
export function EepromModal({ instanceId, initialMemory, onSave, onClose }: EepromModalProps) {
  const [mem, setMem] = useState<Uint8Array>(() => new Uint8Array(initialMemory))
  const [selected, setSelected] = useState(0)
  const [nibble, setNibble] = useState<string | null>(null) // first hex digit while typing a byte
  const [jumpInput, setJumpInput] = useState('')
  const [status, setStatus] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const rowRefs = useRef<(HTMLDivElement | null)[]>([])

  // Keyboard navigation & direct hex editing inside the hex grid.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key === 'ArrowRight') { e.preventDefault(); setNibble(null); setSelected((s) => Math.min(ROM_SIZE - 1, s + 1)); return }
      if (e.key === 'ArrowLeft') { e.preventDefault(); setNibble(null); setSelected((s) => Math.max(0, s - 1)); return }
      if (e.key === 'ArrowDown') { e.preventDefault(); setNibble(null); setSelected((s) => Math.min(ROM_SIZE - 1, s + COLS)); return }
      if (e.key === 'ArrowUp') { e.preventDefault(); setNibble(null); setSelected((s) => Math.max(0, s - COLS)); return }

      if (/^[0-9a-fA-F]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        const digit = e.key.toUpperCase()
        if (nibble === null) {
          setNibble(digit)
        } else {
          const byteVal = parseInt(nibble + digit, 16)
          setMem((prev) => {
            const next = new Uint8Array(prev)
            next[selected] = byteVal
            return next
          })
          setNibble(null)
          setSelected((s) => Math.min(ROM_SIZE - 1, s + 1))
          setStatus(`Wrote 0x${hex2(byteVal)} to 0x${hex3(selected)}`)
        }
      }
    }
    addEventListener('keydown', onKeyDown)
    return () => removeEventListener('keydown', onKeyDown)
  }, [selected, nibble, onClose])

  const handleImportBin = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const buf = await file.arrayBuffer()
    const bytes = new Uint8Array(buf)
    const next = new Uint8Array(ROM_SIZE).fill(0xff)
    const count = Math.min(ROM_SIZE, bytes.length)
    next.set(bytes.subarray(0, count))
    setMem(next)
    setNibble(null)
    setSelected(0)
    const extra = bytes.length > ROM_SIZE ? ` (truncated from ${bytes.length})` : bytes.length < ROM_SIZE ? ' (rest padded 0xFF)' : ''
    setStatus(`Loaded ${count} bytes from ${file.name}${extra}`)
    e.target.value = ''
  }

  const handleExportBin = () => {
    const blob = new Blob([new Uint8Array(mem)], { type: 'application/octet-stream' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${instanceId}.bin`
    a.click()
    URL.revokeObjectURL(url)
    setStatus(`Exported ${ROM_SIZE} bytes to ${instanceId}.bin`)
  }

  const handleFill = (val: number) => {
    setMem(new Uint8Array(ROM_SIZE).fill(val))
    setNibble(null)
    setStatus(`Filled all ${ROM_SIZE} bytes with 0x${hex2(val)}`)
  }

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = parseInt(jumpInput.replace(/^0x/i, ''), 16)
    if (Number.isNaN(parsed) || parsed < 0 || parsed >= ROM_SIZE) {
      setStatus('Address must be 0x000–0x7FF')
      return
    }
    setSelected(parsed)
    setNibble(null)
    rowRefs.current[Math.floor(parsed / COLS)]?.scrollIntoView({ block: 'center' })
    setStatus(`Jumped to 0x${hex3(parsed)}`)
  }

  const selectedVal = mem[selected]

  return (
    <div
      data-ui-scroll
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#181b21] text-slate-200 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-semibold text-sky-300">{instanceId}</span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">AT28C16 · 2K×8 EEPROM</span>
            </div>
            <div className="mt-0.5 text-xs text-slate-400">
              Import a <code className="text-slate-300">.bin</code> image or click any cell and type 2 hex digits to edit manually.
            </div>
          </div>
          <button
            className="rounded-lg px-2.5 py-1 text-xs text-slate-400 hover:bg-white/10 hover:text-white"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 bg-[#14171c] px-5 py-2.5 text-xs">
          <input ref={fileRef} type="file" accept=".bin,.rom,.img,*/*" className="hidden" onChange={handleImportBin} />
          <button
            className="rounded-lg bg-sky-500/20 px-3 py-1.5 font-medium text-sky-200 ring-1 ring-sky-400/40 hover:bg-sky-500/30"
            onClick={() => fileRef.current?.click()}
          >
            Import .bin
          </button>
          <button
            className="rounded-lg bg-white/5 px-3 py-1.5 hover:bg-white/10"
            onClick={handleExportBin}
          >
            Export .bin
          </button>
          <button
            className="rounded-lg bg-white/5 px-2.5 py-1.5 text-slate-300 hover:bg-white/10"
            onClick={() => handleFill(0xff)}
          >
            Erase (0xFF)
          </button>
          <button
            className="rounded-lg bg-white/5 px-2.5 py-1.5 text-slate-300 hover:bg-white/10"
            onClick={() => handleFill(0x00)}
          >
            Zero (0x00)
          </button>

          <form onSubmit={handleJump} className="ml-auto flex items-center gap-1.5">
            <span className="text-slate-400">Addr:</span>
            <input
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              placeholder="0x000"
              className="w-20 rounded-md border border-slate-700 bg-[#101318] px-2 py-1 font-mono text-xs text-slate-200 outline-none focus:border-sky-400"
            />
            <button type="submit" className="rounded-md bg-white/5 px-2 py-1 hover:bg-white/10">
              Go
            </button>
          </form>
        </div>

        {/* Column headers */}
        <div className="grid grid-cols-[56px_repeat(16,1fr)_128px] items-center border-b border-slate-800/80 bg-[#14171c] px-4 py-1.5 font-mono text-[11px] text-slate-500">
          <span>ADDR</span>
          {Array.from({ length: COLS }, (_, c) => (
            <span key={c} className="text-center">+{c.toString(16).toUpperCase()}</span>
          ))}
          <span className="pl-3">ASCII</span>
        </div>

        {/* Scrollable 2K Hex Grid */}
        <div className="sidebar-scroll flex-1 overflow-y-auto px-4 py-1 font-mono text-xs">
          {Array.from({ length: ROWS }, (_, r) => {
            const base = r * COLS
            return (
              <div
                key={r}
                ref={(el) => { rowRefs.current[r] = el }}
                className="grid grid-cols-[56px_repeat(16,1fr)_128px] items-center py-0.5 hover:bg-white/[0.02]"
              >
                <span className="text-[11px] text-slate-500">0x{hex3(base)}</span>
                {Array.from({ length: COLS }, (_, c) => {
                  const addr = base + c
                  const val = mem[addr]
                  const isSel = addr === selected
                  const programmed = val !== 0xff
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => { setSelected(addr); setNibble(null) }}
                      className={`rounded px-0.5 py-0.5 text-center transition-colors ${
                        isSel
                          ? 'bg-sky-500 text-slate-950 font-bold ring-1 ring-sky-300'
                          : programmed
                            ? 'text-emerald-300 hover:bg-white/10'
                            : 'text-slate-500 hover:bg-white/10'
                      }`}
                    >
                      {isSel && nibble !== null ? `${nibble}_` : hex2(val)}
                    </button>
                  )
                })}
                <span className="pl-3 text-[11px] tracking-wider text-slate-500">
                  {Array.from({ length: COLS }, (_, c) => toAscii(mem[base + c])).join('')}
                </span>
              </div>
            )
          })}
        </div>

        {/* Selected Byte Inspector + Save Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-[#14171c] px-5 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 font-mono text-slate-300">
            <span>Addr <strong className="text-sky-300">0x{hex3(selected)}</strong></span>
            <span>Hex <strong className="text-emerald-300">0x{hex2(selectedVal)}</strong></span>
            <span>Bin <strong className="text-slate-200">{bin8(selectedVal)}</strong></span>
            <span>Dec <strong className="text-slate-200">{selectedVal}</strong></span>
            {status && <span className="font-sans text-slate-400">· {status}</span>}
          </div>

          <div className="flex items-center gap-2">
            <button
              className="rounded-lg bg-white/5 px-3 py-1.5 text-slate-300 hover:bg-white/10"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              className="rounded-lg bg-emerald-500 px-4 py-1.5 font-semibold text-slate-950 hover:bg-emerald-400"
              onClick={() => onSave(mem)}
            >
              Write to Chip
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
