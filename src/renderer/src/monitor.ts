// Pure helpers for the Monitor wall: tile order, filter, feed line text, delivery check.

import type { FeedItem, SessionView } from '../../shared/types'
import { describeTool, LIGHT_ORDER, needsYou } from './format'

export type MonitorFilter = 'all' | 'needs-you'

/** Needs you first (stuck, then waiting), then working, then idle; by name (then id) within each, so tiles
 * only move when their light changes, not every time an agent does something. */
export function sortForMonitor(sessions: SessionView[]): SessionView[] {
  return [...sessions].sort(
    (a, b) =>
      LIGHT_ORDER.indexOf(a.light) - LIGHT_ORDER.indexOf(b.light) ||
      a.name.localeCompare(b.name) ||
      a.sessionId.localeCompare(b.sessionId)
  )
}

export function filterSessions(sessions: SessionView[], filter: MonitorFilter): SessionView[] {
  return filter === 'needs-you' ? sessions.filter(needsYou) : sessions
}

const capitalise = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

/** The words shown for one feed line. */
export function feedLineText(item: FeedItem): string {
  switch (item.kind) {
    case 'you':
      return `You: ${item.text}`
    case 'tool':
      return capitalise(describeTool(item.text))
    default:
      return item.text
  }
}

/** Stable React keys for feed lines; repeats of the same step get a counter. */
export function feedKeys(items: FeedItem[]): string[] {
  const seen = new Map<string, number>()
  return items.map((item) => {
    const base = `${item.at ?? ''}|${item.kind}|${item.text}`
    const n = seen.get(base) ?? 0
    seen.set(base, n + 1)
    return n === 0 ? base : `${base}#${n}`
  })
}

/** Transcript times and the app clock come from the same Mac; allow a little drift anyway. */
const CLOCK_SLACK_MS = 5000
const MATCH_CHARS = 40
const norm = (t: string): string => t.replace(/\s+/g, ' ').trim().toLowerCase()

/** True once the order shows up in the agent's own history as your message (the proof it got it). */
export function isDelivered(order: string, sentAt: number, items: FeedItem[]): boolean {
  const want = norm(order).slice(0, MATCH_CHARS)
  return items.some(
    (i) =>
      i.kind === 'you' && (i.at ?? 0) >= sentAt - CLOCK_SLACK_MS && norm(i.text).startsWith(want)
  )
}
