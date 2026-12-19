/**
 * Generic FIFO Queue backed by a head cursor so dequeue is amortized O(1)
 * instead of O(N) Array.shift().
 */
export class Queue<T> {
  private items: (T | undefined)[] = []
  private head = 0

  get size(): number {
    return this.items.length - this.head
  }

  get isEmpty(): boolean {
    return this.size === 0
  }

  enqueue(item: T): void {
    this.items.push(item)
  }

  dequeue(): T | undefined {
    if (this.head >= this.items.length) return undefined
    const value = this.items[this.head]
    this.items[this.head] = undefined
    this.head++

    // Periodically compact to prevent unbounded memory growth.
    if (this.head >= 64 && this.head * 2 >= this.items.length) {
      this.items = this.items.slice(this.head)
      this.head = 0
    }
    return value
  }

  peek(): T | undefined {
    return this.head < this.items.length ? this.items[this.head] : undefined
  }

  clear(): void {
    this.items = []
    this.head = 0
  }

  toArray(): T[] {
    return this.items.slice(this.head) as T[]
  }
}
