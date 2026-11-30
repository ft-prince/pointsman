import type { FileCollision, Light, SessionView, TokenCounts } from '../../shared/types'
import { costOf, formatCost, formatTokens, totalTokens } from './cost'

export const LIGHT_ORDER: Light[] = ['stuck', 'waiting', 'working', 'idle']

export const needsYou = (s: SessionView): boolean => s.light === 'stuck' || s.light === 'waiting'

export function timeAgo(then: number | undefined, now: number): string {
  if (!then) return ''
  const s = Math.max(0, Math.round((now - then) / 1000))
  if (s < 60) return 'now'
  if (s < 3600) return `${Math.round(s / 60)}m`
  if (s < 86400) return `${Math.round(s / 3600)}h`
  return `${Math.round(s / 86400)}d`
}

/** Path relative to the session's folder, else the last two segments, so the filename is always visible. */
export const shortPath = (file: string, cwd: string): string => {
  if (file.startsWith(cwd + '/')) return file.slice(cwd.length + 1)
  const parts = file.split('/').filter(Boolean)
  return parts.length > 2 ? `…/${parts.slice(-2).join('/')}` : file
}

/** "/Users/me/code/shop-api" → "shop-api · ~/code/shop-api": the name first, so long paths stay readable. */
export function folderLabel(path: string): string {
  const short = path.replace(/^\/Users\/[^/]+/, '~')
  return `${path.split('/').filter(Boolean).pop() ?? path} · ${short}`
}

/** "claude-opus-5-5" → "Opus 5.5"; anything unexpected passes through. */
export function modelLabel(id: string | undefined): string | undefined {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d+))?/.exec(id ?? '')
  if (!m) return id
  return `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}`
}

const VERB: Record<string, string> = {
  Edit: 'editing',
  MultiEdit: 'editing',
  Write: 'writing',
  Read: 'reading',
  Bash: 'running',
  Grep: 'searching for',
  Glob: 'looking for',
  WebFetch: 'reading',
  WebSearch: 'searching the web for'
}

/** "Bash · npm test" → "running npm test"; unknown tools pass through as "using X". */
export function describeTool(lastTool: string | undefined): string {
  if (!lastTool) return 'thinking'
  const [tool, ...rest] = lastTool.split(' · ')
  const what = rest.join(' · ')
  const verb = VERB[tool]
  if (verb) return what ? `${verb} ${what}` : verb
  return what ? `using ${tool}: ${what}` : `using ${tool}`
}

/** The bold word and the plain rest of a row's status line. */
export function describeState(s: SessionView): [string, string] {
  switch (s.light) {
    case 'stuck':
      return ['Stuck', s.stuckReason ?? 'keeps failing']
    case 'waiting':
      return ['Waiting for you', '']
    case 'working':
      return ['Working', describeTool(s.lastTool)]
    default:
      return ['Idle', '']
  }
}

export interface ProjectGroup {
  cwd: string
  project: string
  sessions: SessionView[]
  collisions: FileCollision[]
}

const byLight = (a: SessionView, b: SessionView): number =>
  LIGHT_ORDER.indexOf(a.light) - LIGHT_ORDER.indexOf(b.light) ||
  (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0)

/** One group per folder. Groups with someone who needs you come first, then the most recently active. */
export function groupByProject(
  sessions: SessionView[],
  collisions: FileCollision[]
): ProjectGroup[] {
  const cwds = [...new Set(sessions.map((s) => s.cwd))]
  const groups = cwds.map((cwd) => {
    const members = sessions.filter((s) => s.cwd === cwd).sort(byLight)
    const ids = new Set(members.map((s) => s.sessionId))
    return {
      cwd,
      project: members[0].project,
      sessions: members,
      collisions: collisions.filter((c) => c.sessionIds.some((id) => ids.has(id)))
    }
  })
  const rank = (g: ProjectGroup): number => (g.sessions.some(needsYou) ? 0 : 1)
  const latest = (g: ProjectGroup): number =>
    Math.max(...g.sessions.map((s) => s.lastActivityAt ?? 0))
  return groups.sort((a, b) => rank(a) - rank(b) || latest(b) - latest(a))
}

/** "1.2M tokens · ≈$3.10" (cost only when the model's price is known); "" when nothing was used yet. */
export function usageText(usage: Record<string, TokenCounts> | undefined): string {
  const tokens = totalTokens(usage)
  if (!tokens) return ''
  const cost = costOf(usage)
  return `${formatTokens(tokens)} tokens${cost === undefined ? '' : ` · ≈${formatCost(cost)}`}`
}

/** All sessions' usage merged by model, for the running total. */
export function allUsage(sessions: SessionView[]): Record<string, TokenCounts> {
  const out: Record<string, TokenCounts> = {}
  for (const [model, t] of sessions.flatMap((s) => Object.entries(s.usage ?? {}))) {
    const cur = out[model] ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
    out[model] = {
      input: cur.input + t.input,
      output: cur.output + t.output,
      cacheRead: cur.cacheRead + t.cacheRead,
      cacheWrite: cur.cacheWrite + t.cacheWrite
    }
  }
  return out
}

/** "mcp__Browser__browser_batch" → "browser batch"; plain tool names pass through. */
export function toolDisplayName(tool: string): string {
  const m = /^mcp__.+?__(.+)$/.exec(tool)
  return m ? m[1].replace(/_/g, ' ') : tool
}

/** "Bash ×4, browser batch ×2": counts merged after renaming, most used first. */
export function toolsSummary(tools: [string, number][]): string {
  const merged = new Map<string, number>()
  for (const [t, n] of tools)
    merged.set(toolDisplayName(t), (merged.get(toolDisplayName(t)) ?? 0) + n)
  return [...merged]
    .sort((a, b) => b[1] - a[1])
    .map(([t, n]) => `${t} ×${n}`)
    .join(', ')
}

/** Your prompt as you'd read it: pasted blocks become "[pasted text]", other markup tags go. */
export function cleanPrompt(text: string): string {
  return text
    .replace(/<pasted_content[^>]*>[\s\S]*?(<\/pasted_content>|$)/g, '[pasted text]')
    .replace(/<\/?[a-z_-]+[^>]*>/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Electron wraps main-process errors as "Error invoking remote method 'x': Error: <message>"; keep the message. */
export function plainError(err: unknown, fallback = 'Something went wrong.'): string {
  const message = err instanceof Error ? err.message : String(err)
  return message.replace(/^.*Error: /, '') || fallback
}
