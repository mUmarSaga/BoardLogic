import { describe, expect, it } from 'vitest'
import { Graph } from '../src/dsa/Graph'

describe('Graph<T> (Adjacency List + BFS + Kahn Topological Sort)', () => {
  it('traverses vertices in breadth-first order', () => {
    const g = new Graph<string>()
    g.addEdge('A', 'B')
    g.addEdge('A', 'C')
    g.addEdge('B', 'D')
    g.addEdge('C', 'E')

    expect(g.vertexCount).toBe(5)
    expect(g.edgeCount).toBe(4)
    expect(g.bfs('A')).toEqual(['A', 'B', 'C', 'D', 'E'])
  })

  it('computes valid topological order and longest-path layer ranks on a DAG', () => {
    const g = new Graph<string>()
    g.addEdge('VCC', 'NOT')
    g.addEdge('VCC', 'AND')
    g.addEdge('NOT', 'AND')
    g.addEdge('AND', 'LED')

    const topo = g.kahnTopologicalSort()
    expect(topo.hasCycle).toBe(false)
    expect(topo.cycleNodes).toEqual([])
    expect(topo.order).toEqual(['VCC', 'NOT', 'AND', 'LED'])
    expect(topo.levels.get('VCC')).toBe(0)
    expect(topo.levels.get('NOT')).toBe(1)
    expect(topo.levels.get('AND')).toBe(2) // longest path VCC -> NOT -> AND
    expect(topo.levels.get('LED')).toBe(3)
  })

  it('detects directed feedback cycles and reports cycleNodes cleanly', () => {
    const g = new Graph<string>()
    g.addEdge('IN', 'G1')
    g.addEdge('G1', 'G2')
    g.addEdge('G2', 'G1')

    const topo = g.kahnTopologicalSort()
    expect(topo.hasCycle).toBe(true)
    expect(topo.order).toEqual(['IN'])
    expect(topo.cycleNodes.sort()).toEqual(['G1', 'G2'])
    expect(topo.levels.get('IN')).toBe(0)
    expect(topo.levels.get('G1')).toBeGreaterThan(0)
  })
})
