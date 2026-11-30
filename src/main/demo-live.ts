// Demo pieces shared by demo.ts and pty.ts: ids and folders, the Monitor feeds, the dock assistant's made-up
// transcript, and a demo session for each agent tab, so the wall's live screens can be shown with demo data.

import { homedir } from 'node:os'
import { basename } from 'node:path'
import type {
  FeedItem,
  PortInfo,
  Battalion,
  Proposal,
  Team,
  PtyInfo,
  RecentSession,
  SessionView
} from '../shared/types'

export const MIN = 60 * 1000
export const SHOP = '~/code/shop-api'
export const LANDING = '~/code/landing'
export const GARDEN = '~/personal/garden-app'

export const ID = {
  orders: '3f9c2a10-7b4e-4c1d-9a55-0c8e21d4b7a1',
  refunds: '8d21e6b4-2f0a-4e7c-b1d3-5a9f0e4c6b22',
  hero: 'c47a90e2-11d5-4b8a-8f3e-7d2b6a1c9e03',
  copy: '5b0e7d3c-9a1f-4f62-a8c4-2e6d1b7f0a44',
  watering: 'e2a61f9b-4c3d-4a7e-b0f5-8c1d3e9a2b55',
  sync: '9c3b5e1a-6d2f-4b8c-a7e0-1f4d8b2c6a66'
}

/** Made-up live feeds for the Monitor wall: [minutes ago, kind, text], oldest first. */
const FEEDS: Record<string, [number, FeedItem['kind'], string][]> = {
  [ID.orders]: [
    [6, 'you', 'Update the API docs and open a draft PR.'],
    [5.5, 'said', 'I will document ?cursor and the deprecation of ?page first.'],
    [5, 'tool', 'Read · orders.md'],
    [4, 'tool', 'Edit · orders.md'],
    [2, 'tool', 'Bash · git checkout -b feat/orders-cursor'],
    [1, 'tool', 'Read · orders.ts'],
    [0.2, 'tool', 'Edit · orders.ts']
  ],
  [ID.refunds]: [
    [9, 'you', 'Refunds sometimes retry twice. Make the retries idempotent.'],
    [8, 'tool', 'Read · refund.ts'],
    [7, 'tool', 'Edit · refund.ts'],
    [5, 'tool', 'Bash · npm test -- refunds'],
    [4.8, 'error', 'expected 1 refund row, got 2 (duplicate created_at)'],
    [3, 'tool', 'Edit · queries.ts'],
    [2, 'tool', 'Bash · npm test -- refunds'],
    [1.8, 'error', 'expected 1 refund row, got 2 (duplicate created_at)'],
    [0.6, 'tool', 'Bash · npm test -- refunds'],
    [0.5, 'error', 'expected 1 refund row, got 2 (duplicate created_at)']
  ],
  [ID.hero]: [
    [12, 'you', 'Build the new hero with the product shot and the headline we picked.'],
    [10, 'tool', 'Read · Hero.tsx'],
    [8, 'tool', 'Write · Hero.tsx'],
    [6, 'tool', 'Bash · npm run build'],
    [
      4,
      'said',
      'The hero is in. Should it use the dark or the light product shot? Both are in /public.'
    ]
  ],
  [ID.copy]: [
    [3, 'you', 'Tighten the pricing page copy. Keep every plan under 40 words.'],
    [2, 'said', 'Reading the current copy and the plan limits first.'],
    [0.1, 'tool', 'Read · pricing.md']
  ],
  [ID.watering]: [
    [20, 'you', 'Add a daily watering reminder per plant.'],
    [17, 'tool', 'Edit · schedule.dart'],
    [14, 'tool', 'Bash · flutter test'],
    [
      12,
      'said',
      'Reminders work and tests pass. Ship them on by default, or off until a plant is set up?'
    ]
  ],
  [ID.sync]: [
    [100, 'you', 'Spike: can we queue edits offline and sync later?'],
    [97, 'tool', 'Edit · queue.dart'],
    [95, 'said', 'A queue in local storage works for edits. Deletes need a tombstone; parked here.']
  ]
}

export const feedFor = (id: string, now: number): FeedItem[] =>
  (FEEDS[id] ?? []).map(([ago, kind, text]) => ({ at: now - ago * MIN, kind, text }))

/** A demo session for an agent running in a dock tab (same pid, so its wall tile gets a live screen). */
export function dockSession(p: PtyInfo, now: number): SessionView {
  const assistant = p.kind === 'assistant'
  return {
    pid: p.pid,
    sessionId: `demo-tab-${p.id}`,
    name: assistant ? 'Commander' : p.title,
    // never the real home folder's path or name in demo screenshots
    cwd: p.cwd === homedir() ? '~' : p.cwd,
    project: p.cwd === homedir() ? 'home' : basename(p.cwd),
    source: 'terminal',
    light: assistant ? 'idle' : 'working',
    status: assistant ? 'idle' : 'busy',
    lastActivityAt: now - 0.3 * MIN,
    editedFiles: [],
    model: 'claude-sonnet-5-5',
    recent: [
      { at: now - MIN, kind: 'you', text: 'Find a plugin to test my React app in a real browser.' }
    ]
  }
}

/** What the docked assistant shows in demo mode, instead of starting a real agent. */
export const DEMO_ASSISTANT_TEXT = [
  '\x1b[1mCommander\x1b[0m  \x1b[2mSonnet · medium\x1b[0m',
  '',
  '\x1b[2m›\x1b[0m Find a plugin to test my React app',
  '  in a real browser.',
  '',
  'Top three on GitHub this month:',
  '',
  '  1. \x1b[1mbrowser-pilot\x1b[0m  4,210 stars',
  '     drives a real browser, screenshots',
  '  2. \x1b[1mreact-probe\x1b[0m    1,880 stars',
  '     component tests, no real browser',
  '  3. \x1b[1mclickpath\x1b[0m        960 stars',
  '     records flows, flaky on CI',
  '',
  'browser-pilot fits. To install it:',
  '',
  '  \x1b[36mclaude plugin marketplace add \\\r\n    example/browser-pilot\x1b[0m',
  '',
  'Say yes and I will run it. Writing the',
  'tests is everyday work: Sonnet at',
  'medium effort is enough.',
  ''
].join('\r\n')

/** Made-up listening ports for the Ports view in demo mode. */
export const DEMO_PORTS: PortInfo[] = [
  {
    port: 3000,
    address: '127.0.0.1',
    pid: 41877,
    process: 'node',
    command: 'node --watch src/server.ts',
    cwd: SHOP,
    agent: { sessionId: ID.orders, name: 'orders pagination' }
  },
  {
    port: 5173,
    address: '*',
    pid: 52611,
    process: 'node',
    command: 'node node_modules/.bin/vite --port 5173',
    cwd: LANDING,
    agent: { sessionId: ID.hero, name: 'new hero section' }
  },
  {
    port: 5432,
    address: '127.0.0.1',
    pid: 801,
    process: 'postgres',
    command: 'postgres -D /opt/homebrew/var/postgresql',
    cwd: '/opt/homebrew/var/postgresql'
  },
  {
    port: 8080,
    address: '*',
    pid: 60733,
    process: 'python3',
    command: 'python3 -m http.server 8080',
    cwd: GARDEN
  }
]

/** Made-up ended sessions for "Ended recently" in demo mode. */
export const DEMO_RECENT = (now: number): RecentSession[] => [
  {
    sessionId: '1b2c3d4e-0000-4000-8000-000000000001',
    title: 'Add rate limiting to the public API',
    cwd: SHOP,
    project: 'shop-api',
    lastActivityAt: now - 3 * 60 * MIN,
    model: 'claude-opus-5-5',
    prompts: 9
  },
  {
    sessionId: '1b2c3d4e-0000-4000-8000-000000000002',
    title: 'Fix the flaky checkout test',
    cwd: SHOP,
    project: 'shop-api',
    lastActivityAt: now - 26 * 60 * MIN,
    model: 'claude-sonnet-5-5',
    prompts: 4
  },
  {
    sessionId: '1b2c3d4e-0000-4000-8000-000000000003',
    title: 'Plant photos: compress before upload',
    cwd: GARDEN,
    project: 'garden-app',
    lastActivityAt: now - 3 * 24 * 60 * MIN,
    model: 'claude-haiku-5-5',
    prompts: 2
  }
]

/** A made-up order from the commander, waiting for the user's yes. */
export const DEMO_PROPOSALS = (now: number): Proposal[] => [
  {
    id: 'demo-1',
    sessionId: ID.refunds,
    name: 'refund webhooks',
    text: 'Order the rows by (created_at, id) so duplicate timestamps stop tripping the cursor, then rerun the refund tests.',
    reason:
      'The same 2 tests failed 3 times on duplicate created_at; orders pagination already fixed this.',
    at: now
  }
]

/** A made-up team for screenshots (shown only while no real demo team exists). */
export const DEMO_TEAMS = (now: number): Team[] => [
  {
    id: 'shop-api-3f2a',
    battalion: 'Launch',
    mission: 'Ship cursor pagination for orders, with tests and API docs',
    cwd: SHOP,
    project: 'shop-api',
    mode: 'auto',
    members: [
      {
        name: 'lieutenant',
        role: 'lieutenant',
        ptyId: 'demo-l',
        pid: 41201,
        task: 'Lead the mission',
        alive: true
      },
      {
        name: 'soldier-1',
        role: 'soldier',
        ptyId: 'demo-s1',
        pid: 41388,
        parent: 'lieutenant',
        task: 'Fix the refund retry tests',
        alive: true
      },
      {
        name: 'soldier-2',
        role: 'soldier',
        ptyId: 'demo-s2',
        pid: 52144,
        parent: 'lieutenant',
        task: 'Update docs/api/orders.md',
        alive: true
      }
    ],
    log: [
      {
        id: 'd1',
        from: 'lieutenant',
        to: 'team',
        text: 'Fix the refund retry tests',
        spawn: 'Fix the refund retry tests',
        at: now - 9 * MIN,
        status: 'delivered'
      },
      {
        id: 'd2',
        from: 'soldier-1',
        to: 'lieutenant',
        text: 'Tests fail on duplicate created_at. Should I add id as the tiebreak?',
        at: now - 4 * MIN,
        status: 'delivered'
      },
      {
        id: 'd3',
        from: 'lieutenant',
        to: 'soldier-1',
        text: 'Yes, order by (created_at, id). orders pagination already did this.',
        at: now - 3 * MIN,
        status: 'delivered'
      },
      {
        id: 'd4',
        from: 'soldier-2',
        to: 'lieutenant',
        text: 'Docs updated. Want me to open the draft PR?',
        at: now - 1 * MIN,
        status: 'queued',
        note: "lieutenant is busy; goes in when it's at its prompt"
      }
    ]
  }
]

export const DEMO_BATTALIONS: Battalion[] = [
  { name: 'Launch', objective: 'Ship the new checkout by Friday: API, landing page and docs' }
]
