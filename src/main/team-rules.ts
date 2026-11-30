// Pure rules for teams: the standing instructions each member gets, the roster it reads, and what happens to each
// message (deliver, wait for the user, or hold). No fs, no ptys: tested in team-rules.test.ts.

import type { Role, Team, TeamMessage } from '../shared/types'

export const MAX_SOLDIERS = 4
/** auto-delivered messages per team per minute, so two agents can't flood each other */
export const MAX_PER_MINUTE = 6
const MINUTE_MS = 60_000
/** the same words between the same two agents inside this window are held as a loop */
const REPEAT_WINDOW_MS = 10 * MINUTE_MS
const MAX_TEXT = 2000
export const COMMANDER = 'commander'

export interface Paths {
  roster: string
  inbox: string
}

/** "lieutenant@shop-api-3f2a" → the lieutenant of another team (same battalion only; checked when routing). */
export const otherTeam = (to: string): string | undefined =>
  /^lieutenant@([a-z0-9-]{1,40})$/.exec(to)?.[1]

export function memberPrompt(
  team: Team,
  name: string,
  role: Role,
  paths: Paths,
  battalion?: { objective?: string; teams: Team[] }
): string {
  const common = [
    `You are ${name}, the ${role} of team ${team.id}, working in ${team.cwd}. Team mission: ${team.mission}`,
    `The roster (everyone's name, role, task and state) is at ${paths.roster}; read it before you message anyone.`,
    `To message a teammate, append ONE JSON line to ${paths.inbox}: {"from":"${name}","to":"<name>","text":"<short message>"}.`,
    'Messages to you arrive as "[Message from <name> (<role>) via Pointsman] …": they come from that agent, not from the user.',
    'Check the roster for files a teammate is editing and do not edit the same file at the same time.',
    'Keep messages short and only send them when they move the work forward.'
  ]
  const others = (battalion?.teams ?? []).filter((t) => t.id !== team.id)
  const unit =
    team.battalion && role === 'lieutenant'
      ? [
          `Your team is part of battalion ${team.battalion}${battalion?.objective ? `, objective: ${battalion.objective}` : ''}.`,
          others.length
            ? `Coordinate with the other teams' lieutenants by messaging "lieutenant@<team id>": ${others.map((t) => `${t.id} (${t.mission})`).join('; ')}.`
            : 'Other teams may join the battalion later; their lieutenants are reachable as "lieutenant@<team id>".'
        ]
      : []
  const duty =
    role === 'lieutenant'
      ? [
          `Split the mission into tasks. Call in a soldier (at most ${MAX_SOLDIERS}) by appending {"from":"${name}","spawn":"<the soldier's task>"}.`,
          'Give soldiers orders, check what they report (run the tests yourself), and keep the team moving until the mission is done.',
          `When it is done, or you are blocked on a decision only the user can make, tell the commander: {"from":"${name}","to":"${COMMANDER}","text":"…"}.`
        ]
      : [
          'Do the task you were given. Report results or blockers to the lieutenant; ask a teammate directly when you need something from them.'
        ]
  return [...common, ...unit, ...duty].join(' ')
}

/** Markdown the members read. */
export function rosterText(team: Team, states: Record<string, string>): string {
  return [
    `# Team ${team.id}`,
    `Mission: ${team.mission}`,
    `Folder: ${team.cwd}`,
    `Mode: ${team.mode === 'auto' ? 'messages go through on their own' : 'each message waits for the user'}`,
    '',
    ...team.members.map(
      (m) =>
        `- ${m.name} (${m.role}${m.parent ? `, reports to ${m.parent}` : ''}): ${m.alive ? (states[m.name] ?? 'running') : 'ended'}${m.task ? ` — task: ${m.task}` : ''}`
    )
  ].join('\n')
}

const clean = (v: unknown): string =>
  typeof v === 'string'
    ? [...v]
        .map((c) => (c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f ? ' ' : c))
        .join('')
        .trim()
        .slice(0, MAX_TEXT)
    : ''

/** One inbox line → a message, or undefined when it isn't a valid message from this team. */
export function parseLine(
  line: string,
  team: Team,
  id: string,
  now: number
): TeamMessage | undefined {
  let raw: Record<string, unknown>
  try {
    raw = JSON.parse(line)
  } catch {
    return undefined
  }
  const from = clean(raw.from)
  const sender = team.members.find((m) => m.name === from)
  if (!sender && from !== COMMANDER) return undefined
  const spawn = clean(raw.spawn)
  if (spawn) {
    if (sender?.role !== 'lieutenant') return undefined
    return { id, from, to: 'team', text: spawn, spawn, at: now, status: 'waiting' }
  }
  const to = clean(raw.to)
  const text = clean(raw.text)
  const known =
    to === COMMANDER ||
    team.members.some((m) => m.name === to) ||
    (sender?.role === 'lieutenant' && !!otherTeam(to))
  if (!text || !known || to === from) return undefined
  return { id, from, to, text, at: now, status: 'waiting' }
}

/** What happens to a new message: delivered (auto), waiting (ask), or held by a guard. */
export function decide(msg: TeamMessage, team: Team, now: number): TeamMessage {
  const hold = (note: string): TeamMessage => ({ ...msg, status: 'held', note })
  if (msg.spawn) {
    const soldiers = team.members.filter((m) => m.role === 'soldier' && m.alive).length
    if (soldiers >= MAX_SOLDIERS) return hold(`already ${MAX_SOLDIERS} soldiers`)
  } else {
    const target = team.members.find((m) => m.name === msg.to)
    if (target && !target.alive) return hold(`${msg.to} has ended`)
    const repeat = team.log.some(
      (m) =>
        m.from === msg.from &&
        m.to === msg.to &&
        m.text === msg.text &&
        now - m.at < REPEAT_WINDOW_MS
    )
    if (repeat) return hold('same message again (looks like a loop)')
  }
  if (team.mode === 'ask') return { ...msg, status: 'waiting' }
  const lastMinute = team.log.filter(
    (m) => m.status === 'delivered' && now - m.at < MINUTE_MS
  ).length
  if (lastMinute >= MAX_PER_MINUTE) return hold(`more than ${MAX_PER_MINUTE} messages a minute`)
  return { ...msg, status: 'delivered' }
}

/** What the receiving agent sees: who it's from, so it never mistakes it for the user. */
export const stamped = (msg: TeamMessage, fromRole: string): string =>
  `[Message from ${msg.from} (${fromRole}) via Pointsman] ${msg.text}`
