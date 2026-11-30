// Whole-transcript views of live sessions: the journey drawing and each agent's task list.
// Transcripts grow append-only to 100+ MB and change every few seconds while an agent works, so each
// file is read once: later calls read only the appended bytes and feed the new lines into a compact
// kept state (history-keep.ts), from which the view is rebuilt.

import { open, stat } from 'node:fs/promises'
import { feedJourney, feedPlan, journeyLines, type JourneyKeep } from './history-keep'
import { buildJourney, extractPlan } from './journey'
import { toView, type RawSession } from './radar'
import { findTranscript, readLiveSessions } from './sources'
import type { AgentPlan, Journey, PlanItem } from '../shared/types'

const CHUNK_BYTES = 4 * 1024 * 1024
const NEWLINE = 0x0a

interface FileState<K, V> {
  /** byte position just after the last line fed in */
  offset: number
  keep: K
  value: V
}

type Feed<K> = (keep: K, lines: readonly string[]) => K

/** A last line without a newline counts only once it is whole JSON (a write in progress isn't). */
function finishedLine(bytes: Buffer): string | undefined {
  const text = bytes.toString('utf8')
  if (!text.trimEnd().endsWith('}')) return undefined
  try {
    JSON.parse(text)
    return text
  } catch {
    return undefined
  }
}

/** Reads `from` → `size`, feeding complete lines only. Returns the new offset and kept state. */
async function readAppended<K>(
  path: string,
  from: { offset: number; keep: K },
  size: number,
  feed: Feed<K>
): Promise<{ offset: number; keep: K }> {
  let { offset, keep } = from
  let pending: Buffer[] = [] // pieces of a line not yet ended by a newline
  const fh = await open(path, 'r')
  try {
    let pos = offset
    while (pos < size) {
      const chunk = Buffer.alloc(Math.min(CHUNK_BYTES, size - pos))
      const { bytesRead } = await fh.read(chunk, 0, chunk.length, pos)
      if (bytesRead === 0) break
      pos += bytesRead
      const piece = chunk.subarray(0, bytesRead)
      if (piece.lastIndexOf(NEWLINE) < 0) {
        pending = [...pending, piece] // one big line spanning chunks: join once, at its end
        continue
      }
      const buf = Buffer.concat([...pending, piece])
      const end = buf.lastIndexOf(NEWLINE)
      keep = feed(keep, buf.subarray(0, end).toString('utf8').split('\n'))
      pending = [buf.subarray(end + 1)]
      offset = pos - pending[0].length
    }
  } finally {
    await fh.close()
  }
  const last = pending.length > 0 ? finishedLine(Buffer.concat(pending)) : undefined
  return last === undefined ? { offset, keep } : { offset: size, keep: feed(keep, [last]) }
}

interface Tracker<V> {
  get(path: string): Promise<V>
  prune(livePaths: ReadonlySet<string>): void
}

/** Per-file incremental state for one view, with one read per file at a time. */
function tracker<K, V>(empty: () => K, feed: Feed<K>, view: (keep: K) => V): Tracker<V> {
  const states = new Map<string, FileState<K, V>>()
  const inflight = new Map<string, Promise<V>>()

  async function update(path: string): Promise<V> {
    try {
      const { size } = await stat(path)
      const prev = states.get(path)
      if (prev && size === prev.offset) return prev.value
      const base = prev && size > prev.offset ? prev : { offset: 0, keep: empty() } // shrank: start over
      const next = await readAppended(path, base, size, feed)
      const value = prev && next.keep === prev.keep ? prev.value : view(next.keep)
      states.set(path, { ...next, value })
      return value
    } catch (err) {
      states.delete(path)
      throw err
    }
  }

  return {
    get(path: string): Promise<V> {
      const running = inflight.get(path)
      if (running) return running // the first read of a big file can outlast a 2 s tick
      const p = update(path).finally(() => inflight.delete(path))
      inflight.set(path, p)
      return p
    },
    prune(livePaths: ReadonlySet<string>): void {
      for (const path of [...states.keys()]) if (!livePaths.has(path)) states.delete(path)
    }
  }
}

const journeys = tracker<JourneyKeep, Journey>(
  () => [],
  feedJourney,
  (keep) => buildJourney('', journeyLines(keep))
)
const plans = tracker<readonly string[], PlanItem[]>(
  () => [],
  feedPlan,
  (kept) => extractPlan([...kept])
)

/** The journey of the transcript at `path`; only bytes appended since the last call are read. */
export async function journeyAt(path: string, sessionId: string): Promise<Journey> {
  return { ...(await journeys.get(path)), sessionId }
}

/** The task list in the transcript at `path`; only bytes appended since the last call are read. */
export function planAt(path: string): Promise<PlanItem[]> {
  return plans.get(path)
}

/** Forget transcripts no live session uses any more (the app runs for days in the menu bar). */
export function pruneHistory(livePaths: ReadonlySet<string>): void {
  journeys.prune(livePaths)
  plans.prune(livePaths)
}

export async function getJourney(sessionId: string): Promise<Journey | null> {
  const raw = (await readLiveSessions()).find((s) => s.sessionId === sessionId)
  if (!raw) return null
  const path = await findTranscript(raw)
  if (!path) return null
  try {
    return await journeyAt(path, sessionId)
  } catch (err) {
    console.error(`pointsman: journey failed for ${path}:`, err)
    return null
  }
}

async function planFor(raw: RawSession): Promise<AgentPlan | undefined> {
  const path = await findTranscript(raw)
  if (!path) return undefined
  try {
    const items = await planAt(path)
    if (items.length === 0) return undefined
    const view = toView(raw, { editedFiles: [] }, Date.now())
    return { sessionId: raw.sessionId, name: view.name, project: view.project, items }
  } catch (err) {
    console.error(`pointsman: plan failed for ${path}:`, err)
    return undefined
  }
}

export async function getPlans(): Promise<AgentPlan[]> {
  const found = await Promise.all((await readLiveSessions()).map(planFor))
  return found.filter((p): p is AgentPlan => p !== undefined)
}
