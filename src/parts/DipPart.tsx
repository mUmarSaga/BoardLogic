import type { ReactNode } from 'react'
import type { Pt } from '../ui/Breadboard'

// Row f. Row e (the other pin row) is 3 pitches (0.3") above, across the center ravine.
export const RAVINE_Y = 12

/**
 * Base class for everything in a DIP package: N pins per side, straddling the center ravine.
 * Standard DIP numbering with pin 1 bottom-left: pins 1..N run left→right along row f,
 * then N+1..2N run back right→left along row e. So pin p sits directly across from pin 2N+1−p.
 */
export abstract class DipPart {
  x = 0 // column (world x) of pin 1
  y: number // world y of pin 1 (bottom pin row)

  constructor(
    readonly pinsPerSide: number,
    /** Distance in breadboard pitches between bottom and top pin rows (3 = 0.3" narrow DIP, 6 = 0.6" wide DIP). */
    readonly rowSpan: number = 3,
  ) {
    this.y = this.snapY(0)
  }

  /** World y for pin 1 when seated across the center ravine of a board at `boardY`. */
  snapY(boardY: number): number {
    return boardY + RAVINE_Y + Math.floor((this.rowSpan - 3) / 2)
  }

  pinHole(pin: number): Pt {
    const n = this.pinsPerSide
    return pin <= n ? { x: this.x + pin - 1, y: this.y } : { x: this.x + 2 * n - pin, y: this.y - this.rowSpan }
  }

  pins(): Pt[] {
    return Array.from({ length: 2 * this.pinsPerSide }, (_, i) => this.pinHole(i + 1))
  }

  /** Pin pairs this part joins like a wire (closed switch contacts). The netlist will union these. */
  shorts(): [number, number][] {
    return []
  }

  /** Return a deep copy of this part (used when duplicating a wired breadboard). */
  abstract clone(): DipPart

  /** Draw in local coordinates: pin 1 at (0, 0), pin row e at y = −3. Call onChange after mutating own state. */
  abstract body(onChange: () => void): ReactNode
}
