// Teams: a lieutenant agent with a mission and the soldiers it calls in, all in dock tabs. Members message each
// other by appending JSON lines to the team's inbox; Pointsman routes them (team-rules.ts decides) and types each
// delivered message into the target, stamped with who sent it. Only when the target is idle at its prompt, so a
// message can never answer a permission menu. State is in memory: dock agents end when Pointsman quits anyway.

import { randomBytes } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type {
  Battalion,
  Effort,
  ModelAlias,
  PtyInfo,
  PtyRequest,
  Role,
  SessionView,
  Team,
  TeamMember,
  TeamMessage,
  TeamMode
} from '../shared/types'
import { commanderDir } from './commander'
import {
  COMMANDER,
  decide,
  MAX_SOLDIERS,
  memberPrompt,
  otherTeam,
  parseLine,
  rosterText,
  stamped,
  type Paths
} from './team-rules'

const MAX_LOG = 50
const SUBMIT_DELAY_MS = 150

export interface TeamDeps {
  spawn: (req: PtyRequest) => PtyInfo
  write: (ptyId: string, data: string) => void
  kill: (ptyId: string) => void
  /** live dock tabs (to know who's still running, and the commander's tab) */
  tabs: () => PtyInfo[]
  /** live sessions (an agent's state, by pid) */
  sessions: () => SessionView[]
}

let deps: TeamDeps | undefined
const teams = new Map<string, Team>()
/** inbox lines already handled, per team */
const handled = new Map<string, number>()
const rosters = new Map<string, string>()
const battalions = new Map<string, Battalion>()

export const listBattalions = (): Battalion[] => [...battalions.values()]

const battalionOf = (team: Team): { objective?: string; teams: Team[] } | undefined =>
  team.battalion
    ? {
        objective: battalions.get(team.battalion)?.objective,
        teams: [...teams.values()].filter((t) => t.battalion === team.battalion)
      }
    : undefined

export const initTeams = (d: TeamDeps): void => {
  deps = d
}

const need = (): TeamDeps =>
  deps ??
  (() => {
    throw new Error('Teams are not ready yet.')
  })()

function pathsOf(teamId: string): Paths {
  const dir = join(commanderDir(), 'teams', teamId)
  return { roster: join(dir, 'roster.md'), inbox: join(dir, 'inbox.jsonl') }
}

const put = (team: Team): Team => {
  teams.set(team.id, team)
  return team
}

function member(
  team: Team,
  name: string,
  role: Role,
  task: string,
  start: { model?: ModelAlias; effort?: Effort }
): Team {
  const d = need()
  const info = d.spawn({
    cwd: team.cwd,
    title: `${team.project} · ${name}`,
    agent: {
      task: role === 'lieutenant' ? `Your mission: ${team.mission}` : task,
      model: start.model,
      effort: start.effort,
      name: `${team.project} ${name}`,
      system: memberPrompt(team, name, role, pathsOf(team.id), battalionOf(team))
    }
  })
  const m: TeamMember = {
    name,
    role,
    ptyId: info.id,
    pid: info.pid,
    parent: role === 'soldier' ? 'lieutenant' : undefined,
    task,
    alive: true,
    startedAt: Date.now()
  }
  return put({ ...team, members: [...team.members, m] })
}

export async function createTeam(
  cwd: string,
  mission: string,
  start: { model?: ModelAlias; effort?: Effort } = {},
  battalion?: Battalion
): Promise<Team> {
  if (battalion) {
    const known = battalions.get(battalion.name)
    battalions.set(battalion.name, {
      name: battalion.name,
      objective: battalion.objective || known?.objective
    })
  }
  const project = basename(cwd) || cwd
  const id = `${project
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 24)}-${randomBytes(2).toString('hex')}`
  await mkdir(join(commanderDir(), 'teams', id), { recursive: true })
  await writeFile(pathsOf(id).inbox, '')
  const team = put({
    id,
    battalion: battalion?.name,
    mission,
    cwd,
    project,
    mode: 'auto',
    members: [],
    log: []
  })
  return member(team, 'lieutenant', 'lieutenant', mission, start)
}

const get = (teamId: string): Team =>
  teams.get(teamId) ??
  (() => {
    throw new Error('That team has ended.')
  })()

export function addSoldier(teamId: string, task?: string): void {
  const team = get(teamId)
  const soldiers = team.members.filter((m) => m.role === 'soldier')
  if (soldiers.filter((m) => m.alive).length >= MAX_SOLDIERS)
    throw new Error(`A team has at most ${MAX_SOLDIERS} soldiers.`)
  const lieutenant = team.members.find((m) => m.role === 'lieutenant')
  member(
    team,
    `soldier-${soldiers.length + 1}`,
    'soldier',
    task?.trim() || 'Wait for orders from the lieutenant.',
    {}
  )
  if (lieutenant?.alive)
    note(teamId, 'team', 'lieutenant', `soldier-${soldiers.length + 1} joined the team.`)
}

/** A line in the log from Pointsman itself (not routed to anyone). */
function note(teamId: string, from: string, to: string, text: string): void {
  const team = get(teamId)
  log(team, {
    id: `n${Date.now()}`,
    from,
    to,
    text,
    at: Date.now(),
    status: 'delivered',
    note: 'from Pointsman'
  })
}

function log(team: Team, msg: TeamMessage): Team {
  const rest = team.log.filter((m) => m.id !== msg.id)
  return put({ ...teams.get(team.id)!, log: [...rest, msg].slice(-MAX_LOG) })
}

export function setMode(teamId: string, mode: TeamMode): void {
  put({ ...get(teamId), mode })
}

/** The dock tab a message goes to: a member, or the commander's tab. */
function targetTab(team: Team, to: string): { ptyId: string; pid: number } | undefined {
  if (to === COMMANDER) {
    const tab = need()
      .tabs()
      .find((t) => t.kind === 'assistant')
    return tab && { ptyId: tab.id, pid: tab.pid }
  }
  const m = team.members.find((x) => x.name === to && x.alive)
  return m && { ptyId: m.ptyId, pid: m.pid }
}

/** lieutenant@<team>: only between teams of the same battalion, typed into that team's lieutenant. */
function deliverAcross(team: Team, msg: TeamMessage, targetId: string): TeamMessage {
  const target = teams.get(targetId)
  if (!target || !team.battalion || target.battalion !== team.battalion)
    return { ...msg, status: 'held', note: `${targetId} isn't a team in this battalion` }
  const lieutenant = target.members.find((m) => m.role === 'lieutenant' && m.alive)
  if (!lieutenant) return { ...msg, status: 'held', note: `${targetId} has no lieutenant running` }
  const state = need()
    .sessions()
    .find((s) => s.pid === lieutenant.pid)?.status
  if (state !== 'idle')
    return { ...msg, status: 'queued', note: `${targetId}'s lieutenant is busy` }
  const d = need()
  d.write(lieutenant.ptyId, stamped({ ...msg, from: `lieutenant@${team.id}` }, 'lieutenant'))
  setTimeout(() => d.write(lieutenant.ptyId, '\r'), SUBMIT_DELAY_MS)
  log(target, {
    ...msg,
    id: `x${team.id}-${msg.id}`,
    from: `lieutenant@${team.id}`,
    to: 'lieutenant',
    status: 'delivered'
  })
  return { ...msg, status: 'delivered', note: undefined }
}

/** Type it in when the target is idle at its prompt; otherwise it stays queued for a later tick. */
function tryDeliver(team: Team, msg: TeamMessage): TeamMessage {
  const across = otherTeam(msg.to)
  if (across) return deliverAcross(team, msg, across)
  if (msg.spawn) {
    addSoldier(team.id, msg.spawn)
    return { ...msg, status: 'delivered' }
  }
  const tab = targetTab(team, msg.to)
  if (!tab) return { ...msg, status: 'held', note: `${msg.to} isn't running` }
  const state = need()
    .sessions()
    .find((s) => s.pid === tab.pid)?.status
  if (state !== 'idle')
    return { ...msg, status: 'queued', note: `${msg.to} is busy; goes in when it's at its prompt` }
  const role =
    msg.from === COMMANDER
      ? 'commander'
      : (team.members.find((m) => m.name === msg.from)?.role ?? 'agent')
  const d = need()
  d.write(tab.ptyId, stamped(msg, role))
  setTimeout(() => d.write(tab.ptyId, '\r'), SUBMIT_DELAY_MS)
  return { ...msg, status: 'delivered', note: undefined }
}

export function approve(teamId: string, messageId: string): void {
  const team = get(teamId)
  const msg = team.log.find((m) => m.id === messageId && m.status === 'waiting')
  if (!msg) throw new Error('That message is no longer waiting.')
  log(team, tryDeliver(team, msg))
}

export function dismiss(teamId: string, messageId: string): void {
  const team = get(teamId)
  const msg = team.log.find((m) => m.id === messageId)
  if (msg) log(team, { ...msg, status: 'held', note: 'dismissed by you' })
}

export function stopTeam(teamId: string): void {
  const team = get(teamId)
  for (const m of team.members) if (m.alive) need().kill(m.ptyId)
  teams.delete(teamId)
}

/** Every 2 s: who's alive, new inbox lines, queued messages, the roster file. */
export async function tickTeams(): Promise<Team[]> {
  const d = deps
  if (!d) return []
  const live = new Set(d.tabs().map((t) => t.id))
  const now = Date.now()
  for (const id of [...teams.keys()]) {
    let team = put({
      ...get(id),
      members: get(id).members.map((m) => ({ ...m, alive: live.has(m.ptyId) }))
    })
    // queued messages go in once their target is idle
    for (const q of team.log.filter((m) => m.status === 'queued'))
      team = log(team, tryDeliver(team, q))
    const lines = completeLines(await readFile(pathsOf(id).inbox, 'utf8').catch(() => ''))
    const from = handled.get(id) ?? 0
    handled.set(id, lines.length)
    lines.slice(from).forEach((line, i) => {
      const msg = parseLine(line, team, `${from + i}`, now)
      if (!msg) return
      const decided = decide(msg, team, now)
      team = log(team, decided.status === 'delivered' ? tryDeliver(team, decided) : decided)
    })
    const states = Object.fromEntries(
      team.members.map((m) => [
        m.name,
        d.sessions().find((s) => s.pid === m.pid)?.light ?? 'starting'
      ])
    )
    const roster = rosterText(team, states)
    if (rosters.get(id) !== roster) {
      rosters.set(id, roster)
      await writeFile(pathsOf(id).roster, roster).catch((err: unknown) =>
        console.error('pointsman: roster write failed:', err)
      )
    }
  }
  return [...teams.values()]
}

/**
 * Only lines that end in a newline: an empty inbox is zero lines (counting it as one skipped the first message),
 * and a line still being written is left for the next tick.
 */
export function completeLines(text: string): string[] {
  const parts = text.split('\n')
  return parts.slice(0, -1)
}

/** For the commander's situation report. */
export const teamPaths = (teamId: string): Paths => pathsOf(teamId)
