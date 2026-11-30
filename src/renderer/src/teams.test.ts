import { describe, expect, it } from 'vitest'
import type { SessionView, Team, TeamMember, TeamMessage } from '../../shared/types'
import {
  isAskingInTab,
  groupByBattalion,
  canAddSoldier,
  LOG_PREVIEW,
  logLine,
  memberLight,
  memberTree,
  soldierCount,
  statusLabel,
  visibleLog,
  type MemberNode
} from './teams'

const member = (over: Partial<TeamMember>): TeamMember => ({
  name: 'lieutenant',
  role: 'lieutenant',
  ptyId: 'p1',
  pid: 100,
  alive: true,
  ...over
})

const soldier = (n: number, over: Partial<TeamMember> = {}): TeamMember =>
  member({
    name: `soldier-${n}`,
    role: 'soldier',
    ptyId: `p${n + 1}`,
    pid: 100 + n,
    parent: 'lieutenant',
    ...over
  })

const team = (members: TeamMember[], log: TeamMessage[] = []): Team => ({
  id: 't1',
  mission: 'Ship cursor pagination',
  cwd: '/p',
  project: 'p',
  mode: 'ask',
  members,
  log
})

const message = (over: Partial<TeamMessage>): TeamMessage => ({
  id: 'm1',
  from: 'lieutenant',
  to: 'soldier-1',
  text: 'run the tests',
  at: 1,
  status: 'delivered',
  ...over
})

const session = (over: Partial<SessionView>): SessionView => ({
  pid: 100,
  sessionId: 's',
  name: 's',
  cwd: '/p',
  project: 'p',
  source: 'terminal',
  light: 'working',
  status: 'busy',
  editedFiles: [],
  ...over
})

const names = (nodes: MemberNode[]): unknown[] =>
  nodes.map((n) => (n.children.length ? [n.member.name, names(n.children)] : n.member.name))

describe('memberTree', () => {
  it('puts the lieutenant at the root with its soldiers under it, in team order', () => {
    // Arrange
    const members = [soldier(2), member({}), soldier(1)]

    // Act
    const tree = memberTree(members)

    // Assert
    expect(names(tree)).toEqual([['lieutenant', ['soldier-2', 'soldier-1']]])
  })

  it('nests a soldier under another soldier when that is its parent', () => {
    // Arrange
    const members = [member({}), soldier(1), soldier(2, { parent: 'soldier-1' })]

    // Act
    const tree = memberTree(members)

    // Assert
    expect(names(tree)).toEqual([['lieutenant', [['soldier-1', ['soldier-2']]]]])
  })

  it('shows a member whose parent is missing as a root after the lieutenant', () => {
    // Arrange
    const members = [soldier(1, { parent: 'gone' }), member({})]

    // Act
    const tree = memberTree(members)

    // Assert
    expect(names(tree)).toEqual(['lieutenant', 'soldier-1'])
  })

  it('keeps members caught in a parent cycle instead of dropping them', () => {
    // Arrange
    const members = [
      member({}),
      soldier(1, { parent: 'soldier-2' }),
      soldier(2, { parent: 'soldier-1' })
    ]

    // Act
    const tree = memberTree(members)

    // Assert
    expect(names(tree)).toEqual(['lieutenant', ['soldier-1', ['soldier-2']]])
  })

  it('returns an empty tree for a team with no members', () => {
    // Arrange / Act / Assert
    expect(memberTree([])).toEqual([])
  })
})

describe('soldierCount and canAddSoldier', () => {
  it('counts soldiers but not the lieutenant', () => {
    // Arrange
    const t = team([member({}), soldier(1), soldier(2)])

    // Act / Assert
    expect(soldierCount(t)).toBe(2)
    expect(canAddSoldier(t)).toBe(true)
  })

  it('refuses a fifth soldier', () => {
    // Arrange
    const t = team([member({}), soldier(1), soldier(2), soldier(3), soldier(4)])

    // Act / Assert
    expect(soldierCount(t)).toBe(4)
    expect(canAddSoldier(t)).toBe(false)
  })
})

describe('memberLight', () => {
  it('uses the light of the live session with the same pid', () => {
    // Arrange
    const sessions = [
      session({ pid: 1, light: 'working' }),
      session({ pid: 101, light: 'waiting' })
    ]

    // Act
    const light = memberLight(soldier(1), sessions)

    // Assert
    expect(light).toBe('waiting')
  })

  it('shows ended once the member tab ended, whatever the sessions say', () => {
    // Arrange
    const sessions = [session({ pid: 101, light: 'working' })]

    // Act
    const light = memberLight(soldier(1, { alive: false }), sessions)

    // Assert
    expect(light).toBe('ended')
  })

  it('shows idle while the session has not been seen yet', () => {
    // Arrange / Act / Assert
    expect(memberLight(soldier(1), [])).toBe('idle')
  })
})

describe('logLine', () => {
  it('reads "from → to: text" for a message', () => {
    // Arrange / Act / Assert
    expect(logLine(message({}))).toBe('lieutenant → soldier-1: run the tests')
  })

  it('reads as a request for a soldier when the message is a spawn request', () => {
    // Arrange
    const msg = message({ to: 'pointsman', text: '', spawn: 'write the docs' })

    // Act / Assert
    expect(logLine(msg)).toBe('lieutenant asks for a soldier: write the docs')
  })
})

describe('statusLabel', () => {
  it('names each status in plain words', () => {
    // Arrange / Act / Assert
    expect(statusLabel(message({ status: 'delivered' }))).toBe('Delivered')
    expect(statusLabel(message({ status: 'delivered', spawn: 'docs' }))).toBe('Started')
    expect(statusLabel(message({ status: 'waiting' }))).toBe('Waiting for you')
    expect(statusLabel(message({ status: 'held' }))).toBe('Held')
  })

  it('includes the reason a message was held', () => {
    // Arrange / Act / Assert
    expect(statusLabel(message({ status: 'held', note: 'too many messages a minute' }))).toBe(
      'Held: too many messages a minute'
    )
  })
})

describe('visibleLog', () => {
  const log = Array.from({ length: 12 }, (_, i) => message({ id: `m${i}` }))

  it('shows only the newest messages by default, newest last', () => {
    // Act
    const shown = visibleLog(log, false)

    // Assert
    expect(shown).toHaveLength(LOG_PREVIEW)
    expect(shown.at(-1)?.id).toBe('m11')
    expect(shown[0].id).toBe(`m${12 - LOG_PREVIEW}`)
  })

  it('shows every message when asked', () => {
    // Act / Assert
    expect(visibleLog(log, true)).toHaveLength(12)
  })
})

describe('queued messages', () => {
  it('say they go in once the agent is at its prompt', () => {
    expect(
      statusLabel({
        id: 'q',
        from: 'soldier-2',
        to: 'lieutenant',
        text: 'x',
        at: 0,
        status: 'queued'
      })
    ).toBe('Queued: goes in when it’s back at its prompt')
  })
})

describe('groupByBattalion', () => {
  it('puts teams under their battalion, loose teams last', () => {
    const t = (id: string, battalion?: string): Team =>
      ({
        id,
        battalion,
        mission: id,
        cwd: '/x',
        project: 'x',
        mode: 'auto',
        members: [],
        log: []
      }) as Team
    const groups = groupByBattalion(
      [t('a', 'Launch'), t('b'), t('c', 'Launch')],
      [{ name: 'Launch', objective: 'Ship' }]
    )
    expect(groups.map((g) => [g.name, g.objective, g.teams.map((x) => x.id)])).toEqual([
      ['Launch', 'Ship', ['a', 'c']],
      [undefined, undefined, ['b']]
    ])
  })
})

describe('isAskingInTab', () => {
  const m = {
    name: 'lieutenant',
    role: 'lieutenant' as const,
    ptyId: '1',
    pid: 7,
    alive: true,
    startedAt: 0
  }
  it('flags a member with no session long after it started', () => {
    expect(isAskingInTab(m, [], 20_000)).toBe(true)
  })
  it('stays quiet while it is starting, once it has a session, or after it ended', () => {
    expect(isAskingInTab(m, [], 5_000)).toBe(false)
    expect(isAskingInTab(m, [{ pid: 7 } as SessionView], 20_000)).toBe(false)
    expect(isAskingInTab({ ...m, alive: false }, [], 20_000)).toBe(false)
  })
})
