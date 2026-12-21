/**
 * Generic Fixed-Capacity Circular Queue (Ring Buffer).
 * Supports O(1) push (overwriting the oldest entry once full) and O(1) indexed reads.
 * Used by BoardLogic's Digital Logic Analyzer to store sliding-window signal waveforms.
 */
export class CircularBuffer<T> {
  private readonly buffer: (T | undefined)[]
  private head = 0 // index of oldest element
  private count = 0

  constructor(readonly capacity: number) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new Error('CircularBuffer capacity must be a positive integer.')
    }
    this.buffer = new Array<T | undefined>(capacity)
  }

  get size(): number {
    return this.count
  }

  get isEmpty(): boolean {
    return this.count === 0
  }

  get isFull(): boolean {
    return this.count === this.capacity
  }

  /** Append `item` in O(1). If full, overwrites the oldest element and advances `head`. */
  push(item: T): void {
    const tail = (this.head + this.count) % this.capacity
    this.buffer[tail] = item
    if (this.count < this.capacity) {
      this.count++
    } else {
      this.head = (this.head + 1) % this.capacity
    }
  }

  /** O(1) chronological read (0 = oldest sample, size - 1 = newest sample). */
  get(index: number): T | undefined {
    if (index < 0 || index >= this.count) return undefined
    return this.buffer[(this.head + index) % this.capacity]
  }

  oldest(): T | undefined {
    return this.get(0)
  }

  latest(): T | undefined {
    return this.count > 0 ? this.get(this.count - 1) : undefined
  }

  /** Return all stored items in chronological order (oldest -> newest). */
  toArray(): T[] {
    const out: T[] = new Array(this.count)
    for (let i = 0; i < this.count; i++) {
      out[i] = this.buffer[(this.head + i) % this.capacity] as T
    }
    return out
  }

  clear(): void {
    this.buffer.fill(undefined)
    this.head = 0
    this.count = 0
  }
}
