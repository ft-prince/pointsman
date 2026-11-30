// Pure helpers for the Board screen (tested in board.test.ts).

import type { Card, CardColumn, SessionView } from '../../shared/types'
import { costOf } from './cost'

export const COLUMN_INFO: Record<CardColumn, { label: string; empty: string }> = {
  todo: { label: 'Todo', empty: 'File a card and start it when you like.' },
  running: { label: 'Running', empty: 'Nothing running.' },
  review: { label: 'Review', empty: 'Cards land here when their agent stops.' },
  done: { label: 'Done', empty: 'Accepted cards stay here for 30 days.' }
}

/** Newest activity first in each column; Review oldest first (it has waited longest). */
export function byColumn(cards: Card[]): Record<CardColumn, Card[]> {
  const out: Record<CardColumn, Card[]> = { todo: [], running: [], review: [], done: [] }
  for (const c of cards) out[c.column].push(c)
  const when = (c: Card): number => c.finishedAt ?? c.startedAt ?? c.createdAt
  for (const col of Object.keys(out) as CardColumn[])
    out[col].sort((a, b) => (col === 'review' ? when(a) - when(b) : when(b) - when(a)))
  return out
}

/** A running card's live session: the agent is exec'd in the card's tab, so pids match. */
export const sessionOf = (card: Card, sessions: SessionView[]): SessionView | undefined =>
  card.pid === undefined ? undefined : sessions.find((s) => s.pid === card.pid)

export interface Spend {
  total?: number
  /** [project, usd], most first */
  projects: [string, number][]
}

/** What the board's cards cost, in total and per project (cards whose model has no known price are left out). */
export function boardSpend(cards: Card[]): Spend {
  const per = new Map<string, number>()
  for (const c of cards) {
    const usd = costOf(c.usage)
    if (usd !== undefined) per.set(c.project, (per.get(c.project) ?? 0) + usd)
  }
  const projects = [...per].sort((a, b) => b[1] - a[1])
  return {
    total: projects.length ? projects.reduce((s, [, n]) => s + n, 0) : undefined,
    projects
  }
}
