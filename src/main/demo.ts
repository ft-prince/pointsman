// Made-up fixture data for POINTSMAN_DEMO=1 (README screenshots). Nothing here comes from a real
// machine; times are relative to "now" so the screens always look live.

import { dockSession, feedFor, GARDEN, ID, LANDING, MIN, SHOP } from './demo-live'
import { findCollisions, findSharedFolders } from './radar'
import type {
  AgentPlan,
  Inventory,
  Journey,
  PtyInfo,
  RadarSnapshot,
  SessionView,
  TokenCounts
} from '../shared/types'

export const isDemo = process.env.POINTSMAN_DEMO === '1'

const K = 1000
const tokens = (
  input: number,
  output: number,
  cacheRead: number,
  cacheWrite: number
): TokenCounts => ({
  input,
  output,
  cacheRead,
  cacheWrite
})

function sessions(now: number): SessionView[] {
  return [
    {
      pid: 41201,
      sessionId: ID.orders,
      name: 'orders pagination',
      cwd: SHOP,
      project: 'shop-api',
      source: 'terminal',
      branch: 'feat/orders-cursor',
      light: 'working',
      status: 'busy',
      currentFile: `${SHOP}/src/routes/orders.ts`,
      lastTool: 'Edit · orders.ts',
      lastActivityAt: now - 0.2 * MIN,
      editedFiles: [`${SHOP}/src/routes/orders.ts`, `${SHOP}/src/db/queries.ts`],
      usage: { 'claude-sonnet-5-5': tokens(1100 * K, 180 * K, 9000 * K, 400 * K) }
    },
    {
      pid: 41388,
      sessionId: ID.refunds,
      name: 'refund webhooks',
      cwd: SHOP,
      project: 'shop-api',
      source: 'terminal',
      branch: 'fix/refund-retry',
      light: 'stuck',
      status: 'busy',
      currentFile: `${SHOP}/src/db/queries.ts`,
      lastTool: 'Bash · npm test -- refunds',
      lastActivityAt: now - 0.5 * MIN,
      editedFiles: [`${SHOP}/src/db/queries.ts`, `${SHOP}/src/webhooks/refund.ts`],
      stuckReason: '3 failed tool calls in a row',
      usage: { 'claude-opus-5-5': tokens(2400 * K, 520 * K, 28000 * K, 1100 * K) }
    },
    {
      pid: 52010,
      sessionId: ID.hero,
      name: 'new hero section',
      cwd: LANDING,
      project: 'landing',
      source: 'desktop',
      branch: 'main',
      light: 'waiting',
      status: 'idle',
      currentFile: `${LANDING}/src/components/Hero.tsx`,
      lastTool: 'Write · Hero.tsx',
      lastActivityAt: now - 4 * MIN,
      editedFiles: [`${LANDING}/src/components/Hero.tsx`],
      usage: { 'claude-haiku-5-5': tokens(160 * K, 22 * K, 900 * K, 60 * K) }
    },
    {
      pid: 52144,
      sessionId: ID.copy,
      name: 'pricing copy pass',
      cwd: LANDING,
      project: 'landing',
      source: 'terminal',
      branch: 'copy/pricing',
      light: 'working',
      status: 'busy',
      currentFile: `${LANDING}/content/pricing.md`,
      lastTool: 'Read · pricing.md',
      lastActivityAt: now - 0.1 * MIN,
      editedFiles: [`${LANDING}/content/pricing.md`],
      usage: { 'claude-fable-5-2': tokens(600 * K, 95 * K, 4200 * K, 210 * K) }
    },
    {
      pid: 60377,
      sessionId: ID.watering,
      name: 'watering reminders',
      cwd: GARDEN,
      project: 'garden-app',
      source: 'desktop',
      branch: 'feat/reminders',
      light: 'waiting',
      status: 'idle',
      currentFile: `${GARDEN}/lib/schedule.dart`,
      lastTool: 'Bash · flutter test',
      lastActivityAt: now - 12 * MIN,
      editedFiles: [],
      usage: {
        'claude-sonnet-5-5': tokens(380 * K, 61 * K, 3100 * K, 140 * K),
        'claude-haiku-5-5': tokens(90 * K, 12 * K, 400 * K, 30 * K)
      }
    },
    {
      pid: 60512,
      sessionId: ID.sync,
      name: 'offline sync spike',
      cwd: GARDEN,
      project: 'garden-app',
      source: 'terminal',
      branch: 'spike/sync',
      light: 'idle',
      status: 'idle',
      currentFile: `${GARDEN}/lib/sync/queue.dart`,
      lastTool: 'Edit · queue.dart',
      lastActivityAt: now - 95 * MIN,
      editedFiles: [],
      usage: { 'claude-opus-5': tokens(240 * K, 38 * K, 1500 * K, 90 * K) }
    }
  ]
}

export function demoSnapshot(now = Date.now(), ptys: PtyInfo[] = []): RadarSnapshot {
  const list = [
    ...sessions(now).map((s) => ({ ...s, recent: feedFor(s.sessionId, now) })),
    ...ptys.filter((p) => p.kind !== 'shell').map((p) => dockSession(p, now))
  ]
  return {
    at: now,
    sessions: list,
    collisions: findCollisions(list),
    sharedFolders: findSharedFolders(list)
  }
}

/** Last prompt and reply for the agents that aren't "orders pagination". */
const LAST_STOP: Record<string, Journey['stops'][number]> = {
  [ID.refunds]: {
    prompt: 'Refunds sometimes retry twice. Make the retries idempotent.',
    leg: {
      tools: [
        ['Bash', 4],
        ['Edit', 3],
        ['Read', 2]
      ],
      files: [`${SHOP}/src/webhooks/refund.ts`, `${SHOP}/src/db/queries.ts`],
      errors: 3,
      held: 'the same 2 refund tests failed 3 times'
    }
  },
  [ID.hero]: {
    prompt: 'Build the new hero with the product shot and the headline we picked.',
    leg: {
      tools: [
        ['Write', 1],
        ['Read', 3]
      ],
      files: [`${LANDING}/src/components/Hero.tsx`],
      errors: 0
    },
    reply: 'The hero is in. Should it use the dark or the light product shot? Both are in /public.'
  },
  [ID.copy]: {
    prompt: 'Tighten the pricing page copy. Keep every plan under 40 words.',
    leg: { tools: [['Read', 2]], files: [`${LANDING}/content/pricing.md`], errors: 0 }
  },
  [ID.watering]: {
    prompt: 'Add a daily watering reminder per plant.',
    leg: {
      tools: [
        ['Edit', 4],
        ['Bash', 2]
      ],
      files: [`${GARDEN}/lib/schedule.dart`],
      errors: 0
    },
    reply:
      'Reminders work and tests pass. Ship them as on by default, or off until a plant is set up?'
  },
  [ID.sync]: {
    prompt: 'Spike: can we queue edits offline and sync later?',
    leg: { tools: [['Edit', 6]], files: [`${GARDEN}/lib/sync/queue.dart`], errors: 0 },
    reply: 'A queue in local storage works for edits. Deletes need a tombstone; parked here.'
  }
}

export function demoJourney(sessionId: string, now = Date.now()): Journey {
  const stop = LAST_STOP[sessionId]
  if (stop) return { sessionId, truncated: false, stops: [{ ...stop, at: now - 5 * MIN }] }
  const f = (p: string): string => `${SHOP}/${p}`
  return {
    sessionId,
    truncated: false,
    stops: [
      {
        prompt: 'Orders list is slow past page 50. Switch it to cursor pagination.',
        at: now - 52 * MIN,
        leg: {
          tools: [
            ['Read', 6],
            ['Grep', 3]
          ],
          files: [f('src/routes/orders.ts'), f('src/db/queries.ts')],
          errors: 0
        },
        reply: 'The offset query scans every skipped row. I will page on (created_at, id) instead.'
      },
      {
        prompt: 'Go ahead, keep the old ?page param working for a release.',
        at: now - 44 * MIN,
        leg: {
          tools: [
            ['Edit', 5],
            ['Read', 2]
          ],
          files: [f('src/routes/orders.ts'), f('src/db/queries.ts')],
          errors: 0
        },
        reply: 'Added ?cursor alongside ?page; page is mapped to a cursor and logs a deprecation.'
      },
      {
        prompt: 'Run the tests.',
        at: now - 37 * MIN,
        leg: {
          tools: [
            ['Bash', 7],
            ['Edit', 6]
          ],
          files: [f('src/db/queries.ts')],
          errors: 4,
          held: '3 failed steps in a row'
        },
        reply:
          'The fixture DB has duplicate created_at values, so the cursor skips rows. Need a tiebreak.'
      },
      {
        prompt: 'Use id as the tiebreak, not a random column.',
        at: now - 25 * MIN,
        leg: {
          tools: [
            ['Edit', 2],
            ['Bash', 2]
          ],
          files: [f('src/db/queries.ts'), f('test/orders.test.ts')],
          errors: 0
        },
        reply: 'Ordering is now (created_at, id). All 48 order tests pass.'
      },
      {
        prompt: 'Add a test for the last page and an empty list.',
        at: now - 14 * MIN,
        leg: {
          tools: [
            ['Write', 1],
            ['Bash', 2]
          ],
          files: [f('test/orders.pagination.test.ts')],
          errors: 0
        },
        reply: 'Two new tests: last page returns no next cursor; empty list returns [] and null.'
      },
      {
        prompt: 'Update the API docs and open a draft PR.',
        at: now - 3 * MIN,
        leg: {
          tools: [
            ['Edit', 2],
            ['Bash', 3]
          ],
          files: [f('docs/api/orders.md')],
          errors: 0
        }
      }
    ]
  }
}

export function demoPlans(): AgentPlan[] {
  return [
    {
      sessionId: ID.orders,
      name: 'orders pagination',
      project: 'shop-api',
      items: [
        { id: '1', subject: 'Find why the orders list is slow', status: 'completed' },
        { id: '2', subject: 'Add cursor pagination to GET /orders', status: 'completed' },
        { id: '3', subject: 'Keep ?page working with a deprecation log', status: 'completed' },
        { id: '4', subject: 'Tests for last page and empty list', status: 'completed' },
        { id: '5', subject: 'Update API docs and open a draft PR', status: 'in_progress' }
      ]
    },
    {
      sessionId: ID.hero,
      name: 'new hero section',
      project: 'landing',
      items: [
        { id: '1', subject: 'Draft three headline options', status: 'completed' },
        { id: '2', subject: 'Build the hero with the product shot', status: 'in_progress' },
        { id: '3', subject: 'Check contrast and mobile layout', status: 'pending' },
        { id: '4', subject: 'Swap the old hero on the home page', status: 'pending' }
      ]
    }
  ]
}

const skill = (
  name: string,
  description: string,
  source: string,
  uses: number
): Inventory['skills'][number] => ({
  name,
  description,
  source,
  uses
})

export function demoInventory(now = Date.now()): Inventory {
  return {
    skills: [
      skill(
        'test-first',
        'Write the failing test, then the code, then tidy up.',
        'devkit@devkit',
        41
      ),
      skill(
        'code-review',
        'Review the current diff for bugs and risky changes.',
        'devkit@devkit',
        33
      ),
      skill('ui-polish', 'Critique and fix spacing, type and colour in a frontend.', 'you', 27),
      skill('lean', 'Find the smallest change that actually works.', 'lean@lean', 19),
      skill('release-notes', 'Turn merged PRs into user-facing release notes.', 'you', 12),
      skill('db-migrations', 'Plan safe, reversible schema migrations.', 'devkit@devkit', 9),
      skill('api-design', 'REST naming, status codes, pagination and errors.', 'devkit@devkit', 7),
      skill('brand-voice', 'Keep copy in the house voice.', 'studio@studio', 5),
      skill('icon-set', 'Draw a consistent SVG icon set.', 'studio@studio', 3),
      skill('flutter-tests', 'Widget and golden tests for Flutter apps.', 'you', 2),
      skill('perf-budget', 'Measure bundle size and Core Web Vitals.', 'devkit@devkit', 0),
      skill('changelog', 'Keep CHANGELOG.md in step with tags.', 'you', 0)
    ],
    plugins: [
      { id: 'devkit@devkit', version: '2.4.1', enabled: true, skills: 5 },
      { id: 'lean@lean', version: '1.3.0', enabled: true, skills: 1 },
      { id: 'studio@studio', version: '0.9.2', enabled: false, skills: 2 }
    ],
    mcp: [
      { name: 'github', source: 'devkit@devkit' },
      { name: 'docs-search', source: 'devkit@devkit' },
      { name: 'browser', source: 'devkit@devkit' },
      { name: 'postgres', source: 'shop-api' },
      { name: 'figma', source: 'you' }
    ],
    missing: [
      { tool: 'cwebp', count: 6, install: 'brew install webp' },
      { tool: 'playwright browsers', count: 3, install: 'npx playwright install' }
    ],
    scannedAt: now,
    scannedFiles: 214,
    scanDays: 30
  }
}
