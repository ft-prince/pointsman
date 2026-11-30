// A handoff note for one agent: paste it into another agent (or a doc) so it knows exactly where things stand.
// Built only from what Pointsman reads; every line says where it came from, so nothing is passed on as fact unverified.

import type { AgentPlan, Journey, SessionView } from '../../shared/types'
import { cleanPrompt, describeState, modelLabel, shortPath } from './format'

const MAX_REPLY = 600
const MAX_FILES = 12

const clip = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text

/** Plan progress like "3/5 done"; undefined when the agent keeps no task list. */
export function planProgress(plan: AgentPlan | undefined): string | undefined {
  if (!plan || plan.items.length === 0) return undefined
  const done = plan.items.filter((i) => i.status === 'completed').length
  return `${done}/${plan.items.length} done`
}

export function briefFor(
  s: SessionView,
  journey: Journey | null | undefined,
  plan: AgentPlan | undefined,
  now: number
): string {
  const [word, rest] = describeState(s)
  const last = journey?.stops.at(-1)
  const files = [...new Set([...s.editedFiles, ...(last?.leg.files ?? [])])]
  const lines = [
    `## ${s.name}`,
    `Folder: ${s.cwd}${s.branch ? ` (branch ${s.branch})` : ''}`,
    `Source: ${s.source}${s.model ? `, ${modelLabel(s.model)}` : ''}`,
    `State: ${word}${rest ? `, ${rest}` : ''} (as of ${new Date(now).toLocaleString()})`
  ]
  if (last)
    lines.push(
      '',
      'Last request (the user’s own words):',
      `> ${cleanPrompt(last.prompt).replace(/\n/g, '\n> ')}`
    )
  if (plan && plan.items.length) {
    lines.push('', `Its task list (${planProgress(plan)}, as the agent recorded it):`)
    for (const i of plan.items)
      lines.push(
        `- [${i.status === 'completed' ? 'x' : ' '}] ${i.subject}${i.status === 'in_progress' ? ' (in progress)' : ''}`
      )
  }
  if (files.length) {
    lines.push('', 'Files it touched recently:')
    for (const f of files.slice(0, MAX_FILES)) lines.push(`- ${shortPath(f, s.cwd)}`)
  }
  if (last?.reply)
    lines.push(
      '',
      'Its last reply (the agent’s claim, not checked):',
      `> ${clip(last.reply, MAX_REPLY).replace(/\n/g, '\n> ')}`
    )
  return lines.join('\n')
}
