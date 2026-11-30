// Pure helpers for the Teams section: member tree, soldier limit, log lines. No I/O, no state.
import type { Light, SessionView, Team, TeamMember, TeamMessage } from '../../shared/types'

/** A team's lieutenant can call in at most this many soldiers (main enforces it too). */
export const MAX_SOLDIERS = 4
/** Log lines shown before "Show all". */
export const LOG_PREVIEW = 8

export interface MemberNode {
  member: TeamMember
  children: MemberNode[]
}

/**
 * Members as a tree by `parent`: roots first (the lieutenant ahead of any orphan), children in team order.
 * Members whose parent is missing become roots; members caught in a parent cycle are added as roots too.
 */
export function memberTree(members: readonly TeamMember[]): MemberNode[] {
  const names = new Set(members.map((m) => m.name))
  const isRoot = (m: TeamMember): boolean =>
    !m.parent || !names.has(m.parent) || m.parent === m.name
  const seen = new Set<string>()
  const build = (m: TeamMember): MemberNode => {
    seen.add(m.name)
    const children = members.filter((c) => c.parent === m.name && !isRoot(c) && !seen.has(c.name))
    return { member: m, children: children.map(build) }
  }
  const lieutenantFirst = [...members.filter(isRoot)].sort(
    (a, b) => Number(b.role === 'lieutenant') - Number(a.role === 'lieutenant')
  )
  const roots = lieutenantFirst.map(build)
  // members only reachable through a cycle: each stray pulls in the rest of its loop, so check `seen` as we go
  const strays = members.reduce<MemberNode[]>(
    (acc, m) => (seen.has(m.name) ? acc : [...acc, build(m)]),
    []
  )
  return [...roots, ...strays]
}

export function soldierCount(team: Team): number {
  return team.members.filter((m) => m.role === 'soldier').length
}

export function canAddSoldier(team: Team): boolean {
  return soldierCount(team) < MAX_SOLDIERS
}

/** What a member's lamp shows: its live session's light, "ended" once its tab ended, idle until it's seen. */
export function memberLight(member: TeamMember, sessions: readonly SessionView[]): Light | 'ended' {
  if (!member.alive) return 'ended'
  return sessions.find((s) => s.pid === member.pid)?.light ?? 'idle'
}

/** "lieutenant → soldier-1: run the tests", or for a spawn request "lieutenant asks for a soldier: <task>". */
export function logLine(msg: TeamMessage): string {
  if (msg.spawn !== undefined) return `${msg.from} asks for a soldier: ${msg.spawn}`
  return `${msg.from} → ${msg.to}: ${msg.text}`
}

export function statusLabel(msg: TeamMessage): string {
  if (msg.status === 'delivered') return msg.spawn !== undefined ? 'Started' : 'Delivered'
  if (msg.status === 'waiting') return 'Waiting for you'
  if (msg.status === 'queued') return 'Queued: goes in when it’s back at its prompt'
  return msg.note ? `Held: ${msg.note}` : 'Held'
}

/** The last `LOG_PREVIEW` messages, or all of them; newest last either way. */
export function visibleLog(log: readonly TeamMessage[], showAll: boolean): TeamMessage[] {
  return showAll ? [...log] : log.slice(-LOG_PREVIEW)
}

/** An IPC rejection as one plain sentence ("Error invoking remote method …: Error: reason" → "reason"). */
export function errorText(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err)
  return message.replace(/^.*Error: /, '')
}
