import { Stack } from './Stack'

export type BoolOp = 'NOT' | 'AND' | 'XOR' | 'OR'

export type ExprToken =
  | { readonly type: 'VAR'; readonly value: string }
  | { readonly type: 'CONST'; readonly value: 0 | 1 }
  | { readonly type: 'OP'; readonly op: BoolOp }
  | { readonly type: 'LPAREN' }
  | { readonly type: 'RPAREN' }

export type ExprNode =
  | { readonly kind: 'var'; readonly name: string }
  | { readonly kind: 'const'; readonly value: boolean }
  | { readonly kind: 'not'; readonly operand: ExprNode }
  | { readonly kind: 'binary'; readonly op: 'AND' | 'OR' | 'XOR'; readonly left: ExprNode; readonly right: ExprNode }

export interface ParsedExpression {
  readonly raw: string
  readonly outputName: string
  readonly tokens: readonly ExprToken[]
  readonly postfix: readonly ExprToken[]
  readonly root: ExprNode
  readonly variables: readonly string[]
  readonly nodeCount: number
  readonly height: number
  readonly canonical: string
}

export interface TruthTableRow {
  readonly index: number
  readonly inputs: Readonly<Record<string, boolean>>
  readonly output: boolean
}

export interface TruthTable {
  readonly outputName: string
  readonly variables: readonly string[]
  readonly rows: readonly TruthTableRow[]
  readonly minterms: readonly number[]
  readonly sop: string
  readonly truncated: boolean
}

const PRECEDENCE: Record<BoolOp, number> = {
  NOT: 4,
  AND: 3,
  XOR: 2,
  OR: 1,
}

const RIGHT_ASSOC: ReadonlySet<BoolOp> = new Set(['NOT'])

/**
 * Tokenize a Boolean formula such as "(A & B) | !C" or "A AND B XOR NOT C".
 */
export function tokenizeBoolean(expr: string): ExprToken[] {
  const tokens: ExprToken[] = []
  let i = 0
  const n = expr.length

  while (i < n) {
    const ch = expr[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (ch === '(') {
      tokens.push({ type: 'LPAREN' })
      i++
      continue
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN' })
      i++
      continue
    }
    if (ch === '!' || ch === '~' || ch === '¬') {
      tokens.push({ type: 'OP', op: 'NOT' })
      i++
      continue
    }
    if (ch === '&' || ch === '*' || ch === '·') {
      tokens.push({ type: 'OP', op: 'AND' })
      i += ch === '&' && expr[i + 1] === '&' ? 2 : 1
      continue
    }
    if (ch === '|' || ch === '+') {
      tokens.push({ type: 'OP', op: 'OR' })
      i += ch === '|' && expr[i + 1] === '|' ? 2 : 1
      continue
    }
    if (ch === '^' || ch === '⊕') {
      tokens.push({ type: 'OP', op: 'XOR' })
      i++
      continue
    }
    if (ch === '0' || ch === '1') {
      tokens.push({ type: 'CONST', value: ch === '1' ? 1 : 0 })
      i++
      continue
    }
    if (/[A-Za-z_]/.test(ch)) {
      let end = i + 1
      while (end < n && /[A-Za-z0-9_]/.test(expr[end])) end++
      const word = expr.slice(i, end)
      const upper = word.toUpperCase()
      if (upper === 'NOT') tokens.push({ type: 'OP', op: 'NOT' })
      else if (upper === 'AND') tokens.push({ type: 'OP', op: 'AND' })
      else if (upper === 'OR') tokens.push({ type: 'OP', op: 'OR' })
      else if (upper === 'XOR') tokens.push({ type: 'OP', op: 'XOR' })
      else if (upper === 'TRUE') tokens.push({ type: 'CONST', value: 1 })
      else if (upper === 'FALSE') tokens.push({ type: 'CONST', value: 0 })
      else tokens.push({ type: 'VAR', value: word })
      i = end
      continue
    }

    throw new Error(`Unexpected character "${ch}" at position ${i + 1}.`)
  }

  return tokens
}

/**
 * Shunting-Yard Algorithm using our custom Stack<ExprToken> — O(N) time.
 * Converts infix Boolean tokens into Reverse Polish Notation (postfix).
 */
export function toPostfix(tokens: readonly ExprToken[]): ExprToken[] {
  if (tokens.length === 0) {
    throw new Error('Expression cannot be empty.')
  }

  const output: ExprToken[] = []
  const opStack = new Stack<ExprToken>()

  for (const tok of tokens) {
    if (tok.type === 'VAR' || tok.type === 'CONST') {
      output.push(tok)
    } else if (tok.type === 'OP') {
      while (!opStack.isEmpty) {
        const top = opStack.peek()!
        if (top.type !== 'OP') break
        const pTop = PRECEDENCE[top.op]
        const pCur = PRECEDENCE[tok.op]
        if (pTop > pCur || (pTop === pCur && !RIGHT_ASSOC.has(tok.op))) {
          output.push(opStack.pop()!)
        } else {
          break
        }
      }
      opStack.push(tok)
    } else if (tok.type === 'LPAREN') {
      opStack.push(tok)
    } else if (tok.type === 'RPAREN') {
      let foundLeft = false
      while (!opStack.isEmpty) {
        const top = opStack.pop()!
        if (top.type === 'LPAREN') {
          foundLeft = true
          break
        }
        output.push(top)
      }
      if (!foundLeft) {
        throw new Error('Mismatched closing parenthesis ")".')
      }
    }
  }

  while (!opStack.isEmpty) {
    const top = opStack.pop()!
    if (top.type === 'LPAREN') {
      throw new Error('Mismatched opening parenthesis "(".')
    }
    output.push(top)
  }

  return output
}

/**
 * Construct a Binary Expression Tree (AST) from postfix tokens using Stack<ExprNode> — O(N) time.
 */
export function buildExpressionTree(postfix: readonly ExprToken[]): ExprNode {
  const stack = new Stack<ExprNode>()

  for (const tok of postfix) {
    if (tok.type === 'VAR') {
      stack.push({ kind: 'var', name: tok.value })
    } else if (tok.type === 'CONST') {
      stack.push({ kind: 'const', value: tok.value === 1 })
    } else if (tok.type === 'OP') {
      if (tok.op === 'NOT') {
        const operand = stack.pop()
        if (!operand) throw new Error('Missing operand for NOT operator.')
        stack.push({ kind: 'not', operand })
      } else {
        const right = stack.pop()
        const left = stack.pop()
        if (!left || !right) throw new Error(`Missing operand for ${tok.op} operator.`)
        stack.push({ kind: 'binary', op: tok.op, left, right })
      }
    }
  }

  if (stack.size !== 1) {
    throw new Error('Invalid Boolean expression: check missing operators between operands.')
  }

  return stack.pop()!
}

/** Evaluate a Binary Expression Tree against a variable assignment — O(N) time. */
export function evaluateExpr(node: ExprNode, env: Readonly<Record<string, boolean>>): boolean {
  switch (node.kind) {
    case 'var':
      return Boolean(env[node.name])
    case 'const':
      return node.value
    case 'not':
      return !evaluateExpr(node.operand, env)
    case 'binary': {
      const l = evaluateExpr(node.left, env)
      const r = evaluateExpr(node.right, env)
      if (node.op === 'AND') return l && r
      if (node.op === 'OR') return l || r
      return l !== r
    }
  }
}

function collectVariables(node: ExprNode, out: Set<string>): void {
  if (node.kind === 'var') {
    out.add(node.name)
  } else if (node.kind === 'not') {
    collectVariables(node.operand, out)
  } else if (node.kind === 'binary') {
    collectVariables(node.left, out)
    collectVariables(node.right, out)
  }
}

function countNodes(node: ExprNode): number {
  if (node.kind === 'var' || node.kind === 'const') return 1
  if (node.kind === 'not') return 1 + countNodes(node.operand)
  return 1 + countNodes(node.left) + countNodes(node.right)
}

function treeHeight(node: ExprNode): number {
  if (node.kind === 'var' || node.kind === 'const') return 1
  if (node.kind === 'not') return 1 + treeHeight(node.operand)
  return 1 + Math.max(treeHeight(node.left), treeHeight(node.right))
}

const OP_SYMBOL: Record<'AND' | 'OR' | 'XOR', string> = {
  AND: '&',
  OR: '|',
  XOR: '^',
}

export function formatExpr(node: ExprNode, parentPrec = 0): string {
  if (node.kind === 'var') return node.name
  if (node.kind === 'const') return node.value ? '1' : '0'
  if (node.kind === 'not') {
    const inner = formatExpr(node.operand, PRECEDENCE.NOT)
    return `!${inner}`
  }
  const prec = PRECEDENCE[node.op]
  const text = `${formatExpr(node.left, prec)} ${OP_SYMBOL[node.op]} ${formatExpr(node.right, prec + 1)}`
  return prec < parentPrec ? `(${text})` : text
}

/** Format a single ExprToken for RPN/postfix display. */
export function formatToken(tok: ExprToken): string {
  if (tok.type === 'VAR') return tok.value
  if (tok.type === 'CONST') return String(tok.value)
  if (tok.type === 'LPAREN') return '('
  if (tok.type === 'RPAREN') return ')'
  if (tok.op === 'NOT') return '!'
  return OP_SYMBOL[tok.op]
}

/**
 * Full pipeline: optional `Y = ...` split -> Tokenize -> Shunting-Yard -> Binary Expression Tree AST.
 */
export function parseBooleanExpression(raw: string): ParsedExpression {
  const trimmed = raw.trim()
  if (!trimmed) {
    throw new Error('Enter a Boolean expression, e.g. Y = (A & B) | !C')
  }

  let outputName = 'Y'
  let body = trimmed
  const eqIdx = trimmed.indexOf('=')
  if (eqIdx !== -1) {
    const lhs = trimmed.slice(0, eqIdx).trim()
    body = trimmed.slice(eqIdx + 1).trim()
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(lhs)) {
      throw new Error(`Invalid output name "${lhs}" before "=".`)
    }
    outputName = lhs
  }

  const tokens = tokenizeBoolean(body)
  const postfix = toPostfix(tokens)
  const root = buildExpressionTree(postfix)

  const varSet = new Set<string>()
  collectVariables(root, varSet)
  const variables = [...varSet].sort()

  return {
    raw: trimmed,
    outputName,
    tokens,
    postfix,
    root,
    variables,
    nodeCount: countNodes(root),
    height: treeHeight(root),
    canonical: formatExpr(root),
  }
}

/**
 * Generate the 2^k Truth Table and canonical Sum-of-Products (SOP) form.
 * Caps variable enumeration at `maxVars` (default 6 -> 64 rows) to keep UI instant.
 */
export function generateTruthTable(parsed: ParsedExpression, maxVars = 6): TruthTable {
  const { variables, root, outputName } = parsed
  if (variables.length > maxVars) {
    return {
      outputName,
      variables,
      rows: [],
      minterms: [],
      sop: '',
      truncated: true,
    }
  }

  const rowCount = 1 << variables.length
  const rows: TruthTableRow[] = []
  const minterms: number[] = []
  const sopTerms: string[] = []

  for (let mask = 0; mask < rowCount; mask++) {
    const inputs: Record<string, boolean> = {}
    for (let i = 0; i < variables.length; i++) {
      const bit = (mask >> (variables.length - 1 - i)) & 1
      inputs[variables[i]] = bit === 1
    }
    const output = evaluateExpr(root, inputs)
    rows.push({ index: mask, inputs, output })
    if (output) {
      minterms.push(mask)
      if (variables.length > 0) {
        const term = variables.map((v) => (inputs[v] ? v : `!${v}`)).join(' & ')
        sopTerms.push(variables.length > 1 ? `(${term})` : term)
      }
    }
  }

  const sop =
    minterms.length === 0
      ? '0'
      : minterms.length === rowCount
        ? '1'
        : sopTerms.join(' | ')

  return {
    outputName,
    variables,
    rows,
    minterms,
    sop,
    truncated: false,
  }
}
