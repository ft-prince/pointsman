import { describe, expect, it } from 'vitest'
import type { SessionView, TokenCounts } from '../../shared/types'
import {
  allUsage,
  cleanPrompt,
  toolsSummary,
  describeState,
  describeTool,
  folderLabel,
  groupByProject,
  modelLabel,
  plainError,
  usageText
} from './format'

const s = (over: Partial<SessionView>): SessionView => ({
  pid: 1,
  sessionId: 'a',
  name: 'a',
  cwd: '/p',
  project: 'p',
  source: 'terminal',
  light: 'working',
  status: 'busy',
  editedFiles: [],
  ...over
})

describe('describeTool', () => {
  it('turns tool labels into plain words', () => {
    expect(describeTool('Bash · npm test')).toBe('running npm test')
    expect(describeTool('Edit · orders.ts')).toBe('editing orders.ts')
    expect(describeTool('github · create_pr')).toBe('using github: create_pr')
    expect(describeTool(undefined)).toBe('thinking')
  })
})

describe('describeState', () => {
  it('says why an agent is stuck', () => {
    expect(
      describeState(s({ light: 'stuck', stuckReason: '3 failed tool calls in a row' }))
    ).toEqual(['Stuck', '3 failed tool calls in a row'])
  })
})

describe('groupByProject', () => {
  it('puts projects that need you first and orders agents by urgency', () => {
    const sessions = [
      s({ sessionId: '1', cwd: '/calm', project: 'calm', lastActivityAt: 300 }),
      s({ sessionId: '2', cwd: '/busy', project: 'busy', lastActivityAt: 100 }),
      s({ sessionId: '3', cwd: '/busy', project: 'busy', light: 'waiting', lastActivityAt: 50 })
    ]
    const groups = groupByProject(sessions, [{ file: '/busy/x.ts', sessionIds: ['2', '3'] }])
    expect(groups.map((g) => g.project)).toEqual(['busy', 'calm'])
    expect(groups[0].sessions.map((x) => x.sessionId)).toEqual(['3', '2'])
    expect(groups[0].collisions).toHaveLength(1)
    expect(groups[1].collisions).toHaveLength(0)
  })
})

describe('modelLabel', () => {
  it('turns model ids into short names', () => {
    expect(modelLabel('claude-opus-5-5')).toBe('Opus 5.5')
    expect(modelLabel('claude-fable-5')).toBe('Fable 5')
    expect(modelLabel('something-else')).toBe('something-else')
    expect(modelLabel(undefined)).toBeUndefined()
  })
})

describe('folderLabel', () => {
  it('puts the folder name first and shortens the home folder', () => {
    expect(folderLabel('/Users/me/code/shop-api')).toBe('shop-api · ~/code/shop-api')
    expect(folderLabel('/Volumes/Work/app')).toBe('app · /Volumes/Work/app')
  })
})

describe('usage', () => {
  const t = (input: number, output: number): TokenCounts => ({
    input,
    output,
    cacheRead: 0,
    cacheWrite: 0
  })
  it('merges every session by model and words it for a row', () => {
    const merged = allUsage([
      s({ usage: { 'claude-sonnet-5-5': t(1_000_000, 0) } }),
      s({ sessionId: 'b', usage: { 'claude-sonnet-5-5': t(0, 100_000) } })
    ])
    expect(merged['claude-sonnet-5-5']).toEqual(t(1_000_000, 100_000))
    expect(usageText(merged)).toBe('1.1M tokens · ≈$3.00')
  })

  it('says nothing before any tokens are used', () => {
    expect(usageText(undefined)).toBe('')
  })
})

describe('opened row text', () => {
  it('names tools plainly and merges their counts', () => {
    expect(
      toolsSummary([
        ['Bash', 4],
        ['mcp__Browser__browser_batch', 2],
        ['mcp__Other__browser_batch', 1]
      ])
    ).toBe('Bash ×4, browser batch ×3')
  })

  it('replaces pasted blocks and drops markup from your prompt', () => {
    const raw =
      'send me the location\n\n<pasted_content id="0d65">ude --resume 123\nmore</pasted_content>'
    expect(cleanPrompt(raw)).toBe('send me the location\n\n[pasted text]')
    expect(cleanPrompt('<command-name>/clear</command-name> hi')).toBe('/clear hi')
  })
})

describe('plainError', () => {
  it('strips the remote method prefix from IPC errors', () => {
    const err = new Error("Error invoking remote method 'sessions:send': Error: no tab found")
    expect(plainError(err)).toBe('no tab found')
  })

  it('falls back to the given message, or a generic one, when nothing is left', () => {
    expect(plainError(new Error(''), 'Could not send the order.')).toBe('Could not send the order.')
    expect(plainError(new Error(''))).toBe('Something went wrong.')
  })

  it('handles values that are not errors', () => {
    expect(plainError('offline')).toBe('offline')
  })
})
