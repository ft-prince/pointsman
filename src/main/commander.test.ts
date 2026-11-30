import { describe, expect, it } from 'vitest'
import type { RadarSnapshot, SessionView } from '../shared/types'
import { commanderPrompt, markCommander, parseProposals, situationText } from './commander'

const s = (id: string, over: Partial<SessionView> = {}): SessionView => ({
  pid: 1,
  sessionId: id,
  name: `agent ${id}`,
  cwd: '/code/shop',
  project: 'shop',
  source: 'terminal',
  light: 'working',
  status: 'busy',
  editedFiles: [],
  ...over
})
const snap: RadarSnapshot = {
  at: 0,
  sessions: [
    s('a', {
      light: 'stuck',
      stuckReason: '3 failed tool calls in a row',
      model: 'claude-opus-5-5'
    }),
    s('b')
  ],
  collisions: [{ file: '/code/shop/q.ts', sessionIds: ['a', 'b'] }],
  sharedFolders: []
}

describe('situationText', () => {
  it('groups agents by project with state, problems, tasks and clashes', () => {
    const text = situationText(snap, [
      {
        sessionId: 'b',
        name: 'agent b',
        project: 'shop',
        items: [{ id: '1', subject: 'x', status: 'completed' }]
      }
    ])
    expect(text).toContain('## shop (/code/shop)')
    expect(text).toContain('- agent a [stuck] session a, terminal')
    expect(text).toContain('  - stuck: 3 failed tool calls in a row')
    expect(text).toContain('  - tasks 1/1 done')
    expect(text).toContain('  - model: claude-opus-5-5')
    expect(text).toContain('Clash: /code/shop/q.ts is edited by sessions a, b')
  })
})

describe('parseProposals', () => {
  it('keeps valid proposals for live sessions and skips the rest', () => {
    const text = [
      '{"sessionId":"a","text":"Use id as the tiebreak","reason":"same test failed 3 times"}',
      'not json',
      '{"sessionId":"gone","text":"hello"}',
      '{"sessionId":"b","text":"   "}',
      '{"sessionId":"b","text":"line\\nbreak"}'
    ].join('\n')
    const got = parseProposals(text, snap)
    expect(got.map((p) => [p.sessionId, p.name, p.text, p.reason])).toEqual([
      ['a', 'agent a', 'Use id as the tiebreak', 'same test failed 3 times'],
      ['b', 'agent b', 'line break', undefined]
    ])
    expect(got[0].id.startsWith('0:')).toBe(true)
  })
})

describe('commanderPrompt', () => {
  it('names both files and says it never types into sessions', () => {
    const p = commanderPrompt('/data')
    expect(p).toContain('/data/situation.md')
    expect(p).toContain('/data/proposals.jsonl')
    expect(p).toContain('never type into their sessions')
  })
})

describe('markCommander', () => {
  it('labels the commander and does not count its questions as needing you', () => {
    const sessions = [
      s('c', { cwd: '/data/Pointsman', project: 'Pointsman', light: 'waiting' }),
      s('x', { light: 'waiting' })
    ]
    const [c, x] = markCommander(sessions, '/data/Pointsman')
    expect([c.project, c.light]).toEqual(['Commander', 'idle'])
    expect(x.light).toBe('waiting')
  })

  it('leaves everything alone when there is no commander folder', () => {
    const sessions = [s('x', { cwd: '/p', light: 'waiting' })]
    expect(markCommander(sessions, '')).toEqual(sessions)
  })
})
