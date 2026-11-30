import { describe, expect, it } from 'vitest'
import type { AgentPlan, Journey, SessionView } from '../../shared/types'
import { briefFor, planProgress } from './brief'

const s: SessionView = {
  pid: 1,
  sessionId: 'a',
  name: 'refund webhooks',
  cwd: '/code/shop',
  project: 'shop',
  source: 'terminal',
  branch: 'fix/refund',
  light: 'stuck',
  status: 'busy',
  editedFiles: ['/code/shop/src/refund.ts'],
  stuckReason: '3 failed tool calls in a row'
}
const plan: AgentPlan = {
  sessionId: 'a',
  name: 'refund webhooks',
  project: 'shop',
  items: [
    { id: '1', subject: 'Find the double retry', status: 'completed' },
    { id: '2', subject: 'Make retries idempotent', status: 'in_progress' }
  ]
}
const journey: Journey = {
  sessionId: 'a',
  truncated: false,
  stops: [
    {
      prompt: 'Make retries idempotent',
      leg: { tools: [], files: ['/code/shop/src/db/queries.ts'], errors: 3 },
      reply: 'Tests still fail on duplicate created_at.'
    }
  ]
}

describe('briefFor', () => {
  it('says where each fact comes from and lists tasks and files', () => {
    const text = briefFor(s, journey, plan, 0)
    expect(text).toContain('## refund webhooks')
    expect(text).toContain('State: Stuck, 3 failed tool calls in a row')
    expect(text).toContain('Last request (the user’s own words):\n> Make retries idempotent')
    expect(text).toContain('- [x] Find the double retry')
    expect(text).toContain('- [ ] Make retries idempotent (in progress)')
    expect(text).toContain('- src/refund.ts\n- src/db/queries.ts')
    expect(text).toContain('Its last reply (the agent’s claim, not checked):')
  })

  it('works with nothing but the session', () => {
    expect(briefFor({ ...s, editedFiles: [] }, null, undefined, 0).split('\n')).toHaveLength(4)
  })
})

describe('planProgress', () => {
  it('counts done tasks, or says nothing without a plan', () => {
    expect(planProgress(plan)).toBe('1/2 done')
    expect(planProgress(undefined)).toBeUndefined()
  })
})
