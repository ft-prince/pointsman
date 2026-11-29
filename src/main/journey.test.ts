import { describe, expect, it } from 'vitest'
import { buildJourney, extractPlan } from './journey'

const line = (o: object): string => JSON.stringify(o)
const prompt = (text: string): string =>
  line({ type: 'user', timestamp: '2026-11-29T10:00:00Z', message: { content: text } })
const use = (name: string, input: object, id = 'u'): string =>
  line({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input }] } })
const result = (isError: boolean, id = 'u', content = ''): string =>
  line({
    type: 'user',
    message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: isError, content }] }
  })
const say = (text: string): string =>
  line({ type: 'assistant', message: { content: [{ type: 'text', text }] } })

describe('buildJourney', () => {
  it('turns prompts into stops and the work between them into legs', () => {
    const lines = [
      prompt('<command-name>/clear</command-name>'), // plumbing, not a stop
      prompt('add login'),
      use('Read', { file_path: '/a/login.ts' }),
      result(false),
      use('Edit', { file_path: '/a/login.ts' }),
      result(false),
      say('Login added.'),
      prompt('now tests')
    ]

    const j = buildJourney('s1', lines)

    expect(j.stops.map((s) => s.prompt)).toEqual(['add login', 'now tests'])
    expect(j.stops[0].leg.tools).toEqual([
      ['Read', 1],
      ['Edit', 1]
    ])
    expect(j.stops[0].leg.files).toEqual(['/a/login.ts'])
    expect(j.stops[0].reply).toBe('Login added.')
    expect(j.stops[0].leg.held).toBeUndefined()
  })

  it('marks a leg as held when steps keep failing', () => {
    const lines = [
      prompt('fix build'),
      ...[1, 2, 3].flatMap(() => [use('Bash', { command: 'npm run build' }), result(true)])
    ]

    expect(buildJourney('s1', lines).stops[0].leg.held).toBe('3 failed steps in a row')
  })
})

describe('extractPlan', () => {
  it('follows TaskCreate and TaskUpdate', () => {
    const lines = [
      use('TaskCreate', { subject: 'Parser' }, 't1'),
      result(false, 't1', 'Task #1 created successfully: Parser'),
      use('TaskCreate', { subject: 'Dashboard' }, 't2'),
      result(false, 't2', 'Task #2 created successfully: Dashboard'),
      use('TaskUpdate', { taskId: '1', status: 'completed' }, 't3')
    ]

    expect(extractPlan(lines)).toEqual([
      { id: '1', subject: 'Parser', status: 'completed' },
      { id: '2', subject: 'Dashboard', status: 'pending' }
    ])
  })

  it('takes the latest TodoWrite list as the whole plan', () => {
    const lines = [
      use('TodoWrite', { todos: [{ content: 'old', status: 'pending' }] }),
      use('TodoWrite', {
        todos: [
          { content: 'a', status: 'completed' },
          { content: 'b', status: 'in_progress' }
        ]
      })
    ]

    expect(extractPlan(lines).map((i) => `${i.subject}:${i.status}`)).toEqual([
      'a:completed',
      'b:in_progress'
    ])
  })
})
