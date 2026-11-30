import { describe, expect, it } from 'vitest'
import type { AgentPlan, FileCollision, PlanItem, SessionView } from '../../shared/types'
import type { ProjectGroup } from './format'
import { projectStatus, shorten } from './lieutenant'

const agent = (over: Partial<SessionView>): SessionView => ({
  pid: 1,
  sessionId: 'a',
  name: 'a',
  cwd: '/p',
  project: 'p',
  source: 'terminal',
  light: 'working',
  status: 'busy',
  editedFiles: [],
  ...over
})

const group = (sessions: SessionView[], collisions: FileCollision[] = []): ProjectGroup => ({
  cwd: '/p',
  project: 'p',
  sessions,
  collisions
})

const items = (done: number, total: number): PlanItem[] =>
  Array.from({ length: total }, (_, i) => ({
    id: String(i),
    subject: `task ${i}`,
    status: i < done ? 'completed' : 'pending'
  }))

const plan = (sessionId: string, done: number, total: number): AgentPlan => ({
  sessionId,
  name: sessionId,
  project: 'p',
  items: items(done, total)
})

describe('projectStatus', () => {
  it('puts the stuck agent and its reason first, then the clash, then the rest', () => {
    // Arrange
    const g = group(
      [
        agent({
          sessionId: 's1',
          name: 'refund webhooks',
          light: 'stuck',
          stuckReason: '3 failed tool calls in a row'
        }),
        agent({ sessionId: 's2', name: 'orders', light: 'working' })
      ],
      [{ file: '/p/src/db/queries.ts', sessionIds: ['s1', 's2'] }]
    )

    // Act
    const status = projectStatus(g, [plan('s1', 3, 4), plan('s2', 1, 1)])

    // Assert
    expect(status.text).toBe(
      '1 stuck: refund webhooks (3 failed tool calls in a row) · clash on queries.ts · 1 working · tasks 4/5 done'
    )
    expect(status.hot).toBe(true)
    expect(status.problem).toBe(
      '1 stuck: refund webhooks (3 failed tool calls in a row) · clash on queries.ts'
    )
  })

  it('names who is waiting for you and marks the line hot', () => {
    // Arrange
    const g = group([
      agent({ sessionId: 's1', name: 'docs', light: 'waiting' }),
      agent({ sessionId: 's2', name: 'api', light: 'waiting' }),
      agent({ sessionId: 's3', light: 'idle' })
    ])

    // Act
    const status = projectStatus(g, [])

    // Assert
    expect(status.text).toBe('2 waiting for you: docs +1 · 1 idle')
    expect(status.hot).toBe(true)
    expect(status.problem).toBe('2 waiting for you: docs +1')
  })

  it('says "All N working" when everyone is working, with task progress', () => {
    // Arrange
    const g = group([agent({ sessionId: 's1' }), agent({ sessionId: 's2' })])

    // Act
    const status = projectStatus(g, [plan('s1', 2, 4), plan('s2', 1, 3)])

    // Assert
    expect(status).toEqual({ text: 'All 2 working · tasks 3/7 done', hot: false, problem: '' })
  })

  it('reports a lone idle agent quietly', () => {
    // Arrange
    const g = group([agent({ light: 'idle' })])

    // Act
    const status = projectStatus(g, [])

    // Assert
    expect(status).toEqual({ text: '1 idle', hot: false, problem: '' })
  })

  it('leaves out task progress when no agent in the project keeps a task list', () => {
    // Arrange
    const g = group([agent({ sessionId: 's1' }), agent({ sessionId: 's2', light: 'idle' })])

    // Act
    const status = projectStatus(g, [plan('elsewhere', 1, 2), plan('s1', 0, 0)])

    // Assert
    expect(status.text).toBe('1 working, 1 idle')
  })

  it('truncates long lines at a word with an ellipsis, keeping the problem prefix', () => {
    // Arrange
    const g = group(
      [
        agent({
          sessionId: 's1',
          name: 'a very long agent name that goes on and on forever',
          light: 'stuck',
          stuckReason: 'the same test failed again and again after every single edit it tried'
        }),
        agent({ sessionId: 's2', light: 'waiting', name: 'another agent with a long name' })
      ],
      [{ file: '/p/src/some/deeply/nested/file-with-a-long-name.ts', sessionIds: ['s1', 's2'] }]
    )

    // Act
    const status = projectStatus(g, [plan('s1', 1, 9)])

    // Assert
    expect(status.text.length).toBeLessThanOrEqual(110)
    expect(status.text.endsWith('…')).toBe(true)
    expect(status.text.startsWith('1 stuck: a very long agent name')).toBe(true)
    expect(status.text.startsWith(status.problem)).toBe(true)
    expect(status.hot).toBe(true)
  })
})

describe('shorten', () => {
  it('returns short text unchanged', () => {
    expect(shorten('fine', 10)).toBe('fine')
  })

  it('cuts at the last word that fits', () => {
    expect(shorten('one two three four', 12)).toBe('one two…')
  })
})
