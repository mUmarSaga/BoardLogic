/**
 * Generic LIFO Stack<T> with optional bounded capacity.
 * Core operations (`push`, `pop`, `peek`) run in O(1) time.
 */
export class Stack<T> {
  private readonly items: T[] = []

  constructor(private readonly maxCapacity = Infinity) {}

  get size(): number {
    return this.items.length
  }

  get isEmpty(): boolean {
    return this.items.length === 0
  }

  push(item: T): void {
    if (this.items.length >= this.maxCapacity) {
      this.items.shift()
    }
    this.items.push(item)
  }

  pop(): T | undefined {
    return this.items.pop()
  }

  peek(): T | undefined {
    return this.items[this.items.length - 1]
  }

  clear(): void {
    this.items.length = 0
  }

  /** Return a shallow copy from bottom to top (useful for DSA Inspector visualization). */
  toArray(): T[] {
    return [...this.items]
  }
}
