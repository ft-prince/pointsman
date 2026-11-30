// Pure logic: turn raw session files + transcript lines into what the Radar shows.
// No fs here, so it's all testable (radar.test.ts).

import type { FeedItem, FileCollision, Light, SessionView, SharedFolder } from '../shared/types'

/** Recent window for "edited recently", collisions and "waiting for you". */
export const RECENT_MS = 10 * 60 * 1000
/** An idle session whose last activity is older than this is parked, not waiting. */
export const WAITING_MS = 30 * 60 * 1000
/** Consecutive failed tool calls that count as stuck. */
export const ERROR_STREAK = 3
/** Edits to one file within the recent tool calls that count as going in circles. */
export const SAME_FILE_EDITS = 5
const RECENT_TOOL_CALLS = 20
/** Steps kept for the Monitor feed, and how long one line may be. */
export const FEED_LENGTH = 15
const FEED_TEXT_MAX = 200

const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])

/** ~/.claude/sessions/<pid>.json, only the fields we use. */
export interface RawSession {
  pid: number
  sessionId: string
  cwd: string
  name?: string
  status?: string
  entrypoint?: string
  statusUpdatedAt?: number
  updatedAt?: number
  /** when the process started (UTC, `ps -o lstart` format); guards against reused pids */
  procStart?: string
}

export interface TranscriptSummary {
  branch?: string
  currentFile?: string
  lastTool?: string
  lastActivityAt?: number
  editedFiles: string[]
  stuckReason?: string
  model?: string
  recent?: FeedItem[]
}

interface ToolCall {
  name: string
  input: Record<string, unknown>
  at: number
}

const asRecord = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {}

const fileOf = (input: Record<string, unknown>): string | undefined => {
  const p = input.file_path ?? input.notebook_path
  return typeof p === 'string' ? p : undefined
}

/** "mcp__server__tool" → "server · tool" */
const toolName = (name: string): string => {
  const m = /^mcp__(.+?)__(.+)$/.exec(name)
  return m ? `${m[1]} · ${m[2]}` : name
}

function toolLabel(call: ToolCall): string {
  const file = fileOf(call.input)
  const name = toolName(call.name)
  if (file) return `${name} · ${file.split('/').pop()}`
  const cmd = call.input.command ?? call.input.pattern ?? call.input.description
  return typeof cmd === 'string' ? `${name} · ${cmd.split('\n')[0].slice(0, 60)}` : name
}

/** First non-empty line, shortened. */
const oneLine = (text: string): string => {
  const line =
    text
      .split('\n')
      .find((l) => l.trim())
      ?.trim() ?? ''
  return line.length > FEED_TEXT_MAX ? `${line.slice(0, FEED_TEXT_MAX - 1)}…` : line
}

const textOf = (content: unknown): string =>
  typeof content === 'string'
    ? content
    : Array.isArray(content)
      ? content
          .map(asRecord)
          .map((b) => (typeof b.text === 'string' ? b.text : ''))
          .join('\n')
      : ''

/** Feed lines from one transcript entry. Plumbing (meta lines, command wrappers, reminders) is skipped. */
export function feedItems(entry: Record<string, unknown>, at?: number): FeedItem[] {
  if (entry.isMeta === true || entry.isSidechain === true) return []
  const content = asRecord(entry.message).content
  const item = (kind: FeedItem['kind'], text: string): FeedItem[] => {
    const line = oneLine(text)
    return line && !line.startsWith('<') ? [{ at, kind, text: line }] : []
  }
  if (entry.type === 'user' && typeof content === 'string') return item('you', content)
  if (!Array.isArray(content)) return []
  return content.map(asRecord).flatMap((b): FeedItem[] => {
    if (entry.type === 'user' && b.type === 'text' && typeof b.text === 'string')
      return item('you', b.text)
    if (b.type === 'tool_result' && b.is_error === true) return item('error', textOf(b.content))
    if (b.type === 'tool_use' && typeof b.name === 'string')
      return item('tool', toolLabel({ name: b.name, input: asRecord(b.input), at: 0 }))
    if (entry.type === 'assistant' && b.type === 'text' && typeof b.text === 'string')
      return item('said', b.text)
    return []
  })
}

/** Parse JSONL lines (tail of a transcript). Unknown or broken lines are skipped. */
export function summarizeTranscript(lines: string[], now: number): TranscriptSummary {
  const calls: ToolCall[] = []
  const errors: boolean[] = [] // tool results in order: true = failed
  let branch: string | undefined
  let lastActivityAt: number | undefined
  let model: string | undefined
  const recent: FeedItem[] = []

  for (const line of lines) {
    let entry: Record<string, unknown>
    try {
      entry = JSON.parse(line)
    } catch {
      continue // partial first line of a tail read, or a corrupt line
    }
    if (entry.type !== 'assistant' && entry.type !== 'user') continue
    const at = Date.parse(String(entry.timestamp))
    if (!Number.isNaN(at)) lastActivityAt = at
    if (typeof entry.gitBranch === 'string' && entry.gitBranch) branch = entry.gitBranch

    recent.push(...feedItems(entry, Number.isNaN(at) ? undefined : at))
    const message = asRecord(entry.message)
    if (
      entry.type === 'assistant' &&
      typeof message.model === 'string' &&
      message.model.startsWith('claude')
    )
      model = message.model
    const content = message.content
    if (!Array.isArray(content)) continue
    for (const block of content.map(asRecord)) {
      if (block.type === 'tool_use' && typeof block.name === 'string') {
        calls.push({
          name: block.name,
          input: asRecord(block.input),
          at: Number.isNaN(at) ? 0 : at
        })
      } else if (block.type === 'tool_result') {
        errors.push(block.is_error === true)
      }
    }
  }

  const last = calls.at(-1)
  const currentFile = [...calls]
    .reverse()
    .map((c) => fileOf(c.input))
    .find(Boolean)

  const editedFiles: string[] = []
  for (const c of [...calls].reverse()) {
    const f = fileOf(c.input)
    if (EDIT_TOOLS.has(c.name) && f && now - c.at <= RECENT_MS && !editedFiles.includes(f))
      editedFiles.push(f)
  }

  return {
    branch,
    currentFile,
    lastTool: last && toolLabel(last),
    lastActivityAt,
    editedFiles,
    stuckReason: stuckReason(calls, errors),
    model,
    recent: recent.slice(-FEED_LENGTH)
  }
}

function stuckReason(calls: ToolCall[], errors: boolean[]): string | undefined {
  const tail = errors.slice(-ERROR_STREAK)
  if (tail.length === ERROR_STREAK && tail.every(Boolean))
    return `${ERROR_STREAK} failed tool calls in a row`

  const counts = new Map<string, number>()
  for (const c of calls.slice(-RECENT_TOOL_CALLS)) {
    const f = fileOf(c.input)
    if (EDIT_TOOLS.has(c.name) && f) counts.set(f, (counts.get(f) ?? 0) + 1)
  }
  for (const [file, n] of counts) {
    if (n >= SAME_FILE_EDITS)
      return `edited ${file.split('/').pop()} ${n}× in its last ${RECENT_TOOL_CALLS} steps`
  }
  return undefined
}

export function lightFor(status: string, summary: TranscriptSummary, now: number): Light {
  if (status === 'busy') return summary.stuckReason ? 'stuck' : 'working'
  if (status === 'idle') {
    const recent =
      summary.lastActivityAt !== undefined && now - summary.lastActivityAt <= WAITING_MS
    return recent ? 'waiting' : 'idle'
  }
  // ponytail: any other status (e.g. a permission prompt) is treated as "needs you"; map new values as they appear
  return 'waiting'
}

const SOURCE: Record<string, string> = { cli: 'terminal', 'claude-desktop': 'desktop' }

const NAME_FROM_PROMPT = 40
/** An unnamed session is called by what you last asked it, so "untitled" rows can be told apart. */
function lastAsked(summary: TranscriptSummary): string | undefined {
  const text = [...(summary.recent ?? [])].reverse().find((f) => f.kind === 'you')?.text
  return (
    text &&
    (text.length > NAME_FROM_PROMPT ? `${text.slice(0, NAME_FROM_PROMPT - 1).trimEnd()}…` : text)
  )
}

export function toView(raw: RawSession, summary: TranscriptSummary, now: number): SessionView {
  const status = raw.status ?? 'unknown'
  return {
    pid: raw.pid,
    sessionId: raw.sessionId,
    name: raw.name || lastAsked(summary) || 'untitled',
    cwd: raw.cwd,
    project: raw.cwd.split('/').filter(Boolean).pop() ?? raw.cwd,
    source: SOURCE[raw.entrypoint ?? ''] ?? raw.entrypoint ?? 'unknown',
    branch: summary.branch,
    light: lightFor(status, summary, now),
    status,
    currentFile: summary.currentFile,
    lastTool: summary.lastTool,
    lastActivityAt: summary.lastActivityAt ?? raw.statusUpdatedAt ?? raw.updatedAt,
    editedFiles: summary.editedFiles,
    stuckReason: summary.stuckReason,
    model: summary.model,
    recent: summary.recent
  }
}

export function findCollisions(sessions: SessionView[]): FileCollision[] {
  const byFile = new Map<string, string[]>()
  for (const s of sessions) {
    for (const f of s.editedFiles) byFile.set(f, [...(byFile.get(f) ?? []), s.sessionId])
  }
  return [...byFile]
    .filter(([, ids]) => ids.length > 1)
    .map(([file, sessionIds]) => ({ file, sessionIds }))
}

export function findSharedFolders(sessions: SessionView[]): SharedFolder[] {
  const byCwd = new Map<string, string[]>()
  for (const s of sessions.filter((x) => x.light !== 'idle')) {
    byCwd.set(s.cwd, [...(byCwd.get(s.cwd) ?? []), s.sessionId])
  }
  return [...byCwd]
    .filter(([, ids]) => ids.length > 1)
    .map(([cwd, sessionIds]) => ({ cwd, sessionIds }))
}
