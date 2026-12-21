import { describe, expect, it } from 'vitest'
import { CircularBuffer } from '../src/dsa/CircularBuffer'

describe('CircularBuffer<T> (Ring Buffer)', () => {
  it('stores items in FIFO chronological order and overwrites oldest when full', () => {
    const rb = new CircularBuffer<number>(4)
    expect(rb.isEmpty).toBe(true)
    expect(rb.oldest()).toBeUndefined()
    expect(rb.latest()).toBeUndefined()

    rb.push(10)
    rb.push(20)
    rb.push(30)
    expect(rb.size).toBe(3)
    expect(rb.isFull).toBe(false)
    expect(rb.toArray()).toEqual([10, 20, 30])

    rb.push(40)
    expect(rb.isFull).toBe(true)
    expect(rb.oldest()).toBe(10)
    expect(rb.latest()).toBe(40)

    // Overwrite oldest (10, then 20)
    rb.push(50)
    rb.push(60)
    expect(rb.size).toBe(4)
    expect(rb.toArray()).toEqual([30, 40, 50, 60])
    expect(rb.get(0)).toBe(30)
    expect(rb.get(3)).toBe(60)
    expect(rb.get(4)).toBeUndefined()
    expect(rb.get(-1)).toBeUndefined()
  })

  it('clears cleanly and rejects invalid capacity', () => {
    const rb = new CircularBuffer<string>(2)
    rb.push('a')
    rb.push('b')
    rb.clear()
    expect(rb.isEmpty).toBe(true)
    expect(rb.toArray()).toEqual([])

    expect(() => new CircularBuffer<number>(0)).toThrow()
    expect(() => new CircularBuffer<number>(-3)).toThrow()
  })
})
