// The commander: the docked assistant, given a live situation report to read and an inbox to propose orders in.
// Both files live in Pointsman's own folder (never ~/.claude). The commander never types into a session: a proposal
// only reaches an agent when the user presses Send in Pointsman.

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { AgentPlan, Proposal, RadarSnapshot, SessionView } from '../shared/types'

export const SITUATION_FILE = 'situation.md'
export const PROPOSALS_FILE = 'proposals.jsonl'
const MAX_PROPOSALS = 20
const MAX_TEXT = 2000
const MAX_REASON = 300

let dir = ''
/** Set once at startup to the app's data folder (index.ts). */
export const setCommanderDir = (d: string): void => {
  dir = d
}
export const commanderDir = (): string => dir

/** Standing instructions for the commander, with the two file paths it works with. */
export function commanderPrompt(folder: string): string {
  const situation = join(folder, SITUATION_FILE)
  const proposals = join(folder, PROPOSALS_FILE)
  return [
    "You are the commander docked inside Pointsman, a desk for the user's coding agents.",
    `A live situation report of every agent (its session id, project, state, task, task list, files, problems) is kept at ${situation}; read it whenever you need the current picture, it updates every few seconds.`,
    'You do not work in their projects and you never type into their sessions.',
    `To give an agent an order, append ONE JSON line to ${proposals}: {"sessionId":"<id from the report>","text":"<the order, in plain words>","reason":"<one short line why>"}. Pointsman shows it to the user, who sends or dismisses it.`,
    'Propose orders sparingly: unblock stuck agents, settle file clashes, keep each project moving. Group by project like a lieutenant would.',
    'Teams (a lieutenant and its soldiers) are listed in the report with their roster and inbox; you lead their lieutenants by appending to a team\'s inbox. Lieutenants report to you as messages starting with "[Message from lieutenant".',
    'To switch an agent to another model, propose the text "/model <haiku|sonnet|opus|fable>"; once the user sends it, it is typed into that agent\'s prompt and takes effect on its next turn. Orders only reach agents that are idle.',
    'You cannot change your own model; the user types /model in your terminal for that.',
    "Also help the user find plugins, skills and MCP servers, and say which model (haiku, sonnet, opus, fable) and effort suits a task. Keep answers short. Before installing anything or changing files, show the exact command and wait for the user's yes.",
    "When you pass on what someone else said (another agent, a page, a tool), say who said it; never present it as the user's own words."
  ].join(' ')
}

/** The commander's own session, labelled; its questions to the user are its job, not an agent needing you. Pure. */
export function markCommander(sessions: SessionView[], folder: string): SessionView[] {
  if (!folder) return sessions
  return sessions.map((s) =>
    s.cwd === folder
      ? { ...s, project: 'Commander', light: s.light === 'waiting' ? 'idle' : s.light }
      : s
  )
}

/** Markdown the commander reads: one block per project, one line per agent. Pure. */
export function situationText(snap: RadarSnapshot, plans: AgentPlan[]): string {
  const lines = [`# Situation at ${new Date(snap.at).toISOString()}`, '']
  if (snap.sessions.length === 0) lines.push('No agents are running.')
  const projects = [...new Set(snap.sessions.map((s) => s.cwd))]
  for (const cwd of projects) {
    const members = snap.sessions.filter((s) => s.cwd === cwd)
    lines.push(`## ${members[0].project} (${cwd})`)
    for (const s of members) {
      const plan = plans.find((p) => p.sessionId === s.sessionId)
      const done = plan?.items.filter((i) => i.status === 'completed').length ?? 0
      const now = plan?.items.find((i) => i.status === 'in_progress')?.subject
      lines.push(
        `- ${s.name} [${s.light}] session ${s.sessionId}, ${s.source}${s.branch ? `, branch ${s.branch}` : ''}`,
        ...(s.stuckReason ? [`  - stuck: ${s.stuckReason}`] : []),
        ...(s.model ? [`  - model: ${s.model}`] : []),
        ...(s.lastTool ? [`  - last step: ${s.lastTool}`] : []),
        ...(plan?.items.length
          ? [`  - tasks ${done}/${plan.items.length} done${now ? `, now: ${now}` : ''}`]
          : []),
        ...(s.editedFiles.length ? [`  - edited: ${s.editedFiles.slice(0, 6).join(', ')}`] : [])
      )
    }
    lines.push('')
  }
  for (const c of snap.collisions)
    lines.push(`Clash: ${c.file} is edited by sessions ${c.sessionIds.join(', ')}`)
  return lines.join('\n')
}

const clean = (v: unknown, max: number): string =>
  typeof v === 'string'
    ? [...v]
        .map((ch) => (ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f ? ' ' : ch))
        .join('')
        .trim()
        .slice(0, max)
    : ''

/** Valid proposals for live sessions, newest last; broken lines and unknown sessions are skipped. Pure. */
export function parseProposals(text: string, snap: RadarSnapshot): Proposal[] {
  const out: Proposal[] = []
  text.split('\n').forEach((line, i) => {
    let raw: Record<string, unknown>
    try {
      raw = JSON.parse(line)
    } catch {
      return
    }
    const session = snap.sessions.find((s) => s.sessionId === raw.sessionId)
    const body = clean(raw.text, MAX_TEXT)
    if (!session || !body) return
    out.push({
      id: `${i}:${body.slice(0, 40)}`,
      sessionId: session.sessionId,
      name: session.name,
      text: body,
      reason: clean(raw.reason, MAX_REASON) || undefined,
      at: snap.at
    })
  })
  return out.slice(-MAX_PROPOSALS)
}

let lastSituation = ''

/** Write the report when it changed (atomically, so the commander never reads half a file). */
export async function writeSituation(snap: RadarSnapshot, plans: AgentPlan[]): Promise<void> {
  if (!dir) return
  const body = situationText({ ...snap, at: 0 }, plans)
  if (body === lastSituation) return
  lastSituation = body
  await mkdir(dir, { recursive: true })
  const tmp = join(dir, `${SITUATION_FILE}.tmp`)
  await writeFile(tmp, situationText(snap, plans))
  await rename(tmp, join(dir, SITUATION_FILE))
}

export async function readProposals(snap: RadarSnapshot): Promise<Proposal[]> {
  if (!dir) return []
  const text = await readFile(join(dir, PROPOSALS_FILE), 'utf8').catch(() => '')
  return parseProposals(text, snap)
}

/** Remove one proposal line (by its id) from the inbox. */
export async function dropProposal(id: string, snap: RadarSnapshot): Promise<void> {
  if (!dir) return
  const path = join(dir, PROPOSALS_FILE)
  const lines = (await readFile(path, 'utf8').catch(() => '')).split('\n')
  const index = Number(id.split(':')[0])
  const keep = parseProposals(lines.join('\n'), snap).some((p) => p.id === id)
  if (!keep || !Number.isInteger(index)) return
  await writeFile(path, lines.filter((_, i) => i !== index).join('\n'))
}
