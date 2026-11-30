// Pure logic: what history.ts keeps from a transcript between reads, so a growing file is only read
// once. Each kept line is shrunk to the fields buildJourney / extractPlan look at (no images, no tool
// output), and journeys keep only the last MAX_STOPS + 1 prompts' worth of lines: that is enough for
// buildJourney to give the same stops and the same `truncated` as on the whole file.
// Tested in history.test.ts.

import { buildJourney, MAX_STOPS } from './journey'

export const JOURNEY_NEEDLES = ['"type":"user"', '"type":"assistant"']
export const PLAN_NEEDLES = ['"TaskCreate"', '"TaskUpdate"', 'TodoWrite', 'Task #']

const USER_NEEDLE = '"type":"user"'
const PLAN_TOOLS = new Set(['TaskCreate', 'TaskUpdate', 'TodoWrite'])
const TASK_ID = /Task #(\d+)/

type Block = Record<string, unknown>
const asRecord = (v: unknown): Block => (v && typeof v === 'object' ? (v as Block) : {})

/** A user/assistant transcript entry, or undefined for anything else (the readers skip those too). */
function parseEntry(line: string): Block | undefined {
  let d: unknown
  try {
    d = JSON.parse(line)
  } catch {
    return undefined
  }
  const entry = asRecord(d)
  return entry.type === 'user' || entry.type === 'assistant' ? entry : undefined
}

/** The entry's content with each block replaced; a string stays, anything else becomes undefined. */
function mapContent(d: Block, block: (b: Block) => Block): unknown {
  const content = asRecord(d.message).content
  if (Array.isArray(content)) return content.map((b) => block(asRecord(b)))
  return typeof content === 'string' ? content : undefined
}

/** The entry with new content, keeping the top-level fields both readers use. */
const shrunk = (d: Block, content: unknown): string =>
  JSON.stringify({
    type: d.type,
    timestamp: d.timestamp,
    isMeta: d.isMeta,
    isSidechain: d.isSidechain,
    message: { content }
  })

const journeyBlock = (b: Block): Block => {
  if (b.type === 'tool_use') {
    const input = asRecord(b.input)
    return {
      type: b.type,
      name: b.name,
      input: { file_path: input.file_path, notebook_path: input.notebook_path }
    }
  }
  if (b.type === 'tool_result') return { type: b.type, is_error: b.is_error }
  if (b.type === 'text') return { type: b.type, text: b.text }
  return {}
}

/** A line as buildJourney sees it, minus images, tool output and tool inputs other than the file. */
export function compactJourneyLine(line: string): string | undefined {
  const d = parseEntry(line)
  return d && shrunk(d, mapContent(d, journeyBlock))
}

const taskIdOf = (content: unknown): string | undefined =>
  TASK_ID.exec(typeof content === 'string' ? content : JSON.stringify(content ?? ''))?.[1]

const planBlock = (b: Block): Block => {
  if (b.type === 'tool_use' && typeof b.name === 'string' && PLAN_TOOLS.has(b.name)) {
    const input = asRecord(b.input)
    return {
      type: b.type,
      id: b.id,
      name: b.name,
      input: {
        subject: input.subject,
        taskId: input.taskId,
        status: input.status,
        todos: input.todos
      }
    }
  }
  if (b.type === 'tool_result') {
    const id = taskIdOf(b.content)
    return id ? { type: b.type, tool_use_id: b.tool_use_id, content: `Task #${id}` } : {}
  }
  return {}
}

const isEmpty = (b: Block): boolean => Object.keys(b).length === 0

/** A line as extractPlan sees it, or undefined when it can't change the plan. */
export function compactPlanLine(line: string): string | undefined {
  const d = parseEntry(line)
  if (!d || d.isSidechain === true) return undefined
  const content = mapContent(d, planBlock)
  if (!Array.isArray(content) || content.every(isEmpty)) return undefined
  return shrunk(d, content)
}

const matches = (line: string, needles: readonly string[]): boolean =>
  needles.some((n) => line.includes(n))

/** Compacted plan lines in file order; extractPlan replays them. */
export function feedPlan(kept: readonly string[], lines: readonly string[]): readonly string[] {
  const added = lines
    .filter((l) => matches(l, PLAN_NEEDLES))
    .map(compactPlanLine)
    .filter((l): l is string => l !== undefined)
  return added.length > 0 ? [...kept, ...added] : kept
}

/** Compacted journey lines grouped by the prompt that starts each stop (older stops dropped). */
export type JourneyKeep = readonly (readonly string[])[]

const isPrompt = (compact: string): boolean =>
  compact.includes(USER_NEEDLE) && buildJourney('', [compact]).stops.length > 0

export function feedJourney(keep: JourneyKeep, lines: readonly string[]): JourneyKeep {
  const stops: string[][] = keep.map((s) => [...s])
  let changed = false
  for (const line of lines) {
    if (!matches(line, JOURNEY_NEEDLES)) continue
    const compact = compactJourneyLine(line)
    if (compact === undefined) continue
    if (isPrompt(compact)) stops.push([compact])
    else if (stops.length > 0) stops[stops.length - 1].push(compact)
    else continue // before the first prompt: buildJourney ignores it
    changed = true
  }
  return changed ? stops.slice(-(MAX_STOPS + 1)) : keep
}

export const journeyLines = (keep: JourneyKeep): string[] => keep.flat()
