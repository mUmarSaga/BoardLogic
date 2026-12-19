import { describe, expect, it } from 'vitest'
import { listICDefs } from '../src/ics'
import { verifyICDefinition } from './icContract.helper'

describe('Registered IC Definitions Contract', () => {
  const defs = listICDefs()

  it('has at least the reference ICs registered', () => {
    expect(defs.length).toBeGreaterThanOrEqual(2)
  })

  for (const def of defs) {
    it(`${def.id} conforms to ICDef contract`, () => {
      verifyICDefinition(def)
    })
  }
})
