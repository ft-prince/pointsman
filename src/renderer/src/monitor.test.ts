import { describe, expect, it } from 'vitest'
import type { SessionView } from '../../shared/types'
import { feedKeys, feedLineText, filterSessions, isDelivered, sortForMonitor } from './monitor'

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

describe('sortForMonitor', () => {
  it('puts agents that need you first, then working, then idle, by name within each', () => {
    // Arrange
    const sessions = [
      s({ sessionId: 'idle', name: 'idle', light: 'idle', lastActivityAt: 900 }),
      s({ sessionId: 'z-work', name: 'zeta', light: 'working', lastActivityAt: 900 }),
      s({ sessionId: 'a-work', name: 'alpha', light: 'working', lastActivityAt: 100 }),
      s({ sessionId: 'wait', name: 'wait', light: 'waiting', lastActivityAt: 50 }),
      s({ sessionId: 'stuck', name: 'stuck', light: 'stuck', lastActivityAt: 10 })
    ]

    // Act
    const order = sortForMonitor(sessions).map((x) => x.sessionId)

    // Assert
    expect(order).toEqual(['stuck', 'wait', 'a-work', 'z-work', 'idle'])
  })

  it('keeps the same order when only activity times change', () => {
    // Arrange
    const before = [
      s({ sessionId: '1', name: 'api', lastActivityAt: 100 }),
      s({ sessionId: '2', name: 'web', lastActivityAt: 200 })
    ]
    const after = before.map((x, i) => ({ ...x, lastActivityAt: 1000 - i * 500 }))

    // Act / Assert
    expect(sortForMonitor(after).map((x) => x.sessionId)).toEqual(
      sortForMonitor(before).map((x) => x.sessionId)
    )
  })

  it('breaks ties between same-named agents by session id', () => {
    // Arrange
    const sessions = [s({ sessionId: 'b', name: 'same' }), s({ sessionId: 'a', name: 'same' })]

    // Act / Assert
    expect(sortForMonitor(sessions).map((x) => x.sessionId)).toEqual(['a', 'b'])
  })

  it('does not reorder the array it was given', () => {
    // Arrange
    const sessions = [s({ sessionId: '1', light: 'idle' }), s({ sessionId: '2', light: 'stuck' })]

    // Act
    sortForMonitor(sessions)

    // Assert
    expect(sessions.map((x) => x.sessionId)).toEqual(['1', '2'])
  })
})

describe('filterSessions', () => {
  it('keeps only waiting and stuck agents when filtering for needs you', () => {
    // Arrange
    const sessions = [
      s({ sessionId: 'w', light: 'working' }),
      s({ sessionId: 'q', light: 'waiting' }),
      s({ sessionId: 'x', light: 'stuck' })
    ]

    // Act
    const kept = filterSessions(sessions, 'needs-you').map((x) => x.sessionId)

    // Assert
    expect(kept).toEqual(['q', 'x'])
    expect(filterSessions(sessions, 'all')).toHaveLength(3)
  })
})

describe('feedLineText', () => {
  it('prefixes your own requests with "You:"', () => {
    expect(feedLineText({ kind: 'you', text: 'fix the build' })).toBe('You: fix the build')
  })

  it('turns tool labels into a capitalised plain sentence', () => {
    expect(feedLineText({ kind: 'tool', text: 'Bash · npm test' })).toBe('Running npm test')
  })

  it('passes errors and replies through unchanged', () => {
    expect(feedLineText({ kind: 'error', text: 'exit 1' })).toBe('exit 1')
    expect(feedLineText({ kind: 'said', text: 'done.' })).toBe('done.')
  })
})

describe('feedKeys', () => {
  it('gives repeated identical steps distinct keys', () => {
    // Arrange
    const items = [
      { kind: 'tool' as const, text: 'Read · a.ts' },
      { kind: 'tool' as const, text: 'Read · a.ts' }
    ]

    // Act
    const keys = feedKeys(items)

    // Assert
    expect(new Set(keys).size).toBe(2)
  })
})

describe('isDelivered', () => {
  const sentAt = 1_000_000
  it('is true once the order appears as your message after it was sent', () => {
    const items = [{ at: sentAt + 2000, kind: 'you' as const, text: 'Run   the tests please' }]
    expect(isDelivered('run the tests please', sentAt, items)).toBe(true)
  })

  it('ignores the same words from earlier, or said by the agent', () => {
    const items = [
      { at: sentAt - 60_000, kind: 'you' as const, text: 'Continue' },
      { at: sentAt + 1000, kind: 'said' as const, text: 'Continue' }
    ]
    expect(isDelivered('Continue', sentAt, items)).toBe(false)
  })
})
