import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanPrompt, listRecent, summarizeForRecent } from './recent'

const CWD = '/Users/me/code/shop-api'
const ID_A = '11111111-1111-4111-8111-111111111111'
const ID_B = '22222222-2222-4222-8222-222222222222'
const ID_C = '33333333-3333-4333-8333-333333333333'

const user = (content: unknown, extra: Record<string, unknown> = {}): string =>
  JSON.stringify({ type: 'user', cwd: CWD, message: { role: 'user', content }, ...extra })
const assistant = (model: string): string =>
  JSON.stringify({
    type: 'assistant',
    cwd: CWD,
    message: { model, content: [{ type: 'text', text: 'ok' }] }
  })
const toolResult = user([{ type: 'tool_result', tool_use_id: 't1', content: 'done' }])

describe('cleanPrompt', () => {
  it('drops pasted blocks and image placeholders and keeps the first line', () => {
    // Arrange
    const text =
      '[Image #1] fix the login\n<pasted_content id="ab">\nstack trace\n</pasted_content>\nmore'
    // Act / Assert
    expect(cleanPrompt(text)).toBe('fix the login')
  })

  it('handles an unclosed pasted block', () => {
    expect(cleanPrompt('<pasted_content id="x">\nlots of log')).toBe('')
  })

  it('shortens long prompts to 80 characters', () => {
    const out = cleanPrompt('a'.repeat(200))
    expect(out).toHaveLength(80)
    expect(out.endsWith('…')).toBe(true)
  })
})

describe('summarizeForRecent', () => {
  it('skips plumbing and counts only real prompts', () => {
    // Arrange
    const lines = [
      '{"type":"queue-operation"}',
      user('<command-message>review</command-message>\n<command-name>/review</command-name>'),
      user('Base directory for this skill: /x', { isMeta: true }),
      user('[Image: original 100x100]', { isMeta: true }),
      user('subagent work', { isSidechain: true }),
      user('<task-notification>\n<task-id>1</task-id>'),
      user('<pasted_content id="1">\nonly pasted\n</pasted_content>'),
      user([{ type: 'text', text: 'add a cart endpoint' }]),
      toolResult,
      user('and tests'),
      'not json {'
    ]
    // Act
    const s = summarizeForRecent(lines)
    // Assert
    expect(s.prompts).toBe(3)
    expect(s.firstPrompt).toBe('add a cart endpoint')
    expect(s.cwd).toBe(CWD)
    expect(s.title).toBeUndefined()
  })

  it('uses the latest name and ignores the placeholder name', () => {
    const lines = [
      JSON.stringify({ type: 'summary', summary: 'Old summary' }),
      JSON.stringify({ type: 'agent-name', agentName: 'Auto name' }),
      JSON.stringify({ type: 'custom-title', customTitle: 'Cart work' }),
      JSON.stringify({ type: 'custom-title', customTitle: 'New session' }),
      user('hello')
    ]
    expect(summarizeForRecent(lines).title).toBe('Cart work')
  })

  it('keeps the last real model and skips synthetic ones', () => {
    const lines = [
      assistant('claude-sonnet-5-5'),
      assistant('claude-opus-5-5'),
      assistant('<synthetic>')
    ]
    expect(summarizeForRecent(lines).model).toBe('claude-opus-5-5')
  })

  it('returns zero prompts for empty input', () => {
    expect(summarizeForRecent([])).toEqual({
      cwd: undefined,
      title: undefined,
      firstPrompt: undefined,
      prompts: 0,
      model: undefined
    })
  })
})

describe('listRecent', () => {
  const NOW = Date.UTC(2026, 10, 29, 12)
  const DAY = 24 * 60 * 60 * 1000
  let dir: string
  const padding = JSON.stringify({ type: 'attachment', data: 'x'.repeat(3000) })

  async function transcript(
    project: string,
    id: string,
    lines: string[],
    ageMs: number
  ): Promise<void> {
    await mkdir(join(dir, project), { recursive: true })
    const path = join(dir, project, `${id}.jsonl`)
    await writeFile(path, lines.join('\n') + '\n')
    const t = new Date(NOW - ageMs)
    await utimes(path, t, t)
  }

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'pointsman-recent-'))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('lists ended sessions newest first and skips live, old, tiny and odd files', async () => {
    // Arrange
    const body = [padding, user('first job'), assistant('claude-opus-5-5')]
    await transcript('-a', ID_A, body, 2 * DAY)
    await transcript('-a', ID_B, [padding, user('second job')], 1 * DAY)
    await transcript('-a', ID_C, body, 1000) // live
    await transcript('-b', '44444444-4444-4444-8444-444444444444', body, 8 * DAY) // too old
    await transcript('-b', '55555555-5555-4555-8555-555555555555', [user('hi')], DAY) // under 2 KB
    await transcript('-b', 'agent-a1b2c3', body, DAY) // not a session id
    await transcript('-b', '66666666-6666-4666-8666-666666666666', [padding, toolResult], DAY) // no prompts
    // Act
    const out = await listRecent(new Set([ID_C]), NOW, dir)
    // Assert
    expect(out.map((r) => r.sessionId)).toEqual([ID_B, ID_A])
    expect(out[1]).toEqual({
      sessionId: ID_A,
      title: 'first job',
      cwd: CWD,
      project: 'shop-api',
      lastActivityAt: NOW - 2 * DAY,
      model: 'claude-opus-5-5',
      prompts: 1
    })
    expect(out[0].model).toBeUndefined()
  })

  it('reads the head and tail of big transcripts', async () => {
    const filler = Array.from({ length: 300 }, () => padding) // ~900 KB between head and tail
    const lines = [user('start here'), ...filler, assistant('claude-haiku-5-5')]
    await transcript('-big', ID_A, lines, DAY)
    const [row] = await listRecent(new Set(), NOW, dir)
    expect(row.title).toBe('start here')
    expect(row.model).toBe('claude-haiku-5-5')
  })

  it('returns an empty list when the folder is missing', async () => {
    expect(await listRecent(new Set(), NOW, join(dir, 'nope'))).toEqual([])
  })
})
