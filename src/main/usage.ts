// Token usage per session, summed by model. Transcripts log one line per content block, each repeating
// the reply's message id and usage, so every id is counted once. Files grow append-only and can be
// 100+ MB, so after the first read only the newly appended bytes are read.

import { open, stat } from 'node:fs/promises'
import type { TokenCounts } from '../shared/types'

type Usage = Record<string, TokenCounts>

const CHUNK_BYTES = 4 * 1024 * 1024
const NEWLINE = 0x0a

const ZERO: TokenCounts = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }

const asRecord = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

const addCounts = (a: TokenCounts, b: TokenCounts): TokenCounts => ({
  input: a.input + b.input,
  output: a.output + b.output,
  cacheRead: a.cacheRead + b.cacheRead,
  cacheWrite: a.cacheWrite + b.cacheWrite
})

/** A new object with b's counts added to a's, model by model. */
export function mergeUsage(a: Usage, b: Usage): Usage {
  const out: Usage = { ...a }
  for (const [model, counts] of Object.entries(b))
    out[model] = addCounts(out[model] ?? ZERO, counts)
  return out
}

interface Reply {
  id: string
  model: string
  counts: TokenCounts
}

function parseReply(line: string): Reply | undefined {
  if (!line.includes('"usage"')) return undefined // skip big tool-result / image lines unparsed
  let entry: unknown
  try {
    entry = JSON.parse(line)
  } catch {
    return undefined
  }
  const msg = asRecord(asRecord(entry)?.message)
  const usage = asRecord(msg?.usage)
  if (!msg || !usage || msg.role !== 'assistant') return undefined
  if (typeof msg.id !== 'string' || !msg.id) return undefined
  if (typeof msg.model !== 'string' || !msg.model.startsWith('claude')) return undefined
  return {
    id: msg.id,
    model: msg.model,
    counts: {
      input: num(usage.input_tokens),
      output: num(usage.output_tokens),
      cacheRead: num(usage.cache_read_input_tokens),
      cacheWrite: num(usage.cache_creation_input_tokens)
    }
  }
}

/** Usage of the assistant replies in these JSONL lines whose message id isn't in `seen`. */
export function usageFromLines(
  lines: string[],
  seen: ReadonlySet<string>
): { add: Usage; ids: string[] } {
  const add: Usage = {}
  const ids: string[] = []
  const counted = new Set<string>()
  for (const line of lines) {
    const reply = parseReply(line)
    if (!reply || seen.has(reply.id) || counted.has(reply.id)) continue
    counted.add(reply.id)
    ids.push(reply.id)
    add[reply.model] = addCounts(add[reply.model] ?? ZERO, reply.counts)
  }
  return { add, ids }
}

interface FileState {
  /** byte position just after the last complete line counted */
  offset: number
  totals: Usage
  seen: Set<string>
}

const states = new Map<string, FileState>()
const inflight = new Map<string, Promise<Usage>>()

/** Forget files that no live session uses any more (the app runs for days in the menu bar). */
export function pruneUsage(livePaths: ReadonlySet<string>): void {
  for (const path of [...states.keys()]) if (!livePaths.has(path)) states.delete(path)
}

const fresh = (): FileState => ({ offset: 0, totals: {}, seen: new Set() })

/** Reads from state.offset to `size` in chunks; counts complete lines only. Returns the new state. */
async function readAppended(path: string, prev: FileState, size: number): Promise<FileState> {
  const fh = await open(path, 'r')
  let { offset, totals } = prev
  const seen = prev.seen // grows in place: copying thousands of ids every 2 s isn't worth it
  let pending = Buffer.alloc(0) // bytes of a line not yet ended by a newline
  try {
    let pos = offset
    while (pos < size) {
      const chunk = Buffer.alloc(Math.min(CHUNK_BYTES, size - pos))
      const { bytesRead } = await fh.read(chunk, 0, chunk.length, pos)
      if (bytesRead === 0) break
      pos += bytesRead
      const buf = Buffer.concat([pending, chunk.subarray(0, bytesRead)])
      const end = buf.lastIndexOf(NEWLINE)
      if (end < 0) {
        pending = buf
        continue
      }
      const { add, ids } = usageFromLines(buf.subarray(0, end).toString('utf8').split('\n'), seen)
      for (const id of ids) seen.add(id)
      totals = mergeUsage(totals, add)
      pending = buf.subarray(end + 1)
      offset = pos - pending.length
    }
  } finally {
    await fh.close()
  }
  return { offset, totals, seen }
}

async function update(path: string): Promise<Usage> {
  const prev = states.get(path)
  try {
    const { size } = await stat(path)
    let state = prev && size >= prev.offset ? prev : fresh() // shrank: rewritten, start over
    if (size > state.offset) state = await readAppended(path, state, size)
    states.set(path, state)
    return state.totals
  } catch (err) {
    console.error(`pointsman: usage of ${path} failed:`, err)
    states.delete(path) // a half-done read may have marked ids seen; recount next time
    return prev?.totals ?? {}
  }
}

/** Whole-session token usage by model, cheap to call again: only appended lines are read. */
export function sessionUsage(path: string): Promise<Usage> {
  const running = inflight.get(path)
  if (running) return running // first read of a big file can outlast a 2 s tick
  const p = update(path).finally(() => inflight.delete(path))
  inflight.set(path, p)
  return p
}
