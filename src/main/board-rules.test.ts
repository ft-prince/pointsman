import { describe, expect, it } from 'vitest'
import type { Autopilot, Card, SessionView } from '../shared/types'
import { cardPrompt, follow, isDue, minutesOf, titleFor } from './board-rules'

const card = (over: Partial<Card> = {}): Card => ({
  id: 'c1',
  title: 'Fix login',
  task: 'Fix the login redirect',
  cwd: '/p',
  project: 'p',
  column: 'running',
  createdAt: 0,
  startedAt: 0,
  pid: 42,
  ...over
})

const session = (over: Partial<SessionView> = {}): SessionView => ({
  pid: 42,
  sessionId: 's1',
  name: 'Fix login',
  cwd: '/p',
  project: 'p',
  source: 'cli',
  light: 'working',
  status: 'busy',
  editedFiles: [],
  ...over
})

describe('follow', () => {
  it('keeps a busy card running and remembers it was busy', () => {
    const next = follow(card(), session({ editedFiles: ['a.ts'] }), true, 5)
    expect(next.column).toBe('running')
    expect(next.wasBusy).toBe(true)
    expect(next.sessionId).toBe('s1')
    expect(next.files).toEqual(['a.ts'])
  })

  it('does not move to review while idle before it ever got busy (still starting)', () => {
    expect(follow(card(), session({ status: 'idle', light: 'idle' }), true, 5).column).toBe(
      'running'
    )
  })

  it('moves to review when idle after being busy', () => {
    const next = follow(
      card({ wasBusy: true }),
      session({ status: 'idle', light: 'idle' }),
      true,
      9
    )
    expect(next).toMatchObject({ column: 'review', note: 'Finished', finishedAt: 9 })
  })

  it('stays running while the agent waits on a permission prompt', () => {
    const next = follow(
      card({ wasBusy: true }),
      session({ status: 'permission', light: 'waiting' }),
      true,
      9
    )
    expect(next.column).toBe('running')
  })

  it('moves to review after a turn too quick to be seen busy', () => {
    const replied = session({
      status: 'idle',
      light: 'waiting',
      recent: [{ kind: 'said', text: 'ok', at: 20 }]
    })
    expect(follow(card({ turnAt: 10 }), replied, true, 30).column).toBe('review')
    // a reply from before this turn doesn't count
    expect(follow(card({ turnAt: 25 }), replied, true, 30).column).toBe('running')
  })

  it('moves to review when its tab ended, keeping usage', () => {
    const usage = { m: { input: 1, output: 2, cacheRead: 0, cacheWrite: 0 } }
    const next = follow(card({ usage }), undefined, false, 9)
    expect(next).toMatchObject({ column: 'review', note: 'Its tab ended', usage })
  })

  it('leaves other columns alone', () => {
    const todo = card({ column: 'todo' })
    expect(follow(todo, undefined, false, 9)).toBe(todo)
  })
})

const pilot = (over: Partial<Autopilot> = {}): Autopilot => ({
  id: 'a1',
  title: 'Audit',
  task: 'Audit deps',
  cwd: '/p',
  project: 'p',
  cadence: 'daily',
  at: '09:00',
  enabled: true,
  createdAt: new Date(2026, 11, 1, 8, 0).getTime(),
  ...over
})

describe('isDue', () => {
  // 2026-12-01 is a Tuesday
  const tue = (h: number, m = 0): Date => new Date(2026, 11, 1, h, m)

  it('is due once its time passed today', () => {
    expect(isDue(pilot(), tue(8, 59))).toBe(false)
    expect(isDue(pilot(), tue(9, 0))).toBe(true)
  })

  it('is not due again after running today', () => {
    expect(isDue(pilot({ lastRunAt: tue(9, 1).getTime() }), tue(12))).toBe(false)
  })

  it('does not run on the day it was created after its time', () => {
    expect(isDue(pilot({ createdAt: tue(15).getTime() }), tue(16))).toBe(false)
  })

  it('does not fire a slot missed while it was off', () => {
    expect(isDue(pilot({ enabledAt: tue(15).getTime() }), tue(16))).toBe(false)
  })

  it('runs the next day', () => {
    const wed = new Date(2026, 11, 2, 9, 5)
    expect(isDue(pilot({ lastRunAt: tue(9, 1).getTime() }), wed)).toBe(true)
  })

  it('respects weekdays and weekly days', () => {
    const sat = new Date(2026, 11, 5, 10)
    expect(isDue(pilot({ cadence: 'weekdays' }), sat)).toBe(false)
    expect(isDue(pilot({ cadence: 'weekdays' }), tue(10))).toBe(true)
    expect(isDue(pilot({ cadence: 'weekly', day: 6 }), sat)).toBe(true)
    expect(isDue(pilot({ cadence: 'weekly', day: 1 }), tue(10))).toBe(false)
  })

  it('never runs when off or with a bad time', () => {
    expect(isDue(pilot({ enabled: false }), tue(10))).toBe(false)
    expect(isDue(pilot({ at: '25:00' }), tue(10))).toBe(false)
  })
})

describe('helpers', () => {
  it('parses times', () => {
    expect(minutesOf('09:30')).toBe(570)
    expect(minutesOf('9:30')).toBeUndefined()
  })

  it('titles from the task when none given', () => {
    expect(titleFor(' ', 'Add pagination to the orders list please now and more words')).toBe(
      'Add pagination to the orders list please now'
    )
    expect(titleFor('Mine', 'x')).toBe('Mine')
  })

  it('prompts with title and task, without repeating', () => {
    expect(cardPrompt({ title: 'A', task: 'do b' })).toBe('A\n\ndo b')
    expect(cardPrompt({ title: 'do b', task: 'do b' })).toBe('do b')
  })
})
