// Sessions that ended in the last days and can be resumed (`--resume <id>`). Read-only, like everything that
// touches the agent's folder. Only the head and tail of each transcript are read: some are 100+ MB, and the
// first prompt, folder and title sit at the start while the last model sits at the end.

import { open, readdir, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type { RecentSession } from '../shared/types'
import { PROJECTS_DIR } from './sources'

const DAY_MS = 24 * 60 * 60 * 1000
const MAX_AGE_MS = 7 * DAY_MS
const MAX_SESSIONS = 30
const MIN_BYTES = 2 * 1024
const HEAD_BYTES = 256 * 1024
const TAIL_BYTES = 256 * 1024
const TITLE_MAX = 80
const SESSION_ID = /^[0-9a-f-]{36}$/i
/** The desktop app's placeholder name; your first prompt says more. */
const PLACEHOLDER_TITLES = new Set(['New session'])

export interface RecentSummary {
  cwd?: string
  /** the name the session was given (renamed or auto-named), if any */
  title?: string
  /** your first real prompt, one line, shortened */
  firstPrompt?: string
  /** real prompts seen in the lines given (approximate for huge transcripts: only head and tail are read) */
  prompts: number
  model?: string
}

type Entry = Record<string, unknown>

const asRecord = (v: unknown): Entry => (v && typeof v === 'object' ? (v as Entry) : {})
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : undefined)

function parse(line: string): Entry | undefined {
  try {
    const v: unknown = JSON.parse(line)
    return v && typeof v === 'object' ? (v as Entry) : undefined
  } catch {
    return undefined // partial line at a read boundary, or a corrupt line
  }
}

/** One line of what you typed: pasted blocks and image placeholders removed, shortened. */
export function cleanPrompt(text: string): string {
  const line =
    text
      .replace(/<pasted_content[\s\S]*?(<\/pasted_content>|$)/g, ' ')
      .replace(/\[Image #\d+\]/g, ' ')
      .split('\n')
      .map((l) => l.trim())
      .find(Boolean) ?? ''
  return line.length > TITLE_MAX ? `${line.slice(0, TITLE_MAX - 1)}…` : line
}

/** The text of a prompt you typed, or undefined for plumbing (meta lines, tool results, command wrappers). */
function promptText(entry: Entry): string | undefined {
  if (entry.type !== 'user' || entry.isMeta === true || entry.isSidechain === true) return undefined
  const content = asRecord(entry.message).content
  const text =
    typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? content
            .map(asRecord)
            .filter((b) => b.type === 'text' && typeof b.text === 'string')
            .map((b) => b.text as string)
            .join('\n')
        : ''
  const trimmed = text.trimStart()
  const isWrapper = trimmed.startsWith('<') && !trimmed.startsWith('<pasted_content') // pastes are yours
  return trimmed && !isWrapper ? trimmed : undefined
}

function nameOf(entry: Entry): string | undefined {
  const name =
    entry.type === 'custom-title'
      ? str(entry.customTitle)
      : entry.type === 'agent-name'
        ? str(entry.agentName)
        : entry.type === 'summary'
          ? str(entry.summary)
          : undefined
  return name && !PLACEHOLDER_TITLES.has(name.trim()) ? name.trim() : undefined
}

/** What the recent list needs from transcript lines. Later names win (a rename comes after the auto-name). */
export function summarizeForRecent(lines: string[]): RecentSummary {
  let cwd: string | undefined
  let title: string | undefined
  let firstPrompt: string | undefined
  let prompts = 0
  let model: string | undefined
  for (const line of lines) {
    const entry = parse(line)
    if (!entry) continue
    cwd ??= str(entry.cwd)
    title = nameOf(entry) ?? title
    const prompt = promptText(entry)
    if (prompt !== undefined) {
      prompts += 1
      firstPrompt ||= cleanPrompt(prompt) || undefined
    }
    const m = entry.type === 'assistant' ? str(asRecord(entry.message).model) : undefined
    if (m?.startsWith('claude')) model = m
  }
  return { cwd, title: title ? cleanPrompt(title) : undefined, firstPrompt, prompts, model }
}

async function readRange(path: string, size: number): Promise<string[]> {
  const fh = await open(path, 'r')
  try {
    const read = async (start: number, length: number): Promise<string> => {
      const buf = Buffer.alloc(length)
      const { bytesRead } = await fh.read(buf, 0, length, start)
      return buf.subarray(0, bytesRead).toString('utf8')
    }
    if (size <= HEAD_BYTES + TAIL_BYTES) return (await read(0, size)).split('\n')
    const head = (await read(0, HEAD_BYTES)).split('\n').slice(0, -1) // last line is cut off
    const tail = (await read(size - TAIL_BYTES, TAIL_BYTES)).split('\n').slice(1) // first line is cut off
    return [...head, ...tail]
  } finally {
    await fh.close()
  }
}

interface Candidate {
  path: string
  sessionId: string
  mtimeMs: number
  size: number
}

/** Ended sessions never change, so each transcript is read once per mtime. */
const cache = new Map<string, { mtimeMs: number; size: number; summary: RecentSummary }>()

async function summaryOf(c: Candidate): Promise<RecentSummary | undefined> {
  const hit = cache.get(c.path)
  if (hit && hit.mtimeMs === c.mtimeMs && hit.size === c.size) return hit.summary
  try {
    const summary = summarizeForRecent(await readRange(c.path, c.size))
    cache.set(c.path, { mtimeMs: c.mtimeMs, size: c.size, summary })
    return summary
  } catch (err) {
    console.error(`pointsman: could not read transcript ${c.path}:`, err)
    return undefined
  }
}

async function candidatesIn(
  dir: string,
  liveIds: Set<string>,
  since: number
): Promise<Candidate[]> {
  const names = await readdir(dir).catch(() => [] as string[])
  const found = await Promise.all(
    names
      .filter((n) => n.endsWith('.jsonl'))
      .map((n) => ({ path: join(dir, n), sessionId: basename(n, '.jsonl') }))
      .filter((f) => SESSION_ID.test(f.sessionId) && !liveIds.has(f.sessionId))
      .map(async (f) => {
        const st = await stat(f.path).catch(() => null)
        return st && st.isFile() ? { ...f, mtimeMs: st.mtimeMs, size: st.size } : undefined
      })
  )
  return found.filter((c): c is Candidate => !!c && c.mtimeMs >= since && c.size >= MIN_BYTES)
}

function toRecent(c: Candidate, s: RecentSummary | undefined): RecentSession | undefined {
  if (!s?.cwd || s.prompts === 0) return undefined // nothing to resume, or nowhere to resume it
  const project = s.cwd.split('/').filter(Boolean).pop() ?? s.cwd
  return {
    sessionId: c.sessionId,
    title: s.title ?? s.firstPrompt ?? project,
    cwd: s.cwd,
    project,
    lastActivityAt: c.mtimeMs,
    ...(s.model ? { model: s.model } : {}),
    prompts: s.prompts
  }
}

/** Sessions from the last 7 days that aren't running now, newest first, at most 30. */
export async function listRecent(
  liveIds: Set<string>,
  now = Date.now(),
  dir = PROJECTS_DIR
): Promise<RecentSession[]> {
  const projectDirs = await readdir(dir).catch(() => [] as string[])
  const all = (
    await Promise.all(projectDirs.map((d) => candidatesIn(join(dir, d), liveIds, now - MAX_AGE_MS)))
  ).flat()
  const sorted = [...all].sort((a, b) => b.mtimeMs - a.mtimeMs)
  const kept: RecentSession[] = []
  // read in batches so a long week of sessions doesn't mean reading every transcript
  for (let i = 0; i < sorted.length && kept.length < MAX_SESSIONS; i += MAX_SESSIONS) {
    const batch = sorted.slice(i, i + MAX_SESSIONS)
    const summaries = await Promise.all(batch.map(summaryOf))
    const rows = batch.map((c, j) => toRecent(c, summaries[j]))
    kept.push(...rows.filter((r): r is RecentSession => r !== undefined))
  }
  return kept.slice(0, MAX_SESSIONS)
}
