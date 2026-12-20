import { describe, expect, it } from 'vitest'
import { IC_74LS173, type State74LS173 } from '../src/ics/74LS173'
import type { LogicLevel } from '../src/ics/types'
import { verifyICDefinition } from './icContract.helper'

function pulseClk(state: State74LS173, inputs: Record<number, LogicLevel>) {
  const low = IC_74LS173.evaluate({ ...inputs, 7: '0' }, state, { timeNs: 0 })
  return IC_74LS173.evaluate({ ...inputs, 7: '1' }, low.nextState!, { timeNs: 10 })
}

describe('74LS173 4-Bit D-Type Register (Tri-State)', () => {
  it('passes the standard ICDef contract check', () => {
    verifyICDefinition(IC_74LS173)
  })

  it('latches 1D..4D on rising CLK when G1̅=G2̅=0 and CLR=0', () => {
    let state = IC_74LS173.createState!()
    const loaded = pulseClk(state, {
      1: '0', 2: '0', // outputs enabled
      9: '0', 10: 'W0', // load enabled
      14: '1', 13: '0', 12: 'W1', 11: 'W0', // 1D..4D = 1,0,1,0
      15: '0', // CLR inactive
    })
    state = loaded.nextState!
    expect([loaded.outputs[3], loaded.outputs[4], loaded.outputs[5], loaded.outputs[6]]).toEqual([
      '1', '0', '1', '0',
    ])

    // Hold when either G1̅ or G2̅ is HIGH.
    const held1 = pulseClk(state, {
      1: '0', 2: '0', 9: '1', 10: '0',
      14: '0', 13: '1', 12: '0', 11: '1', 15: '0',
    })
    state = held1.nextState!
    expect([held1.outputs[3], held1.outputs[4], held1.outputs[5], held1.outputs[6]]).toEqual([
      '1', '0', '1', '0',
    ])

    const held2 = pulseClk(state, {
      1: '0', 2: '0', 9: '0', 10: '1',
      14: '0', 13: '1', 12: '0', 11: '1', 15: '0',
    })
    expect([held2.outputs[3], held2.outputs[4], held2.outputs[5], held2.outputs[6]]).toEqual([
      '1', '0', '1', '0',
    ])
  })

  it('tri-states outputs to Z when M or N is HIGH while still latching internally', () => {
    let state = IC_74LS173.createState!()
    const triRes = pulseClk(state, {
      1: '1', 2: '0', // M HIGH -> Z
      9: '0', 10: '0',
      14: '0', 13: '1', 12: '1', 11: '0',
      15: '0',
    })
    state = triRes.nextState!
    expect([triRes.outputs[3], triRes.outputs[4], triRes.outputs[5], triRes.outputs[6]]).toEqual([
      'Z', 'Z', 'Z', 'Z',
    ])

    // Re-enable outputs to observe latched value.
    const readRes = IC_74LS173.evaluate(
      { 1: '0', 2: '0', 7: '1', 9: '1', 10: '1', 14: '0', 13: '0', 12: '0', 11: '0', 15: '0' },
      state,
      { timeNs: 20 },
    )
    expect([readRes.outputs[3], readRes.outputs[4], readRes.outputs[5], readRes.outputs[6]]).toEqual([
      '0', '1', '1', '0',
    ])
  })

  it('clears asynchronously on active-HIGH CLR and handles floating/contended pins', () => {
    let state = IC_74LS173.createState!()
    state = pulseClk(state, {
      1: '0', 2: '0', 9: '0', 10: '0',
      14: '1', 13: '1', 12: '1', 11: '1', 15: '0',
    }).nextState!

    const cleared = IC_74LS173.evaluate(
      { 1: '0', 2: '0', 7: '1', 9: 'Z', 10: 'X', 14: '1', 13: '1', 12: '1', 11: '1', 15: '1' },
      state,
      { timeNs: 30 },
    )
    state = cleared.nextState!
    expect([cleared.outputs[3], cleared.outputs[4], cleared.outputs[5], cleared.outputs[6]]).toEqual([
      '0', '0', '0', '0',
    ])

    // Floating M with N=0 outputs X.
    const unknownOE = IC_74LS173.evaluate(
      { 1: 'Z', 2: '0', 7: '1', 9: '1', 10: '1', 14: '0', 13: '0', 12: '0', 11: '0', 15: '0' },
      state,
      { timeNs: 40 },
    )
    expect([unknownOE.outputs[3], unknownOE.outputs[4], unknownOE.outputs[5], unknownOE.outputs[6]]).toEqual([
      'X', 'X', 'X', 'X',
    ])

    // Floating data bit latches X for that bit.
    const badBit = pulseClk(state, {
      1: '0', 2: '0', 9: '0', 10: '0',
      14: '1', 13: 'Z', 12: '0', 11: 'X', 15: '0',
    })
    expect([badBit.outputs[3], badBit.outputs[4], badBit.outputs[5], badBit.outputs[6]]).toEqual([
      '1', 'X', '0', 'X',
    ])
  })

  it('deep-copies bits array in cloneState', () => {
    const initial = IC_74LS173.createState!()
    const cloned = IC_74LS173.cloneState!(initial)
    expect(cloned).toEqual(initial)
    expect(cloned.bits).not.toBe(initial.bits)
  })
})
