import { describe, expect, it } from 'vitest'
import {
  feedItems,
  findCollisions,
  findSharedFolders,
  lightFor,
  summarizeTranscript,
  toView,
  type RawSession
} from './radar'

const NOW = Date.parse('2026-11-29T12:00:00Z')
const ago = (min: number): string => new Date(NOW - min * 60_000).toISOString()

const toolUse = (name: string, input: object, min = 1): string =>
  JSON.stringify({
    type: 'assistant',
    timestamp: ago(min),
    gitBranch: 'main',
    message: { content: [{ type: 'tool_use', id: 'x', name, input }] }
  })

const toolResult = (isError: boolean, min = 1): string =>
  JSON.stringify({
    type: 'user',
    timestamp: ago(min),
    message: {
      content: [{ type: 'tool_result', tool_use_id: 'x', is_error: isError, content: '' }]
    }
  })

const raw = (over: Partial<RawSession> = {}): RawSession => ({
  pid: 1,
  sessionId: 's1',
  cwd: '/work/app',
  status: 'busy',
  entrypoint: 'cli',
  ...over
})

describe('summarizeTranscript', () => {
  it('finds the current file, recent edits and branch, skipping junk lines', () => {
    const lines = [
      '{"partial',
      JSON.stringify({ type: 'attachment' }),
      toolUse('Edit', { file_path: '/work/app/old.ts' }, 30), // outside the recent window
      toolUse('Edit', { file_path: '/work/app/a.ts' }, 3),
      toolUse('Read', { file_path: '/work/app/b.ts' }, 1)
    ]

    const s = summarizeTranscript(lines, NOW)

    expect(s.currentFile).toBe('/work/app/b.ts')
    expect(s.editedFiles).toEqual(['/work/app/a.ts'])
    expect(s.branch).toBe('main')
    expect(s.lastTool).toBe('Read · b.ts')
    expect(s.stuckReason).toBeUndefined()
  })

  it('flags 3 failed tool calls in a row as stuck', () => {
    const lines = [toolResult(false), toolResult(true), toolResult(true), toolResult(true)]

    expect(summarizeTranscript(lines, NOW).stuckReason).toMatch(/3 failed/)
  })

  it('does not flag errors that were followed by a success', () => {
    const lines = [toolResult(true), toolResult(true), toolResult(true), toolResult(false)]

    expect(summarizeTranscript(lines, NOW).stuckReason).toBeUndefined()
  })

  it('flags editing the same file over and over', () => {
    const lines = Array.from({ length: 5 }, () =>
      toolUse('Edit', { file_path: '/work/app/loop.ts' })
    )

    expect(summarizeTranscript(lines, NOW).stuckReason).toMatch(/loop\.ts 5×/)
  })
})

describe('lightFor', () => {
  const summary = { editedFiles: [], lastActivityAt: NOW - 60_000 }

  it('maps busy to working, or stuck when there is a reason', () => {
    expect(lightFor('busy', summary, NOW)).toBe('working')
    expect(lightFor('busy', { ...summary, stuckReason: 'x' }, NOW)).toBe('stuck')
  })

  it('treats a recently idle session as waiting for you, an old one as parked', () => {
    expect(lightFor('idle', summary, NOW)).toBe('waiting')
    expect(lightFor('idle', { ...summary, lastActivityAt: NOW - 3 * 3_600_000 }, NOW)).toBe('idle')
  })
})

describe('collisions', () => {
  it('reports files edited by two sessions and folders shared by active sessions', () => {
    const a = toView(raw(), { editedFiles: ['/work/app/a.ts', '/work/app/x.ts'] }, NOW)
    const b = toView(
      raw({ sessionId: 's2', entrypoint: 'claude-desktop' }),
      { editedFiles: ['/work/app/a.ts'] },
      NOW
    )
    const parked = toView(raw({ sessionId: 's3', status: 'idle' }), { editedFiles: [] }, NOW)

    expect(b.source).toBe('desktop')
    expect(findCollisions([a, b, parked])).toEqual([
      { file: '/work/app/a.ts', sessionIds: ['s1', 's2'] }
    ])
    expect(findSharedFolders([a, b, parked])).toEqual([
      { cwd: '/work/app', sessionIds: ['s1', 's2'] }
    ])
  })
})

describe('tool labels', () => {
  it('shows MCP tools as "server · tool"', () => {
    const s = summarizeTranscript([toolUse('mcp__ccd_turn__wrap_up', {})], NOW)

    expect(s.lastTool).toBe('ccd_turn · wrap_up')
  })
})

describe('feedItems', () => {
  it('turns a transcript entry into feed lines and skips plumbing', () => {
    // Arrange
    const assistant = {
      type: 'assistant',
      message: {
        content: [
          { type: 'text', text: 'Looking at the tests.\nMore detail here.' },
          { type: 'tool_use', name: 'Bash', input: { command: 'npm test' } },
          { type: 'thinking', thinking: 'hidden' }
        ]
      }
    }
    const failed = {
      type: 'user',
      message: { content: [{ type: 'tool_result', is_error: true, content: 'Error: 2 failed' }] }
    }

    // Act + Assert
    expect(feedItems(assistant, 5)).toEqual([
      { at: 5, kind: 'said', text: 'Looking at the tests.' },
      { at: 5, kind: 'tool', text: 'Bash · npm test' }
    ])
    expect(feedItems(failed)).toEqual([{ at: undefined, kind: 'error', text: 'Error: 2 failed' }])
    expect(feedItems({ type: 'user', message: { content: 'Fix the refund retries' } })).toEqual([
      { at: undefined, kind: 'you', text: 'Fix the refund retries' }
    ])
    expect(feedItems({ type: 'user', isMeta: true, message: { content: 'plumbing' } })).toEqual([])
    expect(feedItems({ type: 'user', message: { content: '<command-name>/clear' } })).toEqual([])
  })
})

describe('unnamed sessions', () => {
  it('are called by what you last asked them', () => {
    const raw = { pid: 1, sessionId: 'x', cwd: '/p/app', status: 'busy' }
    const summary = {
      editedFiles: [],
      recent: [
        {
          kind: 'you' as const,
          text: 'Make the refund retries idempotent and add a test for it please'
        }
      ]
    }
    expect(toView(raw, summary, 0).name).toBe('Make the refund retries idempotent and…')
    expect(toView(raw, { editedFiles: [] }, 0).name).toBe('untitled')
  })
})
