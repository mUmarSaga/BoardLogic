import { describe, expect, it } from 'vitest'
import { DisjointSet } from '../src/dsa/DisjointSet'

describe('DisjointSet', () => {
  it('merges disjoint elements and reports connectivity accurately', () => {
    const dsu = new DisjointSet<string>()
    dsu.makeSet('a')
    dsu.makeSet('b')
    dsu.makeSet('c')

    expect(dsu.connected('a', 'b')).toBe(false)
    expect(dsu.union('a', 'b')).toBe(true)
    expect(dsu.connected('a', 'b')).toBe(true)
    expect(dsu.connected('a', 'c')).toBe(false)

    // Duplicate union is a no-op returning false.
    expect(dsu.union('a', 'b')).toBe(false)
    expect(dsu.union('a', 'a')).toBe(false)
  })

  it('chains unions transitively and groups elements cleanly', () => {
    const dsu = new DisjointSet<string>()
    dsu.union('h1', 'h2')
    dsu.union('h3', 'h4')
    dsu.union('h2', 'h4')
    dsu.makeSet('isolated')

    expect(dsu.connected('h1', 'h3')).toBe(true)
    expect(dsu.connected('h1', 'isolated')).toBe(false)

    const groups = [...dsu.groups().values()].map((g) => g.sort())
    expect(groups).toHaveLength(2)
    expect(groups).toContainEqual(['h1', 'h2', 'h3', 'h4'])
    expect(groups).toContainEqual(['isolated'])
  })

  it('handles deep chains iteratively without stack overflow', () => {
    const dsu = new DisjointSet<number>()
    const n = 5000
    for (let i = 1; i < n; i++) {
      dsu.union(i - 1, i)
    }
    expect(dsu.size).toBe(n)
    expect(dsu.connected(0, n - 1)).toBe(true)
  })
})
