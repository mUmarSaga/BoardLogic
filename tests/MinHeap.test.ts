import { describe, expect, it } from 'vitest'
import { MinHeap } from '../src/dsa/MinHeap'

describe('MinHeap', () => {
  it('returns undefined when empty', () => {
    const heap = new MinHeap<number>((a, b) => a - b)
    expect(heap.isEmpty).toBe(true)
    expect(heap.peek()).toBeUndefined()
    expect(heap.pop()).toBeUndefined()
  })

  it('pops items in ascending comparator order', () => {
    const heap = new MinHeap<number>((a, b) => a - b)
    const input = [42, 7, 19, 3, 88, 1, 19, 0, -5]
    for (const v of input) heap.push(v)

    expect(heap.size).toBe(input.length)
    expect(heap.peek()).toBe(-5)

    const out: number[] = []
    while (!heap.isEmpty) out.push(heap.pop()!)
    expect(out).toEqual([...input].sort((a, b) => a - b))
  })

  it('preserves deterministic tie-breaking with (timeNs, seq)', () => {
    type Ev = { timeNs: number; seq: number; label: string }
    const heap = new MinHeap<Ev>((a, b) => a.timeNs - b.timeNs || a.seq - b.seq)
    heap.push({ timeNs: 10, seq: 3, label: 'c' })
    heap.push({ timeNs: 5, seq: 2, label: 'first' })
    heap.push({ timeNs: 10, seq: 1, label: 'a' })
    heap.push({ timeNs: 10, seq: 2, label: 'b' })

    const labels: string[] = []
    while (!heap.isEmpty) labels.push(heap.pop()!.label)
    expect(labels).toEqual(['first', 'a', 'b', 'c'])
  })

  it('toSortedArray does not mutate heap state', () => {
    const heap = new MinHeap<number>((a, b) => a - b)
    heap.push(9)
    heap.push(2)
    heap.push(5)

    expect(heap.toSortedArray()).toEqual([2, 5, 9])
    expect(heap.size).toBe(3)
    expect(heap.peek()).toBe(2)
  })
})
