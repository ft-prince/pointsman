import { tmpdir } from 'node:os'
import { describe, expect, it } from 'vitest'
import { cardNote, newAutopilot, newCard } from './ipc-validate'

const dir = tmpdir()

describe('newCard', () => {
  it('accepts a task in an existing folder, keeping newlines in the task', () => {
    expect(newCard({ task: ' line one\nline\ttwo ', cwd: dir, model: 'opus' })).toEqual({
      title: undefined,
      task: 'line one\nline two',
      cwd: dir,
      isolate: false,
      model: 'opus',
      effort: undefined
    })
  })

  it('rejects a missing folder, an empty task and unknown models', () => {
    expect(() => newCard({ task: 'x', cwd: '/no/such/folder' })).toThrow(/not a directory/)
    expect(() => newCard({ task: '  ', cwd: dir })).toThrow(/task/)
    expect(() => newCard({ task: 'x', cwd: dir, model: 'gpt' })).toThrow(/model/)
  })
})

describe('newAutopilot', () => {
  const base = { task: 'Audit deps', cwd: dir, cadence: 'weekly', at: '09:30', day: 1 }

  it('accepts a schedule', () => {
    expect(newAutopilot(base)).toMatchObject({ title: 'Audit deps', at: '09:30', day: 1 })
  })

  it('drops the day unless weekly', () => {
    expect(newAutopilot({ ...base, cadence: 'daily' }).day).toBeUndefined()
  })

  it('rejects bad times, cadences and days', () => {
    expect(() => newAutopilot({ ...base, at: '24:00' })).toThrow(/time/)
    expect(() => newAutopilot({ ...base, cadence: 'hourly' })).toThrow(/cadence/)
    expect(() => newAutopilot({ ...base, day: 7 })).toThrow(/day/)
  })
})

describe('cardNote', () => {
  it('flattens a note to one line', () => {
    expect(cardNote('also\nfix tests')).toBe('also fix tests')
    expect(() => cardNote('   ')).toThrow()
  })
})
