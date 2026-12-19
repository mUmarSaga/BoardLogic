/**
 * Generic Binary Min-Heap Priority Queue.
 * Comparator returns < 0 when `a` has higher priority (comes out earlier) than `b`.
 */
export class MinHeap<T> {
  private readonly items: T[] = []

  constructor(private readonly compare: (a: T, b: T) => number) {}

  get size(): number {
    return this.items.length
  }

  get isEmpty(): boolean {
    return this.items.length === 0
  }

  peek(): T | undefined {
    return this.items[0]
  }

  push(item: T): void {
    this.items.push(item)
    this.siftUp(this.items.length - 1)
  }

  pop(): T | undefined {
    const count = this.items.length
    if (count === 0) return undefined
    const top = this.items[0]
    const last = this.items.pop()!
    if (count > 1) {
      this.items[0] = last
      this.siftDown(0)
    }
    return top
  }

  clear(): void {
    this.items.length = 0
  }

  /** Return a sorted snapshot copy without mutating the heap (useful for DSA inspectors). */
  toSortedArray(): T[] {
    return [...this.items].sort(this.compare)
  }

  private siftUp(index: number): void {
    let i = index
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (this.compare(this.items[i], this.items[parent]) >= 0) break
      const tmp = this.items[i]
      this.items[i] = this.items[parent]
      this.items[parent] = tmp
      i = parent
    }
  }

  private siftDown(index: number): void {
    let i = index
    const n = this.items.length
    while (true) {
      const left = (i << 1) + 1
      const right = left + 1
      let smallest = i

      if (left < n && this.compare(this.items[left], this.items[smallest]) < 0) {
        smallest = left
      }
      if (right < n && this.compare(this.items[right], this.items[smallest]) < 0) {
        smallest = right
      }
      if (smallest === i) break

      const tmp = this.items[i]
      this.items[i] = this.items[smallest]
      this.items[smallest] = tmp
      i = smallest
    }
  }
}
