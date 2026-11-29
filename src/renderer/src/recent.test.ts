import { describe, expect, it } from 'vitest'
import type { RecentSession } from '../../shared/types'
import { endedAgo, RECENT_COLLAPSED, recentSubline, visibleRecent } from './recent'

const session = (over: Partial<RecentSession> = {}): RecentSession => ({
  sessionId: '11111111-1111-4111-8111-111111111111',
  title: 'Add a cart endpoint',
  cwd: '/Users/me/code/shop-api',
  project: 'shop-api',
  lastActivityAt: 0,
  model: 'claude-opus-5-5',
  prompts: 3,
  ...over
})

describe('recentSubline', () => {
  it('joins project, model label and prompt count', () => {
    expect(recentSubline(session())).toBe('shop-api · Opus 5.5 · 3 prompts')
  })

  it('uses the singular and leaves out an unknown model', () => {
    expect(recentSubline(session({ model: undefined, prompts: 1 }))).toBe('shop-api · 1 prompt')
  })
})

describe('visibleRecent', () => {
  const many = Array.from({ length: 8 }, (_, i) => session({ sessionId: String(i) }))

  it('shows the newest few when collapsed', () => {
    expect(visibleRecent(many, false)).toHaveLength(RECENT_COLLAPSED)
    expect(visibleRecent(many, false)[0].sessionId).toBe('0')
  })

  it('shows everything when expanded', () => {
    expect(visibleRecent(many, true)).toHaveLength(8)
  })
})

describe('endedAgo', () => {
  it('says how long ago the session ended', () => {
    expect(endedAgo(1000, 1000 + 3 * 3600 * 1000)).toBe('3h')
  })
})
