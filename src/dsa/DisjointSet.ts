/**
 * Generic Disjoint Set Union (Union-Find) with iterative path compression
 * and union by rank. Amortized O(α(N)) per find/union.
 */
export class DisjointSet<T> {
  private readonly parent = new Map<T, T>()
  private readonly rank = new Map<T, number>()

  /** Register an element as its own singleton set if not already present. */
  makeSet(item: T): void {
    if (this.parent.has(item)) return
    this.parent.set(item, item)
    this.rank.set(item, 0)
  }

  has(item: T): boolean {
    return this.parent.has(item)
  }

  get size(): number {
    return this.parent.size
  }

  /** Return the canonical root representative of `item` (auto-creates singleton if unseen). */
  find(item: T): T {
    if (!this.parent.has(item)) {
      this.makeSet(item)
      return item
    }

    // Iterative root search to avoid call-stack overflow on large circuits.
    let root = item
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!
    }

    // Path compression: point every visited node directly to root.
    let current = item
    while (current !== root) {
      const next = this.parent.get(current)!
      this.parent.set(current, root)
      current = next
    }

    return root
  }

  /**
   * Merge the sets containing `a` and `b`.
   * Returns true if two distinct sets were merged, false if already connected.
   */
  union(a: T, b: T): boolean {
    const rootA = this.find(a)
    const rootB = this.find(b)
    if (rootA === rootB) return false

    const rankA = this.rank.get(rootA)!
    const rankB = this.rank.get(rootB)!

    if (rankA < rankB) {
      this.parent.set(rootA, rootB)
    } else if (rankA > rankB) {
      this.parent.set(rootB, rootA)
    } else {
      this.parent.set(rootB, rootA)
      this.rank.set(rootA, rankA + 1)
    }

    return true
  }

  connected(a: T, b: T): boolean {
    return this.parent.has(a) && this.parent.has(b) && this.find(a) === this.find(b)
  }

  /** Group all elements by their canonical root representative. */
  groups(): Map<T, T[]> {
    const map = new Map<T, T[]>()
    for (const item of this.parent.keys()) {
      const root = this.find(item)
      let bucket = map.get(root)
      if (!bucket) {
        bucket = []
        map.set(root, bucket)
      }
      bucket.push(item)
    }
    return map
  }

  clear(): void {
    this.parent.clear()
    this.rank.clear()
  }
}
