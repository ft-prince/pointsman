// The Map layout: each project is a line, each agent a marker placed by how much it has done. Pure, tested.

import type { AgentPlan, SessionView } from '../../shared/types'
import { formatTokens, totalTokens } from './cost'
import { needsYou } from './format'

/** Markers stay this far off the line's ends so a box never hangs over the edge. */
const EDGE = 0.06

export interface MapAgent {
  s: SessionView
  /** 0..1 along the line */
  at: number
  /** what the position means: "3/4 tasks" or "12M tokens" */
  label: string
}

export interface MapLine {
  cwd: string
  project: string
  needsYou: boolean
  agents: MapAgent[]
}

const clamp = (v: number): number => Math.min(1 - EDGE, Math.max(EDGE, v))

/** Where each agent sits: tasks done if it keeps a task list, else its tokens against the busiest agent's. */
export function mapLines(sessions: SessionView[], plans: AgentPlan[]): MapLine[] {
  const most = Math.max(1, ...sessions.map((s) => totalTokens(s.usage)))
  const place = (s: SessionView): MapAgent => {
    const items = plans.find((p) => p.sessionId === s.sessionId)?.items ?? []
    if (items.length > 0) {
      const done = items.filter((i) => i.status === 'completed').length
      return { s, at: clamp(done / items.length), label: `${done}/${items.length} tasks` }
    }
    const used = totalTokens(s.usage)
    return {
      s,
      at: clamp(used / most),
      label: used ? `${formatTokens(used)} tokens` : 'just started'
    }
  }
  const cwds = [...new Set(sessions.map((s) => s.cwd))]
  const lines = cwds.map((cwd): MapLine => {
    const members = sessions.filter((s) => s.cwd === cwd)
    return {
      cwd,
      project: members[0].project,
      needsYou: members.some(needsYou),
      agents: members.map(place)
    }
  })
  return [...lines.filter((l) => l.needsYou), ...lines.filter((l) => !l.needsYou)]
}
