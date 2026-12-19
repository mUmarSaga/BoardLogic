/**
 * 6-state strength-based digital logic lattice:
 * - '1' / '0'   : Strong driven HIGH / LOW (power rails, active IC outputs)
 * - 'W1' / 'W0' : Weak pull-up / pull-down (driven through a resistor)
 * - 'Z'         : High-impedance / floating
 * - 'X'         : Contention / short circuit / conflict
 */
export type LogicLevel = '0' | '1' | 'W0' | 'W1' | 'Z' | 'X'

export const VALID_LOGIC_LEVELS: readonly LogicLevel[] = ['0', '1', 'W0', 'W1', 'Z', 'X']

export function isStrong(level: LogicLevel): boolean {
  return level === '0' || level === '1'
}

export function isWeak(level: LogicLevel): boolean {
  return level === 'W0' || level === 'W1'
}

/** Convert a driven/weak logic level to boolean. Returns null for 'Z' or 'X'. */
export function toBoolean(level: LogicLevel | undefined): boolean | null {
  if (level === '1' || level === 'W1') return true
  if (level === '0' || level === 'W0') return false
  return null
}

/** Convert a boolean to a strong LogicLevel. */
export function fromBoolean(value: boolean): LogicLevel {
  return value ? '1' : '0'
}

/** Downgrade strong drive strength to weak (used when propagating through a resistor). */
export function weaken(level: LogicLevel): LogicLevel {
  if (level === '1') return 'W1'
  if (level === '0') return 'W0'
  return level
}

/**
 * Resolve multiple drivers attached to the same electrical net.
 * Commutative and associative: result never depends on driver iteration order.
 */
export function resolveDrivers(levels: Iterable<LogicLevel>): LogicLevel {
  let hasStrong0 = false
  let hasStrong1 = false
  let hasWeak0 = false
  let hasWeak1 = false

  for (const level of levels) {
    if (level === 'Z') continue
    if (level === 'X') return 'X'
    if (level === '0') hasStrong0 = true
    else if (level === '1') hasStrong1 = true
    else if (level === 'W0') hasWeak0 = true
    else if (level === 'W1') hasWeak1 = true
  }

  if (hasStrong0 || hasStrong1) {
    return hasStrong0 && hasStrong1 ? 'X' : hasStrong1 ? '1' : '0'
  }
  if (hasWeak0 || hasWeak1) {
    return hasWeak0 && hasWeak1 ? 'X' : hasWeak1 ? 'W1' : 'W0'
  }
  return 'Z'
}
