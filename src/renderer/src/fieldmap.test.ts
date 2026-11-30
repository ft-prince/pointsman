import { describe, expect, it } from 'vitest'
import type { AgentPlan, SessionView } from '../../shared/types'
import { mapLines } from './fieldmap'

const s = (over: Partial<SessionView>): SessionView => ({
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
const tokens = (n: number): SessionView['usage'] => ({
  m: { input: n, output: 0, cacheRead: 0, cacheWrite: 0 }
})
const plan = (id: string, done: number, total: number): AgentPlan => ({
  sessionId: id,
  name: id,
  project: 'p',
  items: Array.from({ length: total }, (_, i) => ({
    id: String(i),
    subject: `t${i}`,
    status: i < done ? 'completed' : 'pending'
  }))
})

describe('mapLines', () => {
  it('places an agent with a task list by tasks done', () => {
    const [line] = mapLines([s({ sessionId: 'a' })], [plan('a', 3, 4)])
    expect(line.agents[0].at).toBeCloseTo(0.75)
    expect(line.agents[0].label).toBe('3/4 tasks')
  })

  it('places agents without a task list by their share of the busiest agent’s tokens, kept off the ends', () => {
    const lines = mapLines(
      [
        s({ sessionId: 'big', usage: tokens(1000) }),
        s({ sessionId: 'half', usage: tokens(500) }),
        s({ sessionId: 'none' })
      ],
      []
    )
    const at = Object.fromEntries(lines[0].agents.map((a) => [a.s.sessionId, a.at]))
    expect(at.big).toBeCloseTo(0.94)
    expect(at.half).toBeCloseTo(0.5)
    expect(at.none).toBeCloseTo(0.06)
  })

  it('groups by project, projects that need you first', () => {
    const lines = mapLines(
      [
        s({ sessionId: 'x', cwd: '/calm', project: 'calm' }),
        s({ sessionId: 'y', cwd: '/hot', project: 'hot', light: 'stuck' })
      ],
      []
    )
    expect(lines.map((l) => l.project)).toEqual(['hot', 'calm'])
    expect(lines[0].needsYou).toBe(true)
  })
})
