// Pure board rules (tested in board-rules.test.ts): how a running card follows its agent, and when an autopilot is
// due. board.ts holds the state, the files and the tabs.

import type { Autopilot, Card, SessionView } from '../shared/types'

const MAX_FILES = 30
const MINUTES_PER_HOUR = 60
const WEEKDAYS = [1, 2, 3, 4, 5]

/** The agent's last step is a reply written after `since`. */
function repliedSince(session: SessionView, since: number | undefined): boolean {
  const last = session.recent?.at(-1)
  return since !== undefined && last?.kind === 'said' && (last.at ?? 0) > since
}

/**
 * One tick for a running card. Its agent is busy → keep going; idle again after being busy → its turn ended, so it
 * goes to Review; its tab gone → Review too.
 * Other columns don't move on their own.
 */
export function follow(
  card: Card,
  session: SessionView | undefined,
  tabAlive: boolean,
  now: number
): Card {
  if (card.column !== 'running') return card
  const seen: Card = session
    ? {
        ...card,
        sessionId: session.sessionId,
        usage: session.usage ?? card.usage,
        files: [...new Set([...session.editedFiles, ...(card.files ?? [])])].slice(0, MAX_FILES),
        // a quick turn can go busy and back between two 2 s ticks: a reply newer than the turn counts too
        wasBusy: card.wasBusy || session.status === 'busy' || repliedSince(session, card.turnAt)
      }
    : card
  const toReview = (note: string): Card => ({
    ...seen,
    column: 'review',
    note,
    finishedAt: now
  })
  if (!tabAlive) return toReview('Its tab ended')
  // idle = back at its prompt: its turn ended (a permission prompt is another status, so it stays Running)
  if (!session || !seen.wasBusy || session.status !== 'idle') return seen
  return toReview('Finished')
}

/** "09:30" → minutes after midnight, or undefined. */
export function minutesOf(at: string): number | undefined {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(at)
  return m ? Number(m[1]) * MINUTES_PER_HOUR + Number(m[2]) : undefined
}

const runsOn = (a: Autopilot, weekday: number): boolean =>
  a.cadence === 'daily' ||
  (a.cadence === 'weekdays' && WEEKDAYS.includes(weekday)) ||
  (a.cadence === 'weekly' && a.day === weekday)

/**
 * Due when today is one of its days, its time has passed, and it hasn't run since that time (nor been created
 * after it, or turned back on after it: one made at 15:00 for 09:00 first runs tomorrow). Missed days don't pile up: one run catches up.
 */
export function isDue(a: Autopilot, now: Date): boolean {
  if (!a.enabled || !runsOn(a, now.getDay())) return false
  const minutes = minutesOf(a.at)
  if (minutes === undefined) return false
  const slot = new Date(now)
  slot.setHours(Math.floor(minutes / MINUTES_PER_HOUR), minutes % MINUTES_PER_HOUR, 0, 0)
  const last = Math.max(a.lastRunAt ?? 0, a.enabledAt ?? 0, a.createdAt)
  return now.getTime() >= slot.getTime() && last < slot.getTime()
}

/** What the agent is told: the title, then the task. */
export const cardPrompt = (card: Pick<Card, 'title' | 'task'>): string =>
  card.task.startsWith(card.title) ? card.task : `${card.title}\n\n${card.task}`

const TITLE_WORDS = 8
const TITLE_MAX = 80

/** The task's first line, cut to a few words, when you didn't give a title. */
export function titleFor(title: string | undefined, task: string): string {
  if (title?.trim()) return title.trim().slice(0, TITLE_MAX)
  const first = task.trim().split('\n')[0].split(/\s+/).slice(0, TITLE_WORDS).join(' ')
  return first.length > TITLE_MAX ? `${first.slice(0, TITLE_MAX - 1)}…` : first
}
