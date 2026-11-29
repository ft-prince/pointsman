// Pure helpers for the "Ended recently" list.

import type { RecentSession } from '../../shared/types'
import { modelLabel, timeAgo } from './format'

/** Rows shown before "Show all". */
export const RECENT_COLLAPSED = 5

/** "shop-api · Opus 5.5 · 3 prompts"; the model is left out when unknown. */
export function recentSubline(s: RecentSession): string {
  const prompts = `${s.prompts} ${s.prompts === 1 ? 'prompt' : 'prompts'}`
  return [s.project, modelLabel(s.model), prompts].filter(Boolean).join(' · ')
}

export function visibleRecent(sessions: RecentSession[], showAll: boolean): RecentSession[] {
  return showAll ? sessions : sessions.slice(0, RECENT_COLLAPSED)
}

/** "3h" since the session's last activity; read at render time, refreshed whenever the list re-renders. */
export const endedAgo = (at: number, now = Date.now()): string => timeAgo(at, now)
