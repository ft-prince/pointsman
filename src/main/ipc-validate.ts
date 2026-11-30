// Every IPC argument check, as pure functions (tested in ipc-validate.test.ts). ipc.ts uses them before anything
// reaches the filesystem, a shell, gh, a pty or process.kill.

import { statSync } from 'node:fs'
import { MAX_QUERY_LENGTH } from './github'
import {
  CADENCES,
  EFFORTS,
  MODEL_ALIASES,
  REPO_LANGUAGES,
  REPO_SORTS,
  TEAM_MODES,
  TRENDING_TOPICS,
  type AgentStart,
  type NewAutopilot,
  type NewCard,
  type PtyRequest,
  type RepoFilter,
  type SearchKind,
  type TeamMode,
  type TrendingTopic
} from '../shared/types'

export const MAX_ID_LENGTH = 200
export const MAX_PATH_LENGTH = 4096
export const MAX_PTY_INPUT = 64 * 1024
export const MAX_TASK_LENGTH = 8 * 1024
export const MAX_TITLE_LENGTH = 200
export const MAX_TERMINAL_SIZE = 10_000
export const MAX_TRENDING_DAYS = 90
export const MAX_ORDER_LENGTH = 2000
export const MAX_MIN_STARS = 1_000_000
export const MAX_PID = 99_999_999
export const GOOGLE_SEARCH = 'https://www.google.com/search?q='
const SEARCH_KINDS: readonly SearchKind[] = ['skill', 'plugin', 'mcp']

export const fail = (what: string): never => {
  throw new Error(`pointsman: invalid ${what}`)
}

export function str(v: unknown, what: string, max: number, min = 0): string {
  if (typeof v !== 'string' || v.length < min || v.length > max) return fail(what)
  return v
}

export const optStr = (v: unknown, what: string, max: number): string | undefined =>
  v === undefined || v === null ? undefined : str(v, what, max)

export function kind(v: unknown): SearchKind {
  return SEARCH_KINDS.find((k) => k === v) ?? fail('search kind')
}

export function query(v: unknown): string {
  const q = str(v, 'query', MAX_QUERY_LENGTH * 2).trim()
  return q.length >= 1 && q.length <= MAX_QUERY_LENGTH ? q : fail('query')
}

/** `v` must be one of `allowed` (or absent). */
export function oneOf<T extends string>(
  v: unknown,
  allowed: readonly T[],
  what: string
): T | undefined {
  if (v === undefined || v === null) return undefined
  return allowed.find((a) => a === v) ?? fail(what)
}

/** Typed into a shell's line editor: tabs, newlines and escapes would act as keys, so they become spaces. */
export const oneLine = (v: string | undefined): string | undefined =>
  v && [...v].map((c) => (c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f ? ' ' : c)).join('')

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const sessionUuid = (v: unknown): string =>
  typeof v === 'string' && UUID.test(v) ? v : fail('session id to resume')

export function agentStart(v: unknown): AgentStart | undefined {
  if (v === undefined || v === null) return undefined
  if (typeof v !== 'object') return fail('agent')
  const a = v as Record<string, unknown>
  return {
    task: oneLine(optStr(a.task, 'task', MAX_TASK_LENGTH)),
    model: oneOf(a.model, MODEL_ALIASES, 'model'),
    effort: oneOf(a.effort, EFFORTS, 'effort'),
    name: oneLine(optStr(a.name, 'name', MAX_TITLE_LENGTH)),
    resume: a.resume === undefined || a.resume === null ? undefined : sessionUuid(a.resume),
    assistant: a.assistant === true
  }
}

export function repoFilter(v: unknown): RepoFilter | undefined {
  if (v === undefined || v === null) return undefined
  if (typeof v !== 'object') return fail('filter')
  const f = v as Record<string, unknown>
  const minStars = f.minStars ?? 0
  if (
    !Number.isInteger(minStars) ||
    (minStars as number) < 0 ||
    (minStars as number) > MAX_MIN_STARS
  )
    return fail('minimum stars')
  return {
    sort: oneOf(f.sort, REPO_SORTS, 'sort') ?? 'stars',
    minStars: minStars as number,
    language: oneOf(f.language, REPO_LANGUAGES, 'language')
  }
}

export function topic(v: unknown): TrendingTopic {
  return oneOf(v, TRENDING_TOPICS, 'topic') ?? fail('topic')
}

export function size(v: unknown, what: string): number {
  return Number.isInteger(v) && (v as number) > 0 && (v as number) <= MAX_TERMINAL_SIZE
    ? (v as number)
    : fail(what)
}

export function ptyRequest(v: unknown): PtyRequest {
  if (v === undefined || v === null) return {}
  if (typeof v !== 'object') return fail('pty request')
  const r = v as Record<string, unknown>
  return {
    cwd: optStr(r.cwd, 'cwd', MAX_PATH_LENGTH),
    command: optStr(r.command, 'command', MAX_PTY_INPUT),
    run: r.run === true,
    agent: agentStart(r.agent),
    title: optStr(r.title, 'title', MAX_TITLE_LENGTH)
  }
}

export const isDirectory = (p: string): boolean => {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}

export function teamMode(v: unknown): TeamMode {
  return oneOf(v, TEAM_MODES, 'team mode') ?? fail('team mode')
}

export const MAX_CARD_TASK = MAX_TASK_LENGTH
export const MAX_NOTE_LENGTH = MAX_ORDER_LENGTH

/** A folder that exists, or fail. */
const folder = (v: unknown): string => {
  const p = str(v, 'path', MAX_PATH_LENGTH, 1)
  return isDirectory(p) ? p : fail('path (not a directory)')
}

/** The task may span lines (the agent gets it as one quoted argument); other control characters go. */
const taskText = (v: unknown): string => {
  const t = str(v, 'task', MAX_CARD_TASK, 1)
    .split('\n')
    .map((line) => oneLine(line) ?? '')
    .join('\n')
    .trim()
  return t || fail('task (empty)')
}

export function newCard(v: unknown): NewCard {
  if (typeof v !== 'object' || v === null) return fail('card')
  const c = v as Record<string, unknown>
  return {
    title: oneLine(optStr(c.title, 'title', MAX_TITLE_LENGTH))?.trim() || undefined,
    task: taskText(c.task),
    cwd: folder(c.cwd),
    isolate: c.isolate === true,
    model: oneOf(c.model, MODEL_ALIASES, 'model'),
    effort: oneOf(c.effort, EFFORTS, 'effort')
  }
}

const DAYS_IN_WEEK = 7

export function newAutopilot(v: unknown): NewAutopilot {
  const card = newCard(v)
  const a = v as Record<string, unknown>
  const at = str(a.at, 'time', 5, 5)
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(at)) return fail('time')
  const cadence = oneOf(a.cadence, CADENCES, 'cadence') ?? fail('cadence')
  const day =
    cadence !== 'weekly'
      ? undefined
      : Number.isInteger(a.day) && (a.day as number) >= 0 && (a.day as number) < DAYS_IN_WEEK
        ? (a.day as number)
        : fail('day')
  const title = card.title ?? card.task.split('\n')[0].slice(0, MAX_TITLE_LENGTH)
  return { ...card, title, cadence, at, day }
}

/** Your note to a card's agent: one line, like an order. */
export function cardNote(v: unknown): string {
  const n = oneLine(str(v, 'note', MAX_NOTE_LENGTH, 1))?.trim()
  return n || fail('note (empty)')
}
