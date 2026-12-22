import { useMemo, useState } from 'react'
import {
  evaluateExpr,
  formatToken,
  generateTruthTable,
  parseBooleanExpression,
  type ExprNode,
} from '../dsa/ExpressionTree'

interface BooleanModalProps {
  onClose: () => void
}

const EXAMPLES = [
  { label: '2:1 Mux', expr: 'MUX = (A & !S) | (B & S)' },
  { label: 'Half Adder Sum', expr: 'S = A ^ B' },
  { label: 'Full Adder Carry', expr: 'Cout = (A & B) | (Cin & (A ^ B))' },
  { label: 'De Morgan NAND', expr: 'Y = !(A & B)' },
  { label: 'Majority (3-bit)', expr: 'M = (A & B) | (B & C) | (A & C)' },
]

interface LayoutNode {
  id: number
  node: ExprNode
  label: string
  sub: string
  x: number
  y: number
  parentId?: number
  active?: boolean
}

function layoutTree(root: ExprNode, env: Readonly<Record<string, boolean>> | null): {
  nodes: LayoutNode[]
  width: number
  height: number
} {
  let nextId = 0
  let leafIdx = 0
  const nodes: LayoutNode[] = []
  const X_STEP = 68
  const Y_STEP = 66
  const PAD_X = 44
  const PAD_Y = 38

  const walk = (node: ExprNode, depth: number, parentId?: number): number => {
    const id = nextId++
    const active = env ? evaluateExpr(node, env) : undefined
    let x: number

    if (node.kind === 'var' || node.kind === 'const') {
      x = PAD_X + leafIdx * X_STEP
      leafIdx++
      nodes.push({
        id,
        node,
        label: node.kind === 'var' ? node.name : node.value ? '1' : '0',
        sub: node.kind === 'var' ? 'VAR' : 'CONST',
        x,
        y: PAD_Y + depth * Y_STEP,
        parentId,
        active,
      })
      return x
    }

    if (node.kind === 'not') {
      const childX = walk(node.operand, depth + 1, id)
      x = childX
      nodes.push({
        id,
        node,
        label: 'NOT',
        sub: '!',
        x,
        y: PAD_Y + depth * Y_STEP,
        parentId,
        active,
      })
      return x
    }

    const lx = walk(node.left, depth + 1, id)
    const rx = walk(node.right, depth + 1, id)
    x = (lx + rx) / 2
    nodes.push({
      id,
      node,
      label: node.op,
      sub: node.op === 'AND' ? '&' : node.op === 'OR' ? '|' : '^',
      x,
      y: PAD_Y + depth * Y_STEP,
      parentId,
      active,
    })
    return x
  }

  walk(root, 0)
  const maxX = Math.max(...nodes.map((n) => n.x), 180)
  const maxY = Math.max(...nodes.map((n) => n.y), 100)
  return { nodes, width: maxX + PAD_X, height: maxY + PAD_Y }
}

function nodeColors(node: ExprNode, active?: boolean): { fill: string; stroke: string; text: string } {
  if (active === true) return { fill: '#064e3b', stroke: '#34d399', text: '#a7f3d0' }
  if (active === false) return { fill: '#1e293b', stroke: '#475569', text: '#94a3b8' }

  if (node.kind === 'var') return { fill: '#0f2922', stroke: '#10b981', text: '#6ee7b7' }
  if (node.kind === 'const') return { fill: '#1e293b', stroke: '#64748b', text: '#cbd5e1' }
  if (node.kind === 'not') return { fill: '#3b1224', stroke: '#f43f5e', text: '#fda4af' }
  if (node.op === 'AND') return { fill: '#0c243b', stroke: '#38bdf8', text: '#7dd3fc' }
  if (node.op === 'OR') return { fill: '#261442', stroke: '#a78bfa', text: '#ddd6fe' }
  return { fill: '#3b240c', stroke: '#f59e0b', text: '#fde68a' }
}

export function BooleanModal({ onClose }: BooleanModalProps) {
  const [input, setInput] = useState(EXAMPLES[0].expr)
  const [selectedRowIdx, setSelectedRowIdx] = useState<number | null>(null)

  const result = useMemo(() => {
    try {
      const parsed = parseBooleanExpression(input)
      const table = generateTruthTable(parsed)
      return { parsed, table, error: null as string | null }
    } catch (err) {
      return { parsed: null, table: null, error: err instanceof Error ? err.message : String(err) }
    }
  }, [input])

  const selectedEnv =
    result.table && selectedRowIdx !== null && result.table.rows[selectedRowIdx]
      ? result.table.rows[selectedRowIdx].inputs
      : null

  const astLayout = useMemo(() => {
    if (!result.parsed) return null
    return layoutTree(result.parsed.root, selectedEnv)
  }, [result.parsed, selectedEnv])

  const nodeById = useMemo(() => {
    const m = new Map<number, LayoutNode>()
    if (astLayout) {
      for (const n of astLayout.nodes) m.set(n.id, n)
    }
    return m
  }, [astLayout])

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
              <h2 className="text-sm font-semibold text-white">Boolean Expression Parser &amp; Truth Table</h2>
              <span className="rounded bg-violet-500/20 px-1.5 py-0.5 font-mono text-[10px] text-violet-300">
                Shunting-Yard Stack + Binary AST · O(N)
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Operators: <code className="text-slate-300">! ~ NOT</code> &gt;{' '}
              <code className="text-slate-300">&amp; * AND</code> &gt;{' '}
              <code className="text-slate-300">^ XOR</code> &gt;{' '}
              <code className="text-slate-300">| + OR</code> · Click any truth table row to trace live AST evaluation
            </p>
          </div>
          <button
            className="rounded-lg px-2 py-1 text-slate-400 hover:bg-white/10 hover:text-white"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        {/* Formula Input + Quick Examples */}
        <div className="border-b border-white/10 bg-black/20 px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value)
                setSelectedRowIdx(null)
              }}
              placeholder="e.g. Y = (A & B) | !C"
              className="flex-1 rounded-lg border border-white/10 bg-[#0d1015] px-3 py-2 font-mono text-sm text-white outline-none focus:border-sky-400/60"
            />
            {selectedRowIdx !== null && (
              <button
                className="rounded-lg bg-white/8 px-2.5 py-2 text-xs text-slate-300 hover:bg-white/15"
                onClick={() => setSelectedRowIdx(null)}
              >
                Clear Trace
              </button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] uppercase tracking-wider text-slate-500">Examples:</span>
            {EXAMPLES.map((ex) => (
              <button
                key={ex.label}
                className="rounded-md border border-white/8 bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-300 hover:border-sky-400/40 hover:bg-sky-500/15 hover:text-sky-200"
                onClick={() => {
                  setInput(ex.expr)
                  setSelectedRowIdx(null)
                }}
              >
                {ex.label}
              </button>
            ))}
          </div>
          {result.error && (
            <div className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs text-red-300">
              {result.error}
            </div>
          )}
        </div>

        {/* Main Split Body: Left = AST + Postfix, Right = Truth Table */}
        {result.parsed && result.table && astLayout && (
          <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-white/10 md:grid-cols-12 md:divide-x md:divide-y-0">
            {/* Left: Postfix + Binary Expression Tree SVG */}
            <div data-ui-scroll className="flex flex-col overflow-auto p-4 md:col-span-7">
              <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="rounded bg-white/[0.06] px-2 py-1 text-slate-300">
                  Vars: <strong className="text-white">{result.parsed.variables.length}</strong>
                </span>
                <span className="rounded bg-white/[0.06] px-2 py-1 text-slate-300">
                  AST Nodes: <strong className="text-white">{result.parsed.nodeCount}</strong>
                </span>
                <span className="rounded bg-white/[0.06] px-2 py-1 text-slate-300">
                  Height: <strong className="text-white">{result.parsed.height}</strong>
                </span>
                <span className="rounded bg-white/[0.06] px-2 py-1 text-slate-300">
                  Minterms:{' '}
                  <strong className="font-mono text-emerald-300">
                    Σm({result.table.minterms.join(', ')})
                  </strong>
                </span>
              </div>

              {/* Shunting-Yard Postfix (RPN) Tokens */}
              <div className="mb-3 rounded-lg border border-white/8 bg-black/25 p-2.5">
                <div className="mb-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  Shunting-Yard Postfix (RPN) Output
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {result.parsed.postfix.map((tok, i) => (
                    <span
                      key={i}
                      className={`rounded px-2 py-0.5 font-mono text-xs ${
                        tok.type === 'OP'
                          ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/30'
                          : 'bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-400/30'
                      }`}
                    >
                      {formatToken(tok)}
                    </span>
                  ))}
                </div>
              </div>

              {/* Binary Expression Tree SVG */}
              <div className="flex-1 overflow-auto rounded-xl border border-white/8 bg-[#0b0e14] p-2">
                <div className="mb-1 flex items-center justify-between px-2 pt-1 text-[10px] text-slate-400">
                  <span className="uppercase tracking-wider">Binary Expression Tree (AST)</span>
                  {selectedEnv && (
                    <span className="font-mono text-emerald-300">
                      Tracing Row #{selectedRowIdx}
                    </span>
                  )}
                </div>
                <svg
                  width="100%"
                  viewBox={`0 0 ${astLayout.width} ${astLayout.height}`}
                  className="min-h-[220px] w-full"
                >
                  {/* Edges */}
                  {astLayout.nodes.map((n) => {
                    if (n.parentId === undefined) return null
                    const parent = nodeById.get(n.parentId)
                    if (!parent) return null
                    const edgeColor =
                      n.active === true ? '#34d399' : n.active === false ? '#475569' : '#334155'
                    return (
                      <line
                        key={`e-${n.id}`}
                        x1={parent.x}
                        y1={parent.y + 18}
                        x2={n.x}
                        y2={n.y - 18}
                        stroke={edgeColor}
                        strokeWidth={n.active === true ? 2.2 : 1.5}
                      />
                    )
                  })}
                  {/* Nodes */}
                  {astLayout.nodes.map((n) => {
                    const c = nodeColors(n.node, n.active)
                    return (
                      <g key={n.id} transform={`translate(${n.x}, ${n.y})`}>
                        <rect
                          x={-26}
                          y={-18}
                          width={52}
                          height={36}
                          rx={9}
                          fill={c.fill}
                          stroke={c.stroke}
                          strokeWidth={1.6}
                        />
                        <text
                          y={n.active !== undefined ? -2 : 4}
                          textAnchor="middle"
                          fill={c.text}
                          fontSize={11}
                          fontWeight={700}
                          fontFamily="ui-monospace, SFMono-Regular, monospace"
                        >
                          {n.label}
                        </text>
                        {n.active !== undefined && (
                          <text
                            y={11}
                            textAnchor="middle"
                            fill={n.active ? '#6ee7b7' : '#94a3b8'}
                            fontSize={9}
                            fontFamily="ui-monospace, SFMono-Regular, monospace"
                          >
                            = {n.active ? '1' : '0'}
                          </text>
                        )}
                      </g>
                    )
                  })}
                </svg>
              </div>

              {/* Sum of Products */}
              {!result.table.truncated && (
                <div className="mt-3 rounded-lg border border-white/8 bg-black/25 px-3 py-2 text-[11px]">
                  <span className="text-slate-400">Canonical SOP: </span>
                  <span className="font-mono text-slate-200">
                    {result.table.outputName} = {result.table.sop}
                  </span>
                </div>
              )}
            </div>

            {/* Right: Truth Table */}
            <div data-ui-scroll className="flex flex-col overflow-auto p-4 md:col-span-5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  Truth Table ({result.table.rows.length} rows)
                </span>
                <span className="text-[10px] text-slate-500">Click row to highlight AST</span>
              </div>
              {result.table.truncated ? (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  Truth table enumeration is capped at 6 variables (64 rows). Current expression has{' '}
                  {result.table.variables.length} variables.
                </div>
              ) : (
                <div className="overflow-auto rounded-lg border border-white/10">
                  <table className="w-full border-collapse text-center font-mono text-xs">
                    <thead>
                      <tr className="border-b border-white/10 bg-white/[0.04] text-[11px] text-slate-400">
                        <th className="px-2 py-1.5 text-left font-normal">#</th>
                        {result.table.variables.map((v) => (
                          <th key={v} className="px-2 py-1.5 font-semibold text-slate-200">
                            {v}
                          </th>
                        ))}
                        <th className="border-l border-white/10 px-3 py-1.5 font-semibold text-sky-300">
                          {result.table.outputName}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {result.table.rows.map((row) => {
                        const isSel = selectedRowIdx === row.index
                        return (
                          <tr
                            key={row.index}
                            onClick={() => setSelectedRowIdx(isSel ? null : row.index)}
                            className={`cursor-pointer transition-colors ${
                              isSel
                                ? 'bg-sky-500/20'
                                : row.output
                                  ? 'bg-emerald-500/[0.06] hover:bg-emerald-500/15'
                                  : 'hover:bg-white/[0.05]'
                            }`}
                          >
                            <td className="px-2 py-1 text-left text-[10px] text-slate-500">{row.index}</td>
                            {result.table.variables.map((v) => (
                              <td
                                key={v}
                                className={`px-2 py-1 ${row.inputs[v] ? 'text-slate-100' : 'text-slate-500'}`}
                              >
                                {row.inputs[v] ? '1' : '0'}
                              </td>
                            ))}
                            <td className="border-l border-white/10 px-3 py-1 font-bold">
                              <span
                                className={`inline-block rounded px-1.5 py-0.5 text-[11px] ${
                                  row.output
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-white/5 text-slate-500'
                                }`}
                              >
                                {row.output ? '1' : '0'}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
