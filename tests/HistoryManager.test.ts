import { describe, expect, it } from 'vitest'
import { HistoryManager } from '../src/utils/HistoryManager'

describe('HistoryManager (Dual-Stack Undo/Redo)', () => {
  it('undoes and redoes snapshots in LIFO order', () => {
    const h = new HistoryManager(10)
    expect(h.canUndo).toBe(false)
    expect(h.canRedo).toBe(false)

    // State transitions: s0 -> s1 (Add wire) -> s2 (Place 74LS08)
    h.commit('Add wire', 's0')
    h.commit('Place 74LS08', 's1')
    expect(h.undoCount).toBe(2)
    expect(h.nextUndoLabel).toBe('Place 74LS08')

    const u1 = h.undo('s2')
    expect(u1?.snapshot).toBe('s1')
    expect(h.undoCount).toBe(1)
    expect(h.redoCount).toBe(1)
    expect(h.nextRedoLabel).toBe('Place 74LS08')

    const u2 = h.undo('s1')
    expect(u2?.snapshot).toBe('s0')
    expect(h.canUndo).toBe(false)
    expect(h.redoCount).toBe(2)

    const r1 = h.redo('s0')
    expect(r1?.snapshot).toBe('s1')
    const r2 = h.redo('s1')
    expect(r2?.snapshot).toBe('s2')
    expect(h.canRedo).toBe(false)
  })

  it('clears the redo stack whenever a new edit is committed', () => {
    const h = new HistoryManager(10)
    h.commit('Step 1', 's0')
    h.commit('Step 2', 's1')
    h.undo('s2')
    expect(h.canRedo).toBe(true)

    h.commit('Branch edit', 's1')
    expect(h.canRedo).toBe(false)
    expect(h.redoCount).toBe(0)
    expect(h.nextUndoLabel).toBe('Branch edit')
  })
})
