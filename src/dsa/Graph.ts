import { Queue } from './Queue'

export interface TopologicalResult<T> {
  /** Valid topological ordering of all acyclic vertices. */
  readonly order: T[]
  /** Longest-path hierarchical rank (0 = source with in-degree 0) for each vertex. */
  readonly levels: Map<T, number>
  /** True if the graph contains at least one directed cycle. */
  readonly hasCycle: boolean
  /** Vertices that remained with non-zero in-degree (part of or downstream of a cycle). */
  readonly cycleNodes: T[]
}

/**
 * Generic Directed Adjacency-List Graph with BFS and Kahn's Topological Sort.
 * Both traversals run in O(V + E) time using our custom FIFO Queue<T>.
 */
export class Graph<T> {
  private readonly adj = new Map<T, Set<T>>()
  private readonly inDeg = new Map<T, number>()

  get vertexCount(): number {
    return this.adj.size
  }

  get edgeCount(): number {
    let total = 0
    for (const neighbors of this.adj.values()) total += neighbors.size
    return total
  }

  addVertex(v: T): void {
    if (this.adj.has(v)) return
    this.adj.set(v, new Set())
    this.inDeg.set(v, 0)
  }

  /** Add a directed edge `from -> to` (ignores duplicate edges and self-loops unless desired). */
  addEdge(from: T, to: T): boolean {
    this.addVertex(from)
    this.addVertex(to)
    const set = this.adj.get(from)!
    if (set.has(to)) return false
    set.add(to)
    this.inDeg.set(to, (this.inDeg.get(to) ?? 0) + 1)
    return true
  }

  hasVertex(v: T): boolean {
    return this.adj.has(v)
  }

  hasEdge(from: T, to: T): boolean {
    return this.adj.get(from)?.has(to) ?? false
  }

  neighbors(v: T): readonly T[] {
    return [...(this.adj.get(v) ?? [])]
  }

  vertices(): T[] {
    return [...this.adj.keys()]
  }

  inDegree(v: T): number {
    return this.inDeg.get(v) ?? 0
  }

  /** Breadth-First Search starting from `start` in O(V + E) time. */
  bfs(start: T): T[] {
    if (!this.adj.has(start)) return []
    const visited = new Set<T>([start])
    const queue = new Queue<T>()
    const result: T[] = []
    queue.enqueue(start)

    while (!queue.isEmpty) {
      const curr = queue.dequeue()!
      result.push(curr)
      for (const next of this.adj.get(curr) ?? []) {
        if (!visited.has(next)) {
          visited.add(next)
          queue.enqueue(next)
        }
      }
    }
    return result
  }

  /**
   * Kahn's Algorithm for Topological Sorting & Longest-Path Layer Assignment.
   * Assigns every vertex a hierarchical left-to-right column rank (`levels`)
   * and cleanly detects directed feedback cycles.
   */
  kahnTopologicalSort(): TopologicalResult<T> {
    const remainingInDeg = new Map<T, number>()
    const levels = new Map<T, number>()
    const queue = new Queue<T>()

    for (const v of this.adj.keys()) {
      const deg = this.inDeg.get(v) ?? 0
      remainingInDeg.set(v, deg)
      if (deg === 0) {
        levels.set(v, 0)
        queue.enqueue(v)
      }
    }

    const order: T[] = []
    while (!queue.isEmpty) {
      const u = queue.dequeue()!
      order.push(u)
      const uLevel = levels.get(u) ?? 0

      for (const v of this.adj.get(u) ?? []) {
        const nextLevel = uLevel + 1
        if (nextLevel > (levels.get(v) ?? 0)) {
          levels.set(v, nextLevel)
        }
        const nextDeg = (remainingInDeg.get(v) ?? 1) - 1
        remainingInDeg.set(v, nextDeg)
        if (nextDeg === 0) {
          queue.enqueue(v)
        }
      }
    }

    const cycleNodes: T[] = []
    if (order.length < this.adj.size) {
      const maxAcyclicLevel = order.reduce((m, v) => Math.max(m, levels.get(v) ?? 0), 0)
      for (const v of this.adj.keys()) {
        if ((remainingInDeg.get(v) ?? 0) > 0) {
          cycleNodes.push(v)
          if (!levels.has(v)) {
            levels.set(v, maxAcyclicLevel + 1)
          }
        }
      }
    }

    return {
      order,
      levels,
      hasCycle: cycleNodes.length > 0,
      cycleNodes,
    }
  }
}
