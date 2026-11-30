import { describe, expect, it } from 'vitest'
import type { Team, TeamMessage } from '../shared/types'
import { decide, MAX_PER_MINUTE, memberPrompt, parseLine, rosterText, stamped } from './team-rules'

const team = (over: Partial<Team> = {}): Team => ({
  id: 'shop-1a2b',
  mission: 'Ship cursor pagination',
  cwd: '/code/shop',
  project: 'shop',
  mode: 'auto',
  members: [
    { name: 'lieutenant', role: 'lieutenant', ptyId: '1', pid: 10, alive: true },
    {
      name: 'soldier-1',
      role: 'soldier',
      ptyId: '2',
      pid: 11,
      parent: 'lieutenant',
      task: 'tests',
      alive: true
    }
  ],
  log: [],
  ...over
})
const msg = (over: Partial<TeamMessage> = {}): TeamMessage => ({
  id: 'm1',
  from: 'lieutenant',
  to: 'soldier-1',
  text: 'Write the tests',
  at: 1000,
  status: 'waiting',
  ...over
})

describe('parseLine', () => {
  it('accepts messages between members and from the commander', () => {
    expect(
      parseLine('{"from":"soldier-1","to":"lieutenant","text":"done"}', team(), 'x', 5)
    ).toMatchObject({
      from: 'soldier-1',
      to: 'lieutenant',
      text: 'done'
    })
    expect(
      parseLine('{"from":"commander","to":"lieutenant","text":"status?"}', team(), 'x', 5)?.from
    ).toBe('commander')
  })

  it('rejects strangers, unknown targets, self-messages and junk', () => {
    expect(
      parseLine('{"from":"intruder","to":"lieutenant","text":"hi"}', team(), 'x', 5)
    ).toBeUndefined()
    expect(
      parseLine('{"from":"lieutenant","to":"nobody","text":"hi"}', team(), 'x', 5)
    ).toBeUndefined()
    expect(
      parseLine('{"from":"lieutenant","to":"lieutenant","text":"hi"}', team(), 'x', 5)
    ).toBeUndefined()
    expect(parseLine('not json', team(), 'x', 5)).toBeUndefined()
  })

  it("lets lieutenants address another team's lieutenant, soldiers not", () => {
    expect(
      parseLine(
        '{"from":"lieutenant","to":"lieutenant@web-9c1d","text":"API ready"}',
        team(),
        'x',
        5
      )?.to
    ).toBe('lieutenant@web-9c1d')
    expect(
      parseLine('{"from":"soldier-1","to":"lieutenant@web-9c1d","text":"hi"}', team(), 'x', 5)
    ).toBeUndefined()
  })

  it('lets only the lieutenant ask for a soldier', () => {
    expect(parseLine('{"from":"lieutenant","spawn":"write docs"}', team(), 'x', 5)?.spawn).toBe(
      'write docs'
    )
    expect(parseLine('{"from":"soldier-1","spawn":"write docs"}', team(), 'x', 5)).toBeUndefined()
  })
})

describe('decide', () => {
  it('delivers in auto mode and waits for the user in ask mode', () => {
    expect(decide(msg(), team(), 1000).status).toBe('delivered')
    expect(decide(msg(), team({ mode: 'ask' }), 1000).status).toBe('waiting')
  })

  it('holds loops, floods, messages to ended agents and a fifth soldier', () => {
    expect(
      decide(msg(), team({ log: [msg({ status: 'delivered', at: 900 })] }), 1000).note
    ).toMatch(/loop/)
    const flood = Array.from({ length: MAX_PER_MINUTE }, (_, i) =>
      msg({ id: `f${i}`, text: `t${i}`, status: 'delivered' })
    )
    expect(decide(msg({ text: 'new' }), team({ log: flood }), 1000).note).toMatch(/a minute/)
    const ended = team({ members: [team().members[0], { ...team().members[1], alive: false }] })
    expect(decide(msg(), ended, 1000).note).toMatch(/ended/)
    const full = team({
      members: [
        team().members[0],
        ...[1, 2, 3, 4].map((n) => ({ ...team().members[1], name: `soldier-${n}` }))
      ]
    })
    expect(decide(msg({ spawn: 'more', to: 'team' }), full, 1000).note).toMatch(/4 soldiers/)
  })
})

describe('words the agents see', () => {
  it('stamps every delivered message with its sender', () => {
    expect(stamped(msg(), 'lieutenant')).toBe(
      '[Message from lieutenant (lieutenant) via Pointsman] Write the tests'
    )
  })

  it('gives each member its roster, inbox and duties', () => {
    const p = memberPrompt(team(), 'lieutenant', 'lieutenant', {
      roster: '/r.md',
      inbox: '/i.jsonl'
    })
    expect(p).toContain('/r.md')
    expect(p).toContain('/i.jsonl')
    expect(p).toContain('"spawn"')
    expect(rosterText(team(), { 'soldier-1': 'working' })).toContain(
      '- soldier-1 (soldier, reports to lieutenant): working — task: tests'
    )
  })
})
