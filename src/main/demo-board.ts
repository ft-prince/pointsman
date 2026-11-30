// Made-up board for POINTSMAN_DEMO=1: a card in every column, tied to the demo sessions by pid.

import type { Autopilot, Card, TokenCounts } from '../shared/types'
import { GARDEN, ID, LANDING, MIN, SHOP } from './demo-live'

const K = 1000
const used = (model: string, output: number): Record<string, TokenCounts> => ({
  [model]: { input: output * 4, output, cacheRead: output * 40, cacheWrite: output * 2 }
})

export const DEMO_CARDS = (now: number): Card[] => [
  {
    id: 'demo-c1',
    title: 'Cursor pagination for orders',
    task: 'Add cursor pagination to GET /orders, keep the old page param working.',
    cwd: SHOP,
    project: 'shop-api',
    column: 'running',
    model: 'sonnet',
    createdAt: now - 40 * MIN,
    startedAt: now - 38 * MIN,
    pid: 41201,
    sessionId: ID.orders,
    usage: used('claude-sonnet-5-5', 180 * K)
  },
  {
    id: 'demo-c2',
    title: 'Retry refund webhooks',
    task: 'Retry failed refund webhooks with backoff.',
    cwd: SHOP,
    project: 'shop-api',
    column: 'running',
    model: 'opus',
    createdAt: now - 70 * MIN,
    startedAt: now - 65 * MIN,
    pid: 41388,
    sessionId: ID.refunds,
    usage: used('claude-opus-5-5', 520 * K)
  },
  {
    id: 'demo-c3',
    title: 'Pricing copy pass',
    task: 'Tighten the pricing page copy.',
    cwd: LANDING,
    project: 'landing',
    column: 'review',
    model: 'haiku',
    createdAt: now - 90 * MIN,
    startedAt: now - 88 * MIN,
    finishedAt: now - 12 * MIN,
    note: 'Finished',
    usage: used('claude-haiku-5-5', 22 * K),
    files: ['src/pages/pricing.tsx']
  },
  {
    id: 'demo-c4',
    title: 'Dependency audit',
    task: 'List outdated dependencies and the risky ones. Change nothing.',
    cwd: GARDEN,
    project: 'garden-app',
    column: 'review',
    model: 'sonnet',
    createdAt: now - 300 * MIN,
    startedAt: now - 300 * MIN,
    finishedAt: now - 280 * MIN,
    note: 'Finished',
    autopilot: 'demo-a1',
    usage: used('claude-sonnet-5-5', 40 * K)
  },
  {
    id: 'demo-c5',
    title: 'Offline sync spike',
    task: 'Try a CRDT for offline edits; write up what breaks.',
    cwd: GARDEN,
    project: 'garden-app',
    column: 'todo',
    model: 'fable',
    createdAt: now - 20 * MIN
  },
  {
    id: 'demo-c6',
    title: 'Hero section',
    task: 'New hero with the product screenshot.',
    cwd: LANDING,
    project: 'landing',
    column: 'done',
    model: 'sonnet',
    createdAt: now - 26 * 60 * MIN,
    startedAt: now - 26 * 60 * MIN,
    finishedAt: now - 24 * 60 * MIN,
    note: 'Finished',
    usage: used('claude-sonnet-5-5', 90 * K)
  }
]

export const DEMO_AUTOPILOTS = (now: number): Autopilot[] => [
  {
    id: 'demo-a1',
    title: 'Dependency audit',
    task: 'List outdated dependencies and the risky ones. Change nothing.',
    cwd: GARDEN,
    project: 'garden-app',
    model: 'sonnet',
    effort: 'medium',
    cadence: 'weekdays',
    at: '09:00',
    enabled: true,
    createdAt: now - 7 * 24 * 60 * MIN,
    lastRunAt: now - 300 * MIN
  }
]
