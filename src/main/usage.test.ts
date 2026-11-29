import { appendFile, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mergeUsage, sessionUsage, usageFromLines } from './usage'

interface ReplyOpts {
  id?: string
  model?: string
  usage?: Record<string, number>
}

const reply = ({ id = 'msg_1', model = 'claude-sonnet-5-5', usage }: ReplyOpts = {}): string =>
  JSON.stringify({
    type: 'assistant',
    message: {
      id,
      model,
      role: 'assistant',
      content: [{ type: 'text', text: 'hi' }],
      usage: usage ?? {
        input_tokens: 10,
        output_tokens: 5,
        cache_read_input_tokens: 100,
        cache_creation_input_tokens: 20
      }
    }
  })

describe('usageFromLines', () => {
  it('counts each message id once even when logged per content block', () => {
    const lines = [reply(), reply(), reply({ id: 'msg_2' })]
    const { add, ids } = usageFromLines(lines, new Set())
    expect(ids).toEqual(['msg_1', 'msg_2'])
    expect(add['claude-sonnet-5-5']).toEqual({
      input: 20,
      output: 10,
      cacheRead: 200,
      cacheWrite: 40
    })
  })

  it('skips ids already seen', () => {
    const { add, ids } = usageFromLines([reply(), reply({ id: 'msg_2' })], new Set(['msg_1']))
    expect(ids).toEqual(['msg_2'])
    expect(add['claude-sonnet-5-5'].input).toBe(10)
  })

  it('treats missing usage fields as 0', () => {
    const { add } = usageFromLines([reply({ usage: { output_tokens: 7 } })], new Set())
    expect(add['claude-sonnet-5-5']).toEqual({ input: 0, output: 7, cacheRead: 0, cacheWrite: 0 })
  })

  it('skips synthetic models, user lines, lines without id and bad JSON', () => {
    const lines = [
      reply({ model: '<synthetic>' }),
      JSON.stringify({ type: 'user', message: { role: 'user', content: 'usage please' } }),
      JSON.stringify({ type: 'assistant', message: { role: 'assistant', usage: {} } }),
      '{"usage": broken',
      ''
    ]
    expect(usageFromLines(lines, new Set())).toEqual({ add: {}, ids: [] })
  })

  it('keeps models apart', () => {
    const { add } = usageFromLines(
      [reply(), reply({ id: 'msg_2', model: 'claude-opus-5-5' })],
      new Set()
    )
    expect(Object.keys(add).sort()).toEqual(['claude-opus-5-5', 'claude-sonnet-5-5'])
  })
})

describe('mergeUsage', () => {
  it('adds per model into a new object without touching the inputs', () => {
    const a = { m1: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 } }
    const b = {
      m1: { input: 10, output: 20, cacheRead: 30, cacheWrite: 40 },
      m2: { input: 5, output: 0, cacheRead: 0, cacheWrite: 0 }
    }
    const merged = mergeUsage(a, b)
    expect(merged).toEqual({
      m1: { input: 11, output: 22, cacheRead: 33, cacheWrite: 44 },
      m2: { input: 5, output: 0, cacheRead: 0, cacheWrite: 0 }
    })
    expect(a.m1.input).toBe(1)
    expect(merged).not.toBe(a)
  })
})

describe('sessionUsage', () => {
  let dir = ''
  let path = ''
  const input = async (): Promise<number> =>
    (await sessionUsage(path))['claude-sonnet-5-5']?.input ?? 0

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'pointsman-usage-'))
    path = join(dir, 'session.jsonl')
  })
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('reads only newly appended complete lines, and restarts when the file shrinks', async () => {
    await writeFile(path, `${reply({ id: 'a' })}\n${reply({ id: 'b' })}\n`)
    expect(await input()).toBe(20)

    // a repeated id, a new complete line and a partial last line still being written
    const partial = reply({ id: 'd' })
    await appendFile(path, `${reply({ id: 'b' })}\n${reply({ id: 'c' })}\n${partial.slice(0, 30)}`)
    expect(await input()).toBe(30)
    expect(await input()).toBe(30) // nothing new: no change

    await appendFile(path, `${partial.slice(30)}\n`)
    expect(await input()).toBe(40)

    await writeFile(path, `${reply({ id: 'z' })}\n`) // rewritten shorter
    expect(await input()).toBe(10)
  })

  it('returns {} for a missing file', async () => {
    expect(await sessionUsage(join(dir, 'nope.jsonl'))).toEqual({})
  })
})
