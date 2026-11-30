// The board: cards worked by agents in dock tabs, and autopilots that file cards on a schedule. Saved as one JSON
// file in Pointsman's data folder (never ~/.claude). Moves are decided in board-rules.ts; this file does the I/O.

import { randomBytes } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import type {
  Autopilot,
  Card,
  NewAutopilot,
  NewCard,
  PtyInfo,
  PtyRequest,
  SessionView
} from '../shared/types'
import { CARD_COLUMNS } from '../shared/types'
import { cardPrompt, follow, isDue, titleFor } from './board-rules'
import { commanderDir } from './commander'
import { headCommit } from './git'

const SUBMIT_DELAY_MS = 150
/** done cards older than this are dropped, so the file doesn't grow forever */
const KEEP_DONE_MS = 30 * 24 * 60 * 60 * 1000

export interface BoardDeps {
  spawn: (req: PtyRequest) => PtyInfo
  write: (ptyId: string, data: string) => void
  kill: (ptyId: string) => void
  tabs: () => PtyInfo[]
  sessions: () => SessionView[]
}

interface Saved {
  cards: Card[]
  autopilots: Autopilot[]
}

let deps: BoardDeps | undefined
let state: Saved = { cards: [], autopilots: [] }

const file = (): string => join(commanderDir(), 'board.json')
const newId = (prefix: string): string =>
  `${prefix}${Date.now().toString(36)}${randomBytes(2).toString('hex')}`
const projectOf = (cwd: string): string => basename(cwd) || cwd

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** Our own file, but still read defensively: a broken entry is skipped, not trusted. */
function parseSaved(text: string): Saved {
  const raw: unknown = JSON.parse(text)
  if (!isObj(raw)) return { cards: [], autopilots: [] }
  const cards = (Array.isArray(raw.cards) ? raw.cards : []).filter(
    (c): c is Card =>
      isObj(c) &&
      typeof c.id === 'string' &&
      typeof c.task === 'string' &&
      typeof c.cwd === 'string' &&
      CARD_COLUMNS.includes(c.column as Card['column'])
  )
  const autopilots = (Array.isArray(raw.autopilots) ? raw.autopilots : []).filter(
    (a): a is Autopilot =>
      isObj(a) && typeof a.id === 'string' && typeof a.task === 'string' && typeof a.at === 'string'
  )
  return { cards, autopilots }
}

export function initBoard(d: BoardDeps): void {
  deps = d
  try {
    state = parseSaved(readFileSync(file(), 'utf8'))
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      // keep the broken file for recovery instead of overwriting it with an empty board
      console.error(
        'pointsman: board.json unreadable, kept as board.json.bak; starting empty:',
        err
      )
      renameSync(file(), `${file()}.bak`)
    }
  }
  // dock tabs don't survive a restart: a card that was running is now waiting for your review
  set({
    ...state,
    cards: state.cards.map((c) =>
      c.column === 'running'
        ? { ...c, column: 'review', note: 'Pointsman restarted', ptyId: undefined, pid: undefined }
        : c
    )
  })
}

const need = (): BoardDeps =>
  deps ??
  (() => {
    throw new Error('The board is not ready yet.')
  })()

/**
 * Replace the state and save it. Synchronous (a few KB, only on change): nothing is lost on a quick quit, and
 * writes can't overtake each other. Temp file + rename, so a crash can't half-write it.
 */
function set(next: Saved): void {
  state = next
  try {
    writeFileSync(`${file()}.tmp`, JSON.stringify(state, null, 1))
    renameSync(`${file()}.tmp`, file())
  } catch (err) {
    console.error('pointsman: saving the board failed:', err)
  }
}

const putCard = (card: Card): Card => {
  const others = state.cards.filter((c) => c.id !== card.id)
  set({ ...state, cards: [...others, card] })
  return card
}

const getCard = (id: string): Card =>
  state.cards.find((c) => c.id === id) ??
  (() => {
    throw new Error('That card is gone.')
  })()

export const listCards = (): Card[] => state.cards
export const listAutopilots = (): Autopilot[] => state.autopilots

export async function addCard(n: NewCard, start: boolean, autopilot?: string): Promise<Card> {
  const card = putCard({
    id: newId('c'),
    title: titleFor(n.title, n.task),
    task: n.task.trim(),
    cwd: n.cwd,
    project: projectOf(n.cwd),
    column: 'todo',
    model: n.model,
    effort: n.effort,
    createdAt: Date.now(),
    autopilot
  })
  return start ? startCard(card.id) : card
}

const mustBeTodo = (card: Card): Card => {
  if (card.column !== 'todo') throw new Error('Only a card in Todo can start.')
  return card
}

export async function startCard(id: string): Promise<Card> {
  const baseCommit = await headCommit(mustBeTodo(getCard(id)).cwd)
  // checked again after the await, then spawned and saved in one go: a double click or a Remove in between
  // can't start two agents or bring a removed card back
  const card = mustBeTodo(getCard(id))
  const info = need().spawn({
    cwd: card.cwd,
    title: `Card · ${card.title}`,
    agent: { task: cardPrompt(card), model: card.model, effort: card.effort, name: card.title }
  })
  return putCard({
    ...card,
    column: 'running',
    startedAt: Date.now(),
    turnAt: Date.now(),
    ptyId: info.id,
    pid: info.pid,
    wasBusy: false,
    baseCommit,
    note: undefined
  })
}

export function acceptCard(id: string): void {
  const card = getCard(id)
  if (card.column !== 'review') throw new Error('Only a card in Review can be accepted.')
  putCard({ ...card, column: 'done', finishedAt: Date.now() })
}

/** Your note goes to its agent: typed in when it's at its prompt, or it's resumed when its tab ended. */
export function sendBack(id: string, note: string): void {
  const card = getCard(id)
  if (card.column !== 'review') throw new Error('Only a card in Review can be sent back.')
  const d = need()
  const tab = card.ptyId ? d.tabs().find((t) => t.id === card.ptyId) : undefined
  if (/^[/!#]/.test(note))
    throw new Error('A note starting with / ! or # would be read as a command. Reword it.')
  const isIdle = (pid: number): boolean =>
    d.sessions().find((s) => s.pid === pid)?.status === 'idle'
  if (tab) {
    if (!isIdle(tab.pid))
      throw new Error('Its agent is busy or asking something. Open its tab first.')
    d.write(tab.id, note)
    // checked again before Enter: if it woke up meanwhile, Enter could answer a menu; the note waits in its prompt
    setTimeout(() => {
      if (isIdle(tab.pid)) d.write(tab.id, '\r')
      else console.error('pointsman: send back typed but not submitted: the agent got busy')
    }, SUBMIT_DELAY_MS)
    putCard({ ...card, column: 'running', wasBusy: false, turnAt: Date.now(), note: undefined })
    return
  }
  if (!card.sessionId)
    throw new Error('Its agent never started a session. Start a new card instead.')
  const info = d.spawn({
    cwd: card.cwd,
    title: `Card · ${card.title}`,
    agent: {
      resume: card.sessionId,
      task: note,
      name: card.title,
      model: card.model,
      effort: card.effort
    }
  })
  putCard({
    ...card,
    column: 'running',
    ptyId: info.id,
    pid: info.pid,
    wasBusy: false,
    turnAt: Date.now(),
    note: undefined
  })
}

/** End its agent; the next tick sees the tab gone and moves the card to Review. */
export function stopCard(id: string): void {
  const card = getCard(id)
  if (card.column === 'running' && card.ptyId) need().kill(card.ptyId)
}

export function removeCard(id: string): void {
  if (getCard(id).column === 'running') throw new Error('Stop it first.')
  set({ ...state, cards: state.cards.filter((c) => c.id !== id) })
}

export function addAutopilot(a: NewAutopilot): Autopilot {
  const pilot: Autopilot = {
    ...a,
    id: newId('a'),
    project: projectOf(a.cwd),
    enabled: true,
    createdAt: Date.now()
  }
  set({ ...state, autopilots: [...state.autopilots, pilot] })
  return pilot
}

const getPilot = (id: string): Autopilot =>
  state.autopilots.find((a) => a.id === id) ??
  (() => {
    throw new Error('That autopilot is gone.')
  })()

const putPilot = (a: Autopilot): void =>
  set({ ...state, autopilots: state.autopilots.map((x) => (x.id === a.id ? a : x)) })

/** Turning one back on doesn't fire a slot it missed while off: it counts from now. */
export const setAutopilotEnabled = (id: string, enabled: boolean): void => {
  const a = getPilot(id)
  putPilot({ ...a, enabled, enabledAt: enabled && !a.enabled ? Date.now() : a.enabledAt })
}

export const removeAutopilot = (id: string): void =>
  set({ ...state, autopilots: state.autopilots.filter((a) => a.id !== id) })

export async function runAutopilot(id: string): Promise<void> {
  const a = getPilot(id)
  putPilot({ ...a, lastRunAt: Date.now() })
  await addCard(
    { title: a.title, task: a.task, cwd: a.cwd, model: a.model, effort: a.effort },
    true,
    a.id
  )
}

/** Every 2 s: running cards follow their agents; due autopilots file and start their card. */
export async function tickBoard(now = Date.now()): Promise<void> {
  const d = deps
  if (!d) return
  const tabs = new Set(d.tabs().map((t) => t.id))
  const sessions = d.sessions()
  let changed = false
  const cards = state.cards
    .filter((c) => c.column !== 'done' || now - (c.finishedAt ?? now) < KEEP_DONE_MS)
    .map((c) => {
      const next = follow(
        c,
        sessions.find((s) => s.pid === c.pid),
        c.ptyId !== undefined && tabs.has(c.ptyId),
        now
      )
      if (JSON.stringify(next) !== JSON.stringify(c)) changed = true
      return next
    })
  if (changed || cards.length !== state.cards.length) set({ ...state, cards })
  for (const a of state.autopilots.filter((x) => isDue(x, new Date(now))))
    await runAutopilot(a.id).catch((err: unknown) =>
      console.error(`pointsman: autopilot ${a.title} failed:`, err)
    )
}
