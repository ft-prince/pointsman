// The full run log of one session, running or ended: every prompt, tool call, error and reply, oldest first.
// Read-only. Only the transcript's tail is read: some are 100+ MB.

import { open, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { FeedItem } from '../shared/types'
import { feedItems } from './radar'
import { PROJECTS_DIR } from './sources'

// ponytail: tail only; stream the whole file if someone needs a run older than the last few MB
const TAIL_BYTES = 4 * 1024 * 1024
export const MAX_LOG_ITEMS = 2000

/** The transcript file named after the session, in whichever project folder holds it. */
async function transcriptOf(sessionId: string): Promise<string | undefined> {
  const dirs = await readdir(PROJECTS_DIR).catch(() => [] as string[])
  for (const d of dirs) {
    const path = join(PROJECTS_DIR, d, `${sessionId}.jsonl`)
    if (
      await stat(path)
        .then((s) => s.isFile())
        .catch(() => false)
    )
      return path
  }
  return undefined
}

async function tail(path: string): Promise<string> {
  const handle = await open(path, 'r')
  try {
    const { size } = await handle.stat()
    const start = Math.max(0, size - TAIL_BYTES)
    const buf = Buffer.alloc(size - start)
    await handle.read(buf, 0, buf.length, start)
    const text = buf.toString('utf8')
    // a cut first line is half a JSON object: drop it
    return start > 0 ? text.slice(text.indexOf('\n') + 1) : text
  } finally {
    await handle.close()
  }
}

/** Parse transcript lines into steps; broken lines are skipped. */
export function logItems(lines: string[]): FeedItem[] {
  const items = lines.flatMap((line) => {
    try {
      const entry = JSON.parse(line) as Record<string, unknown>
      const at = typeof entry.timestamp === 'string' ? Date.parse(entry.timestamp) : NaN
      return feedItems(entry, Number.isNaN(at) ? undefined : at)
    } catch {
      return []
    }
  })
  return items.slice(-MAX_LOG_ITEMS)
}

export async function runLog(sessionId: string): Promise<FeedItem[]> {
  const path = await transcriptOf(sessionId)
  if (!path) return []
  return logItems((await tail(path)).split('\n').filter(Boolean))
}
