// Every renderer → main call lands here. Arguments come from the renderer, so each one is
// validated before it reaches the filesystem, `gh`, or a PTY.

import { statSync } from 'node:fs'
import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { demoInventory, demoJourney, demoPlans, isDemo } from './demo'
import { DEMO_PORTS, DEMO_RECENT } from './demo-live'
import { focusSession, sendToSession } from './focus'
import { installCommand, MAX_QUERY_LENGTH, search, trending } from './github'
import { isStoppable, listPorts } from './ports'
import { listRecent } from './recent'
import { dropProposal } from './commander'
import { getJourney, getPlans } from './history'
import { createPty, killPty, listPtys, ptyForPids, resizePty, writePty, type Send } from './pty'
import { inventory, rescan } from './toolbox'
import {
  EFFORTS,
  MODEL_ALIASES,
  REPO_LANGUAGES,
  REPO_SORTS,
  TRENDING_TOPICS,
  type AgentStart,
  type PtyRequest,
  type RepoFilter,
  type RadarSnapshot,
  type SearchKind,
  type TrendingTopic
} from '../shared/types'

const MAX_ID_LENGTH = 200
const MAX_PATH_LENGTH = 4096
const MAX_PTY_INPUT = 64 * 1024
const MAX_TASK_LENGTH = 8 * 1024
const MAX_TITLE_LENGTH = 200
const MAX_TERMINAL_SIZE = 10_000
const MAX_TRENDING_DAYS = 90
const MAX_ORDER_LENGTH = 2000
const MAX_MIN_STARS = 1_000_000
const MAX_PID = 99_999_999
const GOOGLE_SEARCH = 'https://www.google.com/search?q='
const SEARCH_KINDS: readonly SearchKind[] = ['skill', 'plugin', 'mcp']

const fail = (what: string): never => {
  throw new Error(`pointsman: invalid ${what}`)
}

function str(v: unknown, what: string, max: number, min = 0): string {
  if (typeof v !== 'string' || v.length < min || v.length > max) return fail(what)
  return v
}

const optStr = (v: unknown, what: string, max: number): string | undefined =>
  v === undefined || v === null ? undefined : str(v, what, max)

function kind(v: unknown): SearchKind {
  return SEARCH_KINDS.find((k) => k === v) ?? fail('search kind')
}

function query(v: unknown): string {
  const q = str(v, 'query', MAX_QUERY_LENGTH * 2).trim()
  return q.length >= 1 && q.length <= MAX_QUERY_LENGTH ? q : fail('query')
}

/** `v` must be one of `allowed` (or absent). */
function oneOf<T extends string>(v: unknown, allowed: readonly T[], what: string): T | undefined {
  if (v === undefined || v === null) return undefined
  return allowed.find((a) => a === v) ?? fail(what)
}

/** Typed into a shell's line editor: tabs, newlines and escapes would act as keys, so they become spaces. */
const oneLine = (v: string | undefined): string | undefined =>
  v && [...v].map((c) => (c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f ? ' ' : c)).join('')

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const sessionUuid = (v: unknown): string =>
  typeof v === 'string' && UUID.test(v) ? v : fail('session id to resume')

function agentStart(v: unknown): AgentStart | undefined {
  if (v === undefined || v === null) return undefined
  if (typeof v !== 'object') return fail('agent')
  const a = v as Record<string, unknown>
  return {
    task: oneLine(optStr(a.task, 'task', MAX_TASK_LENGTH)),
    model: oneOf(a.model, MODEL_ALIASES, 'model'),
    effort: oneOf(a.effort, EFFORTS, 'effort'),
    name: oneLine(optStr(a.name, 'name', MAX_TITLE_LENGTH)),
    resume: a.resume === undefined || a.resume === null ? undefined : sessionUuid(a.resume),
    assistant: a.assistant === true
  }
}

function repoFilter(v: unknown): RepoFilter | undefined {
  if (v === undefined || v === null) return undefined
  if (typeof v !== 'object') return fail('filter')
  const f = v as Record<string, unknown>
  const minStars = f.minStars ?? 0
  if (
    !Number.isInteger(minStars) ||
    (minStars as number) < 0 ||
    (minStars as number) > MAX_MIN_STARS
  )
    return fail('minimum stars')
  return {
    sort: oneOf(f.sort, REPO_SORTS, 'sort') ?? 'stars',
    minStars: minStars as number,
    language: oneOf(f.language, REPO_LANGUAGES, 'language')
  }
}

function topic(v: unknown): TrendingTopic {
  return oneOf(v, TRENDING_TOPICS, 'topic') ?? fail('topic')
}

function size(v: unknown, what: string): number {
  return Number.isInteger(v) && (v as number) > 0 && (v as number) <= MAX_TERMINAL_SIZE
    ? (v as number)
    : fail(what)
}

function ptyRequest(v: unknown): PtyRequest {
  if (v === undefined || v === null) return {}
  if (typeof v !== 'object') return fail('pty request')
  const r = v as Record<string, unknown>
  return {
    cwd: optStr(r.cwd, 'cwd', MAX_PATH_LENGTH),
    command: optStr(r.command, 'command', MAX_PTY_INPUT),
    run: r.run === true,
    agent: agentStart(r.agent),
    title: optStr(r.title, 'title', MAX_TITLE_LENGTH)
  }
}

const isDirectory = (p: string): boolean => {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}

/** Log with context, then rethrow so the renderer's promise rejects. */
function logged<A extends unknown[], R>(name: string, fn: (...args: A) => Promise<R> | R) {
  return async (_e: unknown, ...args: A): Promise<R> => {
    try {
      return await fn(...args)
    } catch (err) {
      console.error(`pointsman: ${name} failed:`, err)
      throw err
    }
  }
}

function registerData(): void {
  ipcMain.handle(
    'journey:get',
    logged('journey.get', (id: unknown) => {
      const sessionId = str(id, 'session id', MAX_ID_LENGTH, 1)
      return isDemo ? demoJourney(sessionId) : getJourney(sessionId)
    })
  )
  ipcMain.handle(
    'plans:get',
    logged('plans.get', () => (isDemo ? demoPlans() : getPlans()))
  )
  ipcMain.handle(
    'toolbox:inventory',
    logged('toolbox.inventory', () => (isDemo ? demoInventory() : inventory()))
  )
  ipcMain.handle(
    'toolbox:rescan',
    logged('toolbox.rescan', () => (isDemo ? demoInventory() : rescan()))
  )
  ipcMain.handle(
    'toolbox:search',
    logged('toolbox.search', (k: unknown, q: unknown, f: unknown) =>
      search(kind(k), query(q), repoFilter(f))
    )
  )
  ipcMain.handle(
    'toolbox:installCommand',
    logged('toolbox.installCommand', (k: unknown, name: unknown) =>
      installCommand(kind(k), str(name, 'repo name', MAX_ID_LENGTH, 1))
    )
  )
}

function registerPty(getWindow: () => BrowserWindow | null): void {
  const send: Send = (channel, ...args) => {
    const win = getWindow()
    if (win && !win.isDestroyed()) win.webContents.send(channel, ...args)
  }
  ipcMain.handle(
    'pty:create',
    logged('pty.create', (req: unknown) => createPty(ptyRequest(req), send))
  )
  ipcMain.handle(
    'pty:list',
    logged('pty.list', () => listPtys())
  )
  // fire-and-forget channels: log bad input instead of throwing into the void
  ipcMain.on('pty:write', (_e, id: unknown, data: unknown) => {
    try {
      writePty(str(id, 'pty id', MAX_ID_LENGTH, 1), str(data, 'pty input', MAX_PTY_INPUT))
    } catch (err) {
      console.error('pointsman: pty.write rejected:', err)
    }
  })
  ipcMain.on('pty:resize', (_e, id: unknown, cols: unknown, rows: unknown) => {
    try {
      resizePty(str(id, 'pty id', MAX_ID_LENGTH, 1), size(cols, 'cols'), size(rows, 'rows'))
    } catch (err) {
      console.error('pointsman: pty.resize rejected:', err)
    }
  })
  ipcMain.on('pty:kill', (_e, id: unknown) => {
    try {
      killPty(str(id, 'pty id', MAX_ID_LENGTH, 1))
    } catch (err) {
      console.error('pointsman: pty.kill rejected:', err)
    }
  })
}

function registerSystem(getWindow: () => BrowserWindow | null): void {
  ipcMain.handle(
    'system:openPath',
    logged('system.openPath', async (p: unknown) => {
      const path = str(p, 'path', MAX_PATH_LENGTH, 1)
      if (!isDirectory(path)) return fail('path (not a directory)')
      const error = await shell.openPath(path)
      if (error) throw new Error(error)
    })
  )
  ipcMain.handle(
    'system:pickFolder',
    logged('system.pickFolder', async () => {
      const win = getWindow()
      const options = { properties: ['openDirectory' as const] }
      const result = win
        ? await dialog.showOpenDialog(win, options)
        : await dialog.showOpenDialog(options)
      return result.canceled ? null : (result.filePaths[0] ?? null)
    })
  )
}

function registerSessions(getSnapshot: () => RadarSnapshot | null): void {
  ipcMain.handle(
    'sessions:focus',
    logged('sessions.focus', async (id: unknown) => {
      const sessionId = str(id, 'session id', MAX_ID_LENGTH, 1)
      if (isDemo) return {}
      // the pid comes from our own snapshot, never from the renderer
      const session = getSnapshot()?.sessions.find((s) => s.sessionId === sessionId)
      if (!session) return fail('session (not running)')
      return focusSession(session.pid, ptyForPids)
    })
  )
  ipcMain.handle(
    'sessions:send',
    logged('sessions.send', async (id: unknown, t: unknown) => {
      const sessionId = str(id, 'session id', MAX_ID_LENGTH, 1)
      const text = oneLine(str(t, 'order', MAX_ORDER_LENGTH, 1))?.trim()
      if (!text) return fail('order (empty)')
      if (isDemo) return { via: 'dock' as const }
      const session = getSnapshot()?.sessions.find((s) => s.sessionId === sessionId)
      if (!session) return fail('session (not running)')
      return sendToSession(session.pid, text, ptyForPids, writePty)
    })
  )
}

/** A native "are you sure" sheet; true only when the user picks the action. */
async function confirm(
  getWindow: () => BrowserWindow | null,
  message: string,
  detail: string,
  action: string
): Promise<boolean> {
  const options = {
    type: 'warning' as const,
    message,
    detail,
    buttons: [action, 'Cancel'],
    defaultId: 1,
    cancelId: 1
  }
  const win = getWindow()
  const { response } = win
    ? await dialog.showMessageBox(win, options)
    : await dialog.showMessageBox(options)
  return response === 0
}

/** SIGTERM: the program can save and exit cleanly. */
function terminate(pid: number): void {
  try {
    process.kill(pid, 'SIGTERM')
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ESRCH') throw err // already gone is fine
  }
}

function registerStops(
  getWindow: () => BrowserWindow | null,
  getSnapshot: () => RadarSnapshot | null
): void {
  ipcMain.handle(
    'sessions:end',
    logged('sessions.end', async (id: unknown) => {
      const sessionId = str(id, 'session id', MAX_ID_LENGTH, 1)
      const session = getSnapshot()?.sessions.find((s) => s.sessionId === sessionId)
      if (!session) return fail('session (not running)')
      if (session.source === 'desktop')
        throw new Error('The desktop app manages its own agents. Use Go to close it there.')
      const yes = await confirm(
        getWindow,
        `End “${session.name}”?`,
        'It stops right away. Its work so far is saved; pick it up later with claude --resume.',
        'End agent'
      )
      if (!yes) return { ended: false }
      if (!isDemo) terminate(session.pid)
      return { ended: true }
    })
  )
  ipcMain.handle(
    'commander:dismiss',
    logged('commander.dismiss', async (id: unknown) => {
      const proposal = str(id, 'proposal id', MAX_ID_LENGTH, 1)
      const snap = getSnapshot()
      if (!isDemo && snap) await dropProposal(proposal, snap)
    })
  )
  ipcMain.handle(
    'recent:list',
    logged('recent.list', () =>
      isDemo
        ? DEMO_RECENT(Date.now())
        : listRecent(new Set((getSnapshot()?.sessions ?? []).map((s) => s.sessionId)))
    )
  )
  ipcMain.handle(
    'ports:list',
    logged('ports.list', () => (isDemo ? DEMO_PORTS : listPorts(getSnapshot()?.sessions ?? [])))
  )
  ipcMain.handle(
    'ports:stop',
    logged('ports.stop', async (p: unknown) => {
      const pid =
        Number.isInteger(p) && (p as number) > 1 && (p as number) <= MAX_PID
          ? (p as number)
          : fail('pid')
      // only a program we just listed as holding a port, never an arbitrary pid from the renderer
      const ports = await listPorts(getSnapshot()?.sessions ?? [])
      if (!isStoppable(pid, ports)) return fail('pid (not holding a port)')
      const held = ports.filter((x) => x.pid === pid)
      const yes = await confirm(
        getWindow,
        `Stop ${held[0].process} on ${held.map((x) => `:${x.port}`).join(', ')}?`,
        `${held[0].command}${held[0].cwd ? `\nin ${held[0].cwd}` : ''}`,
        'Stop'
      )
      if (!yes) return { stopped: false }
      terminate(pid)
      return { stopped: true }
    })
  )
}

function registerDiscover(): void {
  ipcMain.handle(
    'discover:trending',
    logged('discover.trending', (t: unknown, d: unknown, f: unknown) => {
      // 0 = any time
      const days =
        Number.isInteger(d) && (d as number) >= 0
          ? Math.min(d as number, MAX_TRENDING_DAYS)
          : fail('days')
      return trending(topic(t), days, repoFilter(f))
    })
  )
  ipcMain.handle(
    'discover:webSearch',
    logged('discover.webSearch', (q: unknown) =>
      shell.openExternal(GOOGLE_SEARCH + encodeURIComponent(query(q)))
    )
  )
}

export function registerIpc(
  getWindow: () => BrowserWindow | null,
  getSnapshot: () => RadarSnapshot | null
): void {
  registerSessions(getSnapshot)
  registerStops(getWindow, getSnapshot)
  registerDiscover()
  registerData()
  registerPty(getWindow)
  registerSystem(getWindow)
}
