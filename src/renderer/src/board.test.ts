import { describe, expect, it } from 'vitest'
import type { Card } from '../../shared/types'
import { boardSpend, byColumn, sessionOf } from './board'

const card = (over: Partial<Card>): Card => ({
  id: 'c',
  title: 't',
  task: 't',
  cwd: '/p',
  project: 'p',
  column: 'todo',
  createdAt: 0,
  ...over
})

const opus = (output: number): Card['usage'] => ({
  'claude-opus-5-5': { input: 0, output, cacheRead: 0, cacheWrite: 0 }
})

describe('byColumn', () => {
  it('groups cards, newest first, review oldest first', () => {
    const cols = byColumn([
      card({ id: 'a', createdAt: 1 }),
      card({ id: 'b', createdAt: 2 }),
      card({ id: 'r1', column: 'review', finishedAt: 5 }),
      card({ id: 'r2', column: 'review', finishedAt: 3 })
    ])
    expect(cols.todo.map((c) => c.id)).toEqual(['b', 'a'])
    expect(cols.review.map((c) => c.id)).toEqual(['r2', 'r1'])
    expect(cols.done).toEqual([])
  })
})

describe('boardSpend', () => {
  it('totals by project, most first, skipping unknown models', () => {
    const spend = boardSpend([
      card({ project: 'a', usage: opus(1_000_000) }),
      card({ project: 'b', usage: opus(2_000_000) }),
      card({
        project: 'c',
        usage: { 'other-model': { input: 9, output: 9, cacheRead: 0, cacheWrite: 0 } }
      })
    ])
    expect(spend.projects).toEqual([
      ['b', 40],
      ['a', 20]
    ])
    expect(spend.total).toBe(60)
  })

  it('has no total when nothing is priced', () => {
    expect(boardSpend([card({})]).total).toBeUndefined()
  })
})

describe('sessionOf', () => {
  it('matches by pid', () => {
    const s = { pid: 7 } as never
    expect(sessionOf(card({ pid: 7 }), [s])).toBe(s)
    expect(sessionOf(card({}), [s])).toBeUndefined()
  })
})

describe('cadenceText', () => {
  it('describes cadences', async () => {
    const { cadenceText } = await import('./cadence')
    expect(cadenceText({ cadence: 'daily', at: '09:00' })).toBe('Daily at 09:00')
    expect(cadenceText({ cadence: 'weekly', at: '08:00', day: 1 })).toBe('Mondays at 08:00')
  })
})
