import { describe, expect, it } from 'vitest'
import { Stack } from '../src/dsa/Stack'

describe('Stack<T>', () => {
  it('follows LIFO order for push, peek, and pop', () => {
    const stack = new Stack<string>()
    expect(stack.isEmpty).toBe(true)
    expect(stack.peek()).toBeUndefined()
    expect(stack.pop()).toBeUndefined()

    stack.push('first')
    stack.push('second')
    stack.push('third')

    expect(stack.size).toBe(3)
    expect(stack.peek()).toBe('third')
    expect(stack.toArray()).toEqual(['first', 'second', 'third'])

    expect(stack.pop()).toBe('third')
    expect(stack.pop()).toBe('second')
    expect(stack.pop()).toBe('first')
    expect(stack.isEmpty).toBe(true)
  })

  it('evicts the oldest item when maxCapacity is reached', () => {
    const stack = new Stack<number>(3)
    stack.push(1)
    stack.push(2)
    stack.push(3)
    stack.push(4)

    expect(stack.size).toBe(3)
    expect(stack.toArray()).toEqual([2, 3, 4])
  })
})
