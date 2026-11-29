import { describe, expect, it } from 'vitest'
import type { Light, SessionView } from '../shared/types'
import { lightsOf, newAlerts } from './alerts'

const s = (sessionId: string, light: Light, over: Partial<SessionView> = {}): SessionView => ({
  pid: 1,
  sessionId,
  name: `agent ${sessionId}`,
  cwd: '/p/shop',
  project: 'shop',
  source: 'terminal',
  light,
  status: 'busy',
  editedFiles: [],
  ...over
})

describe('newAlerts', () => {
  it('announces nothing on the first tick', () => {
    expect(newAlerts(null, [s('a', 'waiting')])).toEqual([])
  })

  it('announces an agent that just started waiting or got stuck', () => {
    // Arrange
    const prev = lightsOf([s('a', 'working'), s('b', 'working')])
    const now = [
      s('a', 'waiting'),
      s('b', 'stuck', { stuckReason: '3 failed tool calls in a row' })
    ]

    // Act
    const alerts = newAlerts(prev, now)

    // Assert
    expect(alerts).toEqual([
      { sessionId: 'a', title: 'agent a is waiting for you', body: 'shop' },
      { sessionId: 'b', title: 'agent b is stuck', body: 'shop: 3 failed tool calls in a row' }
    ])
  })

  it('stays quiet while an agent keeps needing you, or moves between waiting and stuck', () => {
    const prev = lightsOf([s('a', 'waiting'), s('b', 'stuck')])
    expect(newAlerts(prev, [s('a', 'waiting'), s('b', 'waiting')])).toEqual([])
  })

  it('announces a brand-new session that already needs you', () => {
    expect(newAlerts(new Map(), [s('new', 'waiting')])).toHaveLength(1)
  })
})
