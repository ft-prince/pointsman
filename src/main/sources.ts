// Reads the coding agent's local files (~/.claude). Formats are undocumented, so everything here is defensive:
// a file we can't parse is skipped, never fatal.

import { execFile } from 'node:child_process'
import { open, readdir, readFile, stat } from 'node:fs/promises'
import { promisify } from 'node:util'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  findCollisions,
  findSharedFolders,
  summarizeTranscript,
  toView,
  type RawSession,
  type TranscriptSummary
} from './radar'
import type { RadarSnapshot, SessionView } from '../shared/types'
import { pruneHistory } from './history'
import { pruneUsage, sessionUsage } from './usage'

export const AGENT_DIR = join(homedir(), '.claude')
const SESSIONS_DIR = join(AGENT_DIR, 'sessions')
export const PROJECTS_DIR = join(AGENT_DIR, 'projects')
/** Only the end of a transcript matters; some lines carry whole images, so read generously. */
const TAIL_BYTES = 512 * 1024

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM' // exists, owned by someone else
  }
}

function parseSession(text: string): RawSession | undefined {
  try {
    const d = JSON.parse(text)
    if (typeof d.pid !== 'number' || typeof d.sessionId !== 'string' || typeof d.cwd !== 'string')
      return undefined
    return d
  } catch {
    return undefined
  }
}

const run = promisify(execFile)
const norm = (t: string): string => t.trim().replace(/\s+/g, ' ')
/** pid → verdict for a given recorded start time (a pid's start time never changes) */
const started = new Map<string, boolean>()

/**
 * True when the process really is the one the session file describes. Files outlive crashed processes and pids get
 * reused, so a stale file could otherwise point Go/End/orders at an unrelated program. `procStart` is written in UTC.
 */
export async function isSameProcess(pid: number, procStart: string | undefined): Promise<boolean> {
  if (!procStart) return true // older agent versions don't record it
  const key = `${pid}|${procStart}`
  const known = started.get(key)
  if (known !== undefined) return known
  const { stdout } = await run('ps', ['-o', 'lstart=', '-p', String(pid)], {
    env: { ...process.env, TZ: 'UTC' }
  }).catch(() => ({ stdout: '' }))
  const same = norm(stdout) === norm(procStart)
  started.set(key, same)
  return same
}

export async function readLiveSessions(): Promise<RawSession[]> {
  const names = (await readdir(SESSIONS_DIR).catch(() => [])).filter((n) => n.endsWith('.json'))
  const raw = await Promise.all(
    names.map((n) => readFile(join(SESSIONS_DIR, n), 'utf8').catch(() => ''))
  )
  const alive = raw.map(parseSession).filter((s): s is RawSession => !!s && isAlive(s.pid))
  const checked = await Promise.all(alive.map((s) => isSameProcess(s.pid, s.procStart)))
  return alive.filter((_, i) => checked[i])
}

const transcriptPaths = new Map<string, string>()
/** sessions whose transcript wasn't found yet, and when we last looked (a fresh agent has none for a while) */
const misses = new Map<string, number>()
const MISS_RETRY_MS = 10_000

/** ~/.claude/projects/<cwd with non-alphanumerics as "-">/<sessionId>.jsonl, else search for it. */
export async function findTranscript(s: RawSession): Promise<string | undefined> {
  const known = transcriptPaths.get(s.sessionId)
  if (known) return known
  const missedAt = misses.get(s.sessionId)
  if (missedAt !== undefined && Date.now() - missedAt < MISS_RETRY_MS) return undefined
  const file = `${s.sessionId}.jsonl`
  const guess = join(PROJECTS_DIR, s.cwd.replace(/[^a-zA-Z0-9]/g, '-'), file)
  let found: string | undefined = (await stat(guess).catch(() => null)) ? guess : undefined
  if (!found) {
    // ponytail: linear scan of project dirs, once per session (cached); fine for hundreds of dirs
    for (const dir of await readdir(PROJECTS_DIR).catch(() => [])) {
      const p = join(PROJECTS_DIR, dir, file)
      if (await stat(p).catch(() => null)) {
        found = p
        break
      }
    }
  }
  if (found) transcriptPaths.set(s.sessionId, found)
  else misses.set(s.sessionId, Date.now())
  return found
}

async function readTail(path: string): Promise<string[]> {
  const fh = await open(path, 'r')
  try {
    const { size } = await fh.stat()
    const start = Math.max(0, size - TAIL_BYTES)
    const buf = Buffer.alloc(size - start)
    await fh.read(buf, 0, buf.length, start)
    const lines = buf.toString('utf8').split('\n')
    return start > 0 ? lines.slice(1) : lines // first line of a tail read is partial
  } finally {
    await fh.close()
  }
}

/** Re-parse a transcript only when its mtime changes. */
const cache = new Map<string, { mtimeMs: number; lines: string[] }>()

async function summarize(s: RawSession, now: number): Promise<TranscriptSummary> {
  const empty: TranscriptSummary = { editedFiles: [], recent: [] }
  const path = await findTranscript(s)
  if (!path) return empty
  try {
    const { mtimeMs } = await stat(path)
    let entry = cache.get(path)
    if (!entry || entry.mtimeMs !== mtimeMs) {
      entry = { mtimeMs, lines: await readTail(path) }
      cache.set(path, entry)
    }
    // re-summarized every tick (cheap) because "recent" depends on now
    return summarizeTranscript(entry.lines, now)
  } catch (err) {
    console.error(`pointsman: could not read transcript ${path}:`, err)
    return empty
  }
}

async function viewOf(r: RawSession, now: number): Promise<SessionView> {
  const view = toView(r, await summarize(r, now), now)
  const path = await findTranscript(r) // cached after the first lookup
  return path ? { ...view, usage: await sessionUsage(path) } : view
}

export async function takeSnapshot(now = Date.now()): Promise<RadarSnapshot> {
  const raws = await readLiveSessions()
  const sessions = await Promise.all(raws.map((r) => viewOf(r, now)))
  sessions.sort((a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0))
  // drop cached tails and usage of sessions that ended
  const live = new Set(
    raws.map((r) => transcriptPaths.get(r.sessionId)).filter((p): p is string => !!p)
  )
  for (const path of [...cache.keys()]) if (!live.has(path)) cache.delete(path)
  pruneUsage(live)
  pruneHistory(live)
  return {
    at: now,
    sessions,
    collisions: findCollisions(sessions),
    sharedFolders: findSharedFolders(sessions)
  }
}
