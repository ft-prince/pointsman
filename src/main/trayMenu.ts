// The menu-bar menu: who needs you first (click to jump there), then who's working, then app actions.
// Pure description (testable); index.ts turns it into an Electron Menu.

import type { SessionView } from '../shared/types'

export type TrayEntry =
  | { kind: 'header'; label: string }
  | { kind: 'session'; label: string; sessionId: string }
  | { kind: 'separator' }

const MAX_WORKING = 5
const STATE: Record<string, string> = { waiting: 'waiting for you', stuck: 'stuck' }

export function trayEntries(sessions: SessionView[]): TrayEntry[] {
  const hot = sessions.filter((s) => s.light === 'waiting' || s.light === 'stuck')
  const working = sessions.filter((s) => s.light === 'working')
  const entry = (s: SessionView, state: string): TrayEntry => ({
    kind: 'session',
    label: `${s.name} · ${state}`,
    sessionId: s.sessionId
  })
  return [
    ...(hot.length ? [{ kind: 'header' as const, label: `Needs you (${hot.length})` }] : []),
    ...hot.map((s) => entry(s, STATE[s.light])),
    ...(hot.length && working.length ? [{ kind: 'separator' as const }] : []),
    ...(working.length ? [{ kind: 'header' as const, label: `Working (${working.length})` }] : []),
    ...working.slice(0, MAX_WORKING).map((s) => entry(s, s.project)),
    ...(!hot.length && !working.length
      ? [
          {
            kind: 'header' as const,
            label: sessions.length ? 'Everyone is idle' : 'No agents running'
          }
        ]
      : [])
  ]
}

/** Rebuild the menu only when what it shows changes. */
export const trayKey = (sessions: SessionView[]): string =>
  sessions.map((s) => `${s.sessionId}:${s.light}:${s.name}`).join('|')
