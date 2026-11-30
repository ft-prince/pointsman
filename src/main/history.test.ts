import { appendFile, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { journeyAt, planAt, pruneHistory } from './history'
import {
  compactJourneyLine,
  compactPlanLine,
  feedJourney,
  JOURNEY_NEEDLES,
  journeyLines,
  PLAN_NEEDLES
} from './history-keep'
import { buildJourney, extractPlan, MAX_STOPS } from './journey'
import { readMatchingLines } from './lines'

const line = (o: object): string => JSON.stringify(o)
let clock = 0
const at = (): string => new Date(Date.UTC(2026, 10, 29, 10, 0, clock++)).toISOString()
const prompt = (text: string): string =>
  line({ type: 'user', timestamp: at(), message: { content: text } })
const tool = (name: string, input: object, id = 'u'): string =>
  line({
    type: 'assistant',
    timestamp: at(),
    message: { content: [{ type: 'tool_use', id, name, input }] }
  })
const result = (isError: boolean, id = 'u', content: unknown = 'ok'): string =>
  line({
    type: 'user',
    timestamp: at(),
    message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: isError, content }] }
  })
const say = (text: string): string =>
  line({ type: 'assistant', timestamp: at(), message: { content: [{ type: 'text', text }] } })
const image = (): string =>
  result(false, 'img', [{ type: 'image', source: { type: 'base64', data: 'A'.repeat(200_000) } }])

/** A transcript exercising every kind of line both views look at. */
function transcript(prompts: number): string[] {
  const lines = [line({ type: 'summary', summary: 'x' }), say('before any prompt')]
  for (let i = 0; i < prompts; i++) {
    lines.push(
      prompt(`step ${i}`),
      line({ type: 'user', isMeta: true, message: { content: 'reminder' } }),
      tool('Read', { file_path: `/a/${i}.ts` }),
      image(),
      tool('Edit', { file_path: `/a/${i}.ts`, old_string: 'x'.repeat(5000) }),
      result(i % 3 === 0),
      tool('TaskCreate', { subject: `task ${i}` }, `c${i}`),
      result(false, `c${i}`, `Task #${i + 1} created successfully: task ${i}`),
      line({ type: 'progress', data: { message: { type: 'user' } } }),
      tool('TaskUpdate', { taskId: String(i), status: 'completed' }),
      line({
        type: 'assistant',
        isSidechain: true,
        message: { content: [{ type: 'text', text: 'side' }] }
      }),
      say(`done ${i}`)
    )
    if (i === 2) lines.push(tool('TodoWrite', { todos: [{ content: 'a', status: 'in_progress' }] }))
  }
  return lines
}

let dir: string
let path: string

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'pointsman-history-'))
  path = join(dir, 's.jsonl')
})

afterEach(async () => {
  pruneHistory(new Set())
  await rm(dir, { recursive: true, force: true })
})

/** What the old whole-file read gave. */
async function wholeFile(): Promise<{ journey: unknown; plan: unknown }> {
  return {
    journey: buildJourney('s1', await readMatchingLines(path, JOURNEY_NEEDLES)),
    plan: extractPlan(await readMatchingLines(path, PLAN_NEEDLES))
  }
}

async function incremental(): Promise<{ journey: unknown; plan: unknown }> {
  return { journey: await journeyAt(path, 's1'), plan: await planAt(path) }
}

describe('incremental history', () => {
  it('gives the whole-file result after appends in chunks that split a line', async () => {
    const text = transcript(6).join('\n') + '\n'
    const cuts = [Math.floor(text.length / 3), Math.floor(text.length / 2) + 7, text.length]
    await writeFile(path, '')
    let from = 0
    for (const cut of cuts) {
      await appendFile(path, text.slice(from, cut)) // the first two cuts land mid-line
      from = cut
      expect(await incremental()).toEqual(await wholeFile())
    }
    expect(((await incremental()).journey as { stops: unknown[] }).stops).toHaveLength(6)
  })

  it('keeps only the stops buildJourney shows, with the same truncated flag', async () => {
    await writeFile(path, transcript(MAX_STOPS + 9).join('\n') + '\n')
    const whole = await wholeFile()
    expect(await incremental()).toEqual(whole)
    expect(whole.journey).toMatchObject({ truncated: true })

    await appendFile(path, [prompt('one more'), say('ok')].join('\n') + '\n')
    expect(await incremental()).toEqual(await wholeFile())
  })

  it('starts over when the file shrinks', async () => {
    await writeFile(path, transcript(5).join('\n') + '\n')
    await incremental()
    await writeFile(path, transcript(2).join('\n') + '\n')
    expect(await incremental()).toEqual(await wholeFile())
  })

  it('counts a last line without a newline once it is whole JSON', async () => {
    const lines = transcript(2)
    await writeFile(path, lines.join('\n') + '\n' + prompt('no newline yet'))
    expect(await incremental()).toEqual(await wholeFile())
    await appendFile(path, '\n' + say('reply').slice(0, 20))
    expect(await incremental()).toEqual(await wholeFile())
  })

  it('answers again without change and drops state for ended sessions', async () => {
    await writeFile(path, transcript(2).join('\n') + '\n')
    const first = await planAt(path)
    expect(await planAt(path)).toBe(first) // nothing appended: cached
    pruneHistory(new Set([path]))
    expect(await planAt(path)).toBe(first)
    pruneHistory(new Set())
    expect(await planAt(path)).not.toBe(first)
  })

  it('fails like the old read when the file is gone', async () => {
    await expect(planAt(join(dir, 'missing.jsonl'))).rejects.toThrow()
  })
})

describe('compaction', () => {
  it('drops image data and tool output from kept journey lines', () => {
    const big = image()
    const p = prompt('p')
    const compact = compactJourneyLine(big)
    expect(compact).toBeDefined()
    expect(compact!.length).toBeLessThan(200)
    expect(buildJourney('s', [p, compact!])).toEqual(buildJourney('s', [p, big]))
  })

  it('skips lines that cannot change the plan', () => {
    expect(compactPlanLine(say('TodoWrite is a tool'))).toBeUndefined()
    expect(compactPlanLine(result(false, 'x', 'no task here'))).toBeUndefined()
    expect(compactPlanLine('not json Task #1')).toBeUndefined()
    expect(compactPlanLine(result(false, 'c', 'Task #4 created'))).toContain('Task #4')
  })

  it('ignores lines before the first prompt', () => {
    expect(journeyLines(feedJourney([], [say('hello'), tool('Read', {})]))).toEqual([])
  })
})
