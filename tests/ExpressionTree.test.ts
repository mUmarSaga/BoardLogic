import { describe, expect, it } from 'vitest'
import {
  evaluateExpr,
  formatToken,
  generateTruthTable,
  parseBooleanExpression,
} from '../src/dsa/ExpressionTree'

describe('ExpressionTree (Shunting-Yard Stack + Binary AST)', () => {
  it('enforces standard precedence: NOT > AND > XOR > OR', () => {
    // A | B & !C  ===  A | (B & (!C))
    const parsed = parseBooleanExpression('A | B & !C')
    expect(parsed.postfix.map(formatToken)).toEqual(['A', 'B', 'C', '!', '&', '|'])
    expect(evaluateExpr(parsed.root, { A: false, B: true, C: false })).toBe(true)
    expect(evaluateExpr(parsed.root, { A: false, B: true, C: true })).toBe(false)
    expect(evaluateExpr(parsed.root, { A: true, B: false, C: true })).toBe(true)
  })

  it('respects parentheses and right-associative unary NOT', () => {
    const parsed = parseBooleanExpression('Y = !!(A | B) & C')
    expect(parsed.outputName).toBe('Y')
    expect(evaluateExpr(parsed.root, { A: true, B: false, C: true })).toBe(true)
    expect(evaluateExpr(parsed.root, { A: false, B: false, C: true })).toBe(false)
    expect(evaluateExpr(parsed.root, { A: true, B: true, C: false })).toBe(false)
  })

  it('supports keyword operators (AND, OR, XOR, NOT) and constants', () => {
    const parsed = parseBooleanExpression('S = A XOR B AND NOT 0')
    expect(parsed.outputName).toBe('S')
    expect(parsed.variables).toEqual(['A', 'B'])
    const tt = generateTruthTable(parsed)
    expect(tt.rows.map((r) => r.output)).toEqual([false, true, true, false])
    expect(tt.minterms).toEqual([1, 2])
  })

  it('generates accurate 2^k truth table and SOP for a 2-to-1 Multiplexer', () => {
    const parsed = parseBooleanExpression('MUX = (A & !S) | (B & S)')
    const tt = generateTruthTable(parsed)
    expect(tt.variables).toEqual(['A', 'B', 'S'])
    expect(tt.rows).toHaveLength(8)
    for (const row of tt.rows) {
      const expected = row.inputs.S ? row.inputs.B : row.inputs.A
      expect(row.output).toBe(expected)
    }
    expect(tt.minterms).toEqual([3, 4, 6, 7])
    expect(tt.sop).toContain('!A & B & S')
  })

  it('computes nodeCount and tree height accurately', () => {
    // (A & B) | !C -> OR(AND(A, B), NOT(C)) -> 6 nodes, height 3
    const parsed = parseBooleanExpression('(A & B) | !C')
    expect(parsed.nodeCount).toBe(6)
    expect(parsed.height).toBe(3)
  })

  it('throws clear errors for malformed expressions', () => {
    expect(() => parseBooleanExpression('')).toThrow()
    expect(() => parseBooleanExpression('(A & B')).toThrow(/parenthesis/i)
    expect(() => parseBooleanExpression('A & B)')).toThrow(/parenthesis/i)
    expect(() => parseBooleanExpression('A &')).toThrow(/operand/i)
    expect(() => parseBooleanExpression('A B')).toThrow(/operators/i)
    expect(() => parseBooleanExpression('A $ B')).toThrow(/Unexpected character/i)
  })
})
