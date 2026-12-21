import { Stack } from '../dsa/Stack'

export interface HistoryEntry {
  readonly label: string
  readonly snapshot: string
  readonly timestamp: number
}

/**
 * Dual-Stack Undo/Redo Manager (Command History Pattern).
 * - `undoStack`: snapshots prior to each user action.
 * - `redoStack`: snapshots undone and available to re-apply; cleared on any new edit.
 */
export class HistoryManager {
  readonly undoStack: Stack<HistoryEntry>
  readonly redoStack: Stack<HistoryEntry>

  constructor(maxDepth = 60) {
    this.undoStack = new Stack<HistoryEntry>(maxDepth)
    this.redoStack = new Stack<HistoryEntry>(maxDepth)
  }

  get canUndo(): boolean {
    return !this.undoStack.isEmpty
  }

  get canRedo(): boolean {
    return !this.redoStack.isEmpty
  }

  get undoCount(): number {
    return this.undoStack.size
  }

  get redoCount(): number {
    return this.redoStack.size
  }

  get nextUndoLabel(): string | undefined {
    return this.undoStack.peek()?.label
  }

  get nextRedoLabel(): string | undefined {
    return this.redoStack.peek()?.label
  }

  /** Record the state *before* a new edit; invalidates the redo branch. */
  commit(label: string, beforeSnapshot: string): void {
    this.undoStack.push({ label, snapshot: beforeSnapshot, timestamp: Date.now() })
    this.redoStack.clear()
  }

  /** Pop the most recent undo snapshot and push `currentSnapshot` onto `redoStack`. */
  undo(currentSnapshot: string): HistoryEntry | undefined {
    const entry = this.undoStack.pop()
    if (!entry) return undefined
    this.redoStack.push({ label: entry.label, snapshot: currentSnapshot, timestamp: Date.now() })
    return entry
  }

  /** Pop the most recent redo snapshot and push `currentSnapshot` back onto `undoStack`. */
  redo(currentSnapshot: string): HistoryEntry | undefined {
    const entry = this.redoStack.pop()
    if (!entry) return undefined
    this.undoStack.push({ label: entry.label, snapshot: currentSnapshot, timestamp: Date.now() })
    return entry
  }

  clear(): void {
    this.undoStack.clear()
    this.redoStack.clear()
  }
}
