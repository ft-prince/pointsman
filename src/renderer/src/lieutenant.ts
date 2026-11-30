import type { AgentPlan, SessionView } from '../../shared/types'
import type { ProjectGroup } from './format'

/** One line per project, like a lieutenant reporting up: problems first, then the rest. */
export interface ProjectStatus {
  text: string
  /** someone is stuck or waiting for you, or two agents share a file */
  hot: boolean
  /** the leading part of `text` that needs you ("" when not hot); the UI paints only this in the signal colour */
  problem: string
}

const MAX_LINE = 110
const MAX_REASON = 40
const MAX_NAME = 28
const SEP = ' · '

/** Cut at a word boundary and add "…" when longer than `max`. */
export function shorten(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,·:(]+$/, '')}…`
}

const more = (n: number): string => (n > 1 ? ` +${n - 1}` : '')
const fileName = (path: string): string => path.split('/').filter(Boolean).pop() ?? path

function stuckPart(stuck: SessionView[]): string | undefined {
  const [first] = stuck
  if (!first) return undefined
  const reason = first.stuckReason ? ` (${shorten(first.stuckReason, MAX_REASON)})` : ''
  return `${stuck.length} stuck: ${shorten(first.name, MAX_NAME)}${reason}${more(stuck.length)}`
}

function waitingPart(waiting: SessionView[]): string | undefined {
  const [first] = waiting
  if (!first) return undefined
  return `${waiting.length} waiting for you: ${shorten(first.name, MAX_NAME)}${more(waiting.length)}`
}

function clashPart(group: ProjectGroup): string | undefined {
  const [first] = group.collisions
  if (!first) return undefined
  return `clash on ${fileName(first.file)}${more(group.collisions.length)}`
}

/** "All 2 working", or "1 working, 1 idle" for whoever isn't stuck or waiting. */
function countsPart(group: ProjectGroup): string | undefined {
  const working = group.sessions.filter((s) => s.light === 'working').length
  const idle = group.sessions.filter((s) => s.light === 'idle').length
  if (working > 1 && working === group.sessions.length) return `All ${working} working`
  const parts = [working && `${working} working`, idle && `${idle} idle`].filter(Boolean)
  return parts.length ? parts.join(', ') : undefined
}

/** "tasks 6/9 done" across the task lists of this project's agents; undefined when none keep one. */
function tasksPart(group: ProjectGroup, plans: AgentPlan[]): string | undefined {
  const ids = new Set(group.sessions.map((s) => s.sessionId))
  const items = plans.filter((p) => ids.has(p.sessionId)).flatMap((p) => p.items)
  if (items.length === 0) return undefined
  const done = items.filter((i) => i.status === 'completed').length
  return `tasks ${done}/${items.length} done`
}

const present = (parts: (string | undefined)[]): string[] =>
  parts.filter((p): p is string => Boolean(p))

export function projectStatus(group: ProjectGroup, plans: AgentPlan[]): ProjectStatus {
  const problems = present([
    stuckPart(group.sessions.filter((s) => s.light === 'stuck')),
    waitingPart(group.sessions.filter((s) => s.light === 'waiting')),
    clashPart(group)
  ])
  const rest = present([countsPart(group), tasksPart(group, plans)])
  const text = shorten([...problems, ...rest].join(SEP), MAX_LINE)
  const problem = problems.join(SEP)
  return {
    text,
    hot: problems.length > 0,
    problem: text.slice(0, Math.min(problem.length, text.length))
  }
}
