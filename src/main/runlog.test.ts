import { describe, expect, it } from 'vitest'
import { logItems, MAX_LOG_ITEMS } from './runlog'

const line = (o: unknown): string => JSON.stringify(o)

describe('logItems', () => {
  it('turns transcript lines into steps, skipping broken ones', () => {
    const items = logItems([
      line({ type: 'user', timestamp: '2026-12-01T10:00:00Z', message: { content: 'fix it' } }),
      '{broken',
      line({
        type: 'assistant',
        message: { content: [{ type: 'tool_use', name: 'Bash', input: { command: 'npm test' } }] }
      }),
      line({ type: 'assistant', message: { content: [{ type: 'text', text: 'Done.' }] } })
    ])
    expect(items.map((i) => i.kind)).toEqual(['you', 'tool', 'said'])
    expect(items[0].at).toBe(Date.parse('2026-12-01T10:00:00Z'))
  })

  it('keeps only the newest steps', () => {
    const lines = Array.from({ length: MAX_LOG_ITEMS + 5 }, (_, i) =>
      line({ type: 'user', message: { content: `p${i}` } })
    )
    const items = logItems(lines)
    expect(items).toHaveLength(MAX_LOG_ITEMS)
    expect(items.at(-1)?.text).toBe(`p${MAX_LOG_ITEMS + 4}`)
  })
})
