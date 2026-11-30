import { describe, expect, it } from 'vitest'
import { completeLines } from './teams'

describe('completeLines', () => {
  it('counts an empty inbox as no lines, so the first message is never skipped', () => {
    expect(completeLines('')).toEqual([])
    expect(completeLines('{"a":1}\n')).toEqual(['{"a":1}'])
  })

  it('leaves a line that is still being written for the next tick', () => {
    expect(completeLines('{"a":1}\n{"b":')).toEqual(['{"a":1}'])
  })
})
