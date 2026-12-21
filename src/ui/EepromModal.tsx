import { useEffect, useRef, useState } from 'react'

const COLS = 16
const PAGE_SIZE = 2048 // 128 rows per page -> instant 60fps even for 64K AT28C512

const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0')
const formatAddr = (n: number, pad: number) => n.toString(16).toUpperCase().padStart(pad, '0')
const formatSize = (bytes: number) => (bytes >= 1024 ? `${bytes / 1024}K×8` : `${bytes}B`)
const bin8 = (n: number) => {
  const s = n.toString(2).padStart(8, '0')
  return `${s.slice(0, 4)} ${s.slice(4)}`
}
const toAscii = (n: number) => (n >= 32 && n <= 126 ? String.fromCharCode(n) : '·')

export interface EepromModalProps {
  readonly instanceId: string
  readonly chipId: string
  readonly chipName: string
  readonly initialMemory: Uint8Array
  /** Default erased byte value (0xFF for EEPROMs, 0x00 for SRAMs). */
  readonly blankByte?: number
  readonly onSave: (memory: Uint8Array) => void
  readonly onClose: () => void
}

/**
 * Generic Memory Programmer & Hex Editor for any byte-addressed EEPROM / SRAM chip
 * (AT28C16 2K, AT28C64 8K, AT28C128 16K, AT28C256 32K, AT28C512 64K, HM6264 8K, HM62256 32K).
 */
export function EepromModal({
  instanceId,
  chipId,
  chipName,
  initialMemory,
  blankByte = 0xff,
  onSave,
  onClose,
}: EepromModalProps) {
  const romSize = initialMemory.length
  const totalPages = Math.max(1, Math.ceil(romSize / PAGE_SIZE))
  const addrPad = romSize > 0x1000 ? 4 : 3

  const [mem, setMem] = useState<Uint8Array>(() => new Uint8Array(initialMemory))
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState(0)
  const [nibble, setNibble] = useState<string | null>(null)
  const [jumpInput, setJumpInput] = useState('')
  const [status, setStatus] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const rowRefs = useRef<(HTMLDivElement | null)[]>([])

  const pageStart = page * PAGE_SIZE
  const pageEnd = Math.min(romSize, pageStart + PAGE_SIZE)
  const pageRows = Math.ceil((pageEnd - pageStart) / COLS)

  const selectAddress = (addr: number) => {
    const clamped = Math.min(romSize - 1, Math.max(0, addr))
    const targetPage = Math.floor(clamped / PAGE_SIZE)
    setSelected(clamped)
    setNibble(null)
    if (targetPage !== page) setPage(targetPage)
  }

  // Keyboard navigation & direct hex editing inside the hex grid.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key === 'ArrowRight') { e.preventDefault(); selectAddress(selected + 1); return }
      if (e.key === 'ArrowLeft') { e.preventDefault(); selectAddress(selected - 1); return }
      if (e.key === 'ArrowDown') { e.preventDefault(); selectAddress(selected + COLS); return }
      if (e.key === 'ArrowUp') { e.preventDefault(); selectAddress(selected - COLS); return }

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
          setStatus(`Wrote 0x${hex2(byteVal)} to 0x${formatAddr(selected, addrPad)}`)
          selectAddress(selected + 1)
        }
      }
    }
    addEventListener('keydown', onKeyDown)
    return () => removeEventListener('keydown', onKeyDown)
  }, [selected, nibble, page, romSize, addrPad, onClose])

  const handleImportBin = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const buf = await file.arrayBuffer()
    const bytes = new Uint8Array(buf)
    const next = new Uint8Array(romSize).fill(blankByte)
    const count = Math.min(romSize, bytes.length)
    next.set(bytes.subarray(0, count))
    setMem(next)
    setNibble(null)
    setPage(0)
    setSelected(0)
    const extra =
      bytes.length > romSize
        ? ` (truncated from ${bytes.length})`
        : bytes.length < romSize
          ? ` (rest padded 0x${hex2(blankByte)})`
          : ''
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
    setStatus(`Exported ${romSize} bytes to ${instanceId}.bin`)
  }

  const handleFill = (val: number) => {
    setMem(new Uint8Array(romSize).fill(val))
    setNibble(null)
    setStatus(`Filled all ${romSize} bytes with 0x${hex2(val)}`)
  }

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = parseInt(jumpInput.replace(/^0x/i, ''), 16)
    if (Number.isNaN(parsed) || parsed < 0 || parsed >= romSize) {
      setStatus(`Address must be 0x${formatAddr(0, addrPad)}–0x${formatAddr(romSize - 1, addrPad)}`)
      return
    }
    const targetPage = Math.floor(parsed / PAGE_SIZE)
    const rowInPage = Math.floor((parsed % PAGE_SIZE) / COLS)
    setPage(targetPage)
    setSelected(parsed)
    setNibble(null)
    requestAnimationFrame(() => {
      rowRefs.current[rowInPage]?.scrollIntoView({ block: 'center' })
    })
    setStatus(`Jumped to 0x${formatAddr(parsed, addrPad)}`)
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
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">
                {chipId} · {formatSize(romSize)} · {chipName}
              </span>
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
            Fill 0xFF
          </button>
          <button
            className="rounded-lg bg-white/5 px-2.5 py-1.5 text-slate-300 hover:bg-white/10"
            onClick={() => handleFill(0x00)}
          >
            Fill 0x00
          </button>

          <form onSubmit={handleJump} className="ml-auto flex items-center gap-1.5">
            <span className="text-slate-400">Addr:</span>
            <input
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              placeholder={`0x${formatAddr(0, addrPad)}`}
              className="w-20 rounded-md border border-slate-700 bg-[#101318] px-2 py-1 font-mono text-xs text-slate-200 outline-none focus:border-sky-400"
            />
            <button type="submit" className="rounded-md bg-white/5 px-2 py-1 hover:bg-white/10">
              Go
            </button>
          </form>
        </div>

        {/* Pagination bar for chips larger than 2 KiB */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-b border-slate-800/80 bg-[#14171c] px-5 py-1.5 text-xs text-slate-400">
            <div className="flex items-center gap-1.5">
              <button
                disabled={page === 0}
                className="rounded bg-white/5 px-2 py-0.5 hover:bg-white/10 disabled:opacity-30"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                ◀ Prev 2K
              </button>
              <button
                disabled={page >= totalPages - 1}
                className="rounded bg-white/5 px-2 py-0.5 hover:bg-white/10 disabled:opacity-30"
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              >
                Next 2K ▶
              </button>
            </div>
            <span className="font-mono text-[11px]">
              Page {page + 1} / {totalPages} · 0x{formatAddr(pageStart, addrPad)}–0x{formatAddr(pageEnd - 1, addrPad)}
            </span>
          </div>
        )}

        {/* Column headers */}
        <div className="grid grid-cols-[64px_repeat(16,1fr)_128px] items-center border-b border-slate-800/80 bg-[#14171c] px-4 py-1.5 font-mono text-[11px] text-slate-500">
          <span>ADDR</span>
          {Array.from({ length: COLS }, (_, c) => (
            <span key={c} className="text-center">+{c.toString(16).toUpperCase()}</span>
          ))}
          <span className="pl-3">ASCII</span>
        </div>

        {/* Scrollable 2K Page Hex Grid */}
        <div className="sidebar-scroll flex-1 overflow-y-auto px-4 py-1 font-mono text-xs">
          {Array.from({ length: pageRows }, (_, r) => {
            const base = pageStart + r * COLS
            return (
              <div
                key={base}
                ref={(el) => { rowRefs.current[r] = el }}
                className="grid grid-cols-[64px_repeat(16,1fr)_128px] items-center py-0.5 hover:bg-white/[0.02]"
              >
                <span className="text-[11px] text-slate-500">0x{formatAddr(base, addrPad)}</span>
                {Array.from({ length: COLS }, (_, c) => {
                  const addr = base + c
                  if (addr >= romSize) return <span key={c} />
                  const val = mem[addr]
                  const isSel = addr === selected
                  const programmed = val !== blankByte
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
                  {Array.from({ length: Math.min(COLS, romSize - base) }, (_, c) => toAscii(mem[base + c])).join('')}
                </span>
              </div>
            )
          })}
        </div>

        {/* Selected Byte Inspector + Save Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-[#14171c] px-5 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 font-mono text-slate-300">
            <span>Addr <strong className="text-sky-300">0x{formatAddr(selected, addrPad)}</strong></span>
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
