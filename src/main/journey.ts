// Pure logic: a whole transcript → the journey drawing (your prompts as stations, the agent's work
// as legs between them) and the agent's own task list. No fs here; tested in journey.test.ts.

import type { Journey, JourneyLeg, JourneyStop, PlanItem } from '../shared/types'

/** Keep the drawing readable: only the most recent stops. */
export const MAX_STOPS = 40
const ERROR_STREAK = 3
const SAME_FILE_EDITS = 5
const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])

type Block = Record<string, unknown>
const asRecord = (v: unknown): Block => (v && typeof v === 'object' ? (v as Block) : {})

interface Entry {
  type: string
  at?: number
  isMeta: boolean
  isSidechain: boolean
  blocks: Block[]
  /** plain user text, when content is a string */
  text?: string
}

function parse(line: string): Entry | undefined {
  let d: Block
  try {
    d = JSON.parse(line)
  } catch {
    return undefined
  }
  if (d.type !== 'user' && d.type !== 'assistant') return undefined
  const content = asRecord(d.message).content
  const at = Date.parse(String(d.timestamp))
  return {
    type: d.type,
    at: Number.isNaN(at) ? undefined : at,
    isMeta: d.isMeta === true,
    isSidechain: d.isSidechain === true,
    blocks: Array.isArray(content) ? content.map(asRecord) : [],
    text: typeof content === 'string' ? content : undefined
  }
}

/** A real prompt you typed: not tool results, not injected reminders or slash-command plumbing. */
function promptOf(e: Entry): string | undefined {
  if (e.type !== 'user' || e.isMeta || e.isSidechain) return undefined
  const text = e.text ?? e.blocks.find((b) => b.type === 'text' && typeof b.text === 'string')?.text
  if (typeof text !== 'string') return undefined
  const t = text.trim()
  if (!t || t.startsWith('<')) return undefined
  return t
}

const fileOf = (input: Block): string | undefined => {
  const p = input.file_path ?? input.notebook_path
  return typeof p === 'string' ? p : undefined
}

class LegBuilder {
  private tools = new Map<string, number>()
  private files: string[] = []
  private edits = new Map<string, number>()
  private errors = 0
  private streak = 0
  private maxStreak = 0

  tool(name: string, input: Block): void {
    this.tools.set(name, (this.tools.get(name) ?? 0) + 1)
    const f = fileOf(input)
    if (!f) return
    if (!this.files.includes(f)) this.files.push(f)
    if (EDIT_TOOLS.has(name)) this.edits.set(f, (this.edits.get(f) ?? 0) + 1)
  }

  result(isError: boolean): void {
    if (isError) this.errors++
    this.streak = isError ? this.streak + 1 : 0
    this.maxStreak = Math.max(this.maxStreak, this.streak)
  }

  build(): JourneyLeg {
    const looped = [...this.edits].find(([, n]) => n >= SAME_FILE_EDITS)
    const held =
      this.maxStreak >= ERROR_STREAK
        ? `${this.maxStreak} failed steps in a row`
        : looped
          ? `edited ${looped[0].split('/').pop()} ${looped[1]}×`
          : undefined
    return {
      tools: [...this.tools].sort((a, b) => b[1] - a[1]),
      files: this.files,
      errors: this.errors,
      held
    }
  }
}

export function buildJourney(sessionId: string, lines: string[]): Journey {
  const stops: JourneyStop[] = []
  let current: { prompt: string; at?: number; leg: LegBuilder; reply?: string } | undefined
  const close = (): void => {
    if (current)
      stops.push({
        prompt: current.prompt,
        at: current.at,
        leg: current.leg.build(),
        reply: current.reply
      })
  }

  for (const line of lines) {
    const e = parse(line)
    if (!e) continue
    const prompt = promptOf(e)
    if (prompt) {
      close()
      current = { prompt, at: e.at, leg: new LegBuilder() }
      continue
    }
    if (!current) continue
    for (const b of e.blocks) {
      if (b.type === 'tool_use' && typeof b.name === 'string')
        current.leg.tool(b.name, asRecord(b.input))
      else if (b.type === 'tool_result') current.leg.result(b.is_error === true)
      else if (
        e.type === 'assistant' &&
        b.type === 'text' &&
        typeof b.text === 'string' &&
        b.text.trim()
      )
        current.reply = b.text.trim()
    }
  }
  close()

  return { sessionId, stops: stops.slice(-MAX_STOPS), truncated: stops.length > MAX_STOPS }
}

const STATUSES = new Set(['pending', 'in_progress', 'completed'])
const asStatus = (s: unknown): PlanItem['status'] | undefined =>
  typeof s === 'string' && STATUSES.has(s) ? (s as PlanItem['status']) : undefined

/**
 * The agent's own task list: TaskCreate ("Task #3 created successfully: …") + TaskUpdate {taskId, status},
 * or the older TodoWrite {todos: [{content, status}]} which replaces the whole list each time.
 */
export function extractPlan(lines: string[]): PlanItem[] {
  const items = new Map<string, PlanItem>()
  const pendingCreates = new Map<string, string>() // tool_use id → subject

  for (const line of lines) {
    const e = parse(line)
    if (!e || e.isSidechain) continue
    for (const b of e.blocks) {
      if (b.type === 'tool_use') {
        const input = asRecord(b.input)
        if (b.name === 'TaskCreate' && typeof input.subject === 'string') {
          pendingCreates.set(String(b.id), input.subject)
        } else if (b.name === 'TaskUpdate') {
          const item = items.get(String(input.taskId))
          const status = asStatus(input.status)
          if (item && status) items.set(item.id, { ...item, status })
          if (item && input.status === 'deleted') items.delete(item.id)
        } else if (b.name === 'TodoWrite' && Array.isArray(input.todos)) {
          items.clear()
          input.todos.map(asRecord).forEach((t, i) => {
            if (typeof t.content === 'string')
              items.set(String(i + 1), {
                id: String(i + 1),
                subject: t.content,
                status: asStatus(t.status) ?? 'pending'
              })
          })
        }
      } else if (b.type === 'tool_result') {
        const subject = pendingCreates.get(String(b.tool_use_id))
        const text = typeof b.content === 'string' ? b.content : JSON.stringify(b.content ?? '')
        const id = /Task #(\d+)/.exec(text)?.[1]
        if (subject && id) items.set(id, { id, subject, status: 'pending' })
      }
    }
  }
  return [...items.values()]
}
