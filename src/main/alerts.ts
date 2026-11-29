// Pure: which sessions just started needing you, worded for a notification. index.ts shows them.

import type { Light, SessionView } from '../shared/types'

const NEEDS_YOU: ReadonlySet<Light> = new Set(['waiting', 'stuck'])

export interface Alert {
  sessionId: string
  title: string
  body: string
}

/**
 * Sessions that need you now but didn't on the previous tick. `prev` is null on the first tick: nothing is
 * announced then, so opening Pointsman doesn't fire a burst for agents that were already waiting.
 */
export function newAlerts(
  prev: ReadonlyMap<string, Light> | null,
  sessions: SessionView[]
): Alert[] {
  if (!prev) return []
  return sessions
    .filter((s) => NEEDS_YOU.has(s.light) && !NEEDS_YOU.has(prev.get(s.sessionId) ?? 'idle'))
    .map((s) => ({
      sessionId: s.sessionId,
      title: s.light === 'stuck' ? `${s.name} is stuck` : `${s.name} is waiting for you`,
      body: s.light === 'stuck' ? `${s.project}: ${s.stuckReason ?? 'keeps failing'}` : s.project
    }))
}

export const lightsOf = (sessions: SessionView[]): Map<string, Light> =>
  new Map(sessions.map((s) => [s.sessionId, s.light]))
