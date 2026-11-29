// Every renderer → main call lands here. Arguments come from the renderer, so each one is
// validated before it reaches the filesystem, `gh`, or a PTY.

import { statSync } from 'node:fs'
import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { demoInventory, demoJourney, demoPlans, isDemo } from './demo'
import { focusSession, startAgent } from './focus'
import { installCommand, MAX_QUERY_LENGTH, search } from './github'
import { getJourney, getPlans } from './history'
import { createPty, killPty, listPtys, resizePty, writePty, type Send } from './pty'
import { inventory, rescan } from './toolbox'
import type { PtyRequest, RadarSnapshot, SearchKind } from '../shared/types'

const MAX_ID_LENGTH = 200
const MAX_PATH_LENGTH = 4096
const MAX_PTY_INPUT = 64 * 1024
const MAX_TASK_LENGTH = 8 * 1024
const MAX_TITLE_LENGTH = 200
const MAX_TERMINAL_SIZE = 10_000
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

function size(v: unknown, what: string): number {
  return Number.isInteger(v) && (v as number) > 0 && (v as number) <= MAX_TERMINAL_SIZE
    ? (v as number)
    : fail(what)
}

function ptyRequest(v: unknown): PtyRequest {
  if (v === undefined || v === null) return {}
  if (typeof v !== 'object') return fail('pty request')
  const r = v as Record<string, unknown>
  const agent = r.agent === undefined || r.agent === null ? undefined : r.agent
  if (agent !== undefined && typeof agent !== 'object') fail('agent')
  return {
    cwd: optStr(r.cwd, 'cwd', MAX_PATH_LENGTH),
    command: optStr(r.command, 'command', MAX_PTY_INPUT),
    run: r.run === true,
    agent: agent && {
      task: optStr((agent as Record<string, unknown>).task, 'task', MAX_TASK_LENGTH)
    },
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
    logged('toolbox.search', (k: unknown, q: unknown) => search(kind(k), query(q)))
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
      if (isDemo) return
      // the pid comes from our own snapshot, never from the renderer
      const session = getSnapshot()?.sessions.find((s) => s.sessionId === sessionId)
      if (!session) return fail('session (not running)')
      await focusSession(session.pid)
    })
  )
  ipcMain.handle(
    'sessions:startAgent',
    logged('sessions.startAgent', async (p: unknown) => {
      const cwd = str(p, 'path', MAX_PATH_LENGTH, 1)
      if (isDemo) return
      if (!isDirectory(cwd)) return fail('path (not a directory)')
      await startAgent(cwd)
    })
  )
}

export function registerIpc(
  getWindow: () => BrowserWindow | null,
  getSnapshot: () => RadarSnapshot | null
): void {
  registerSessions(getSnapshot)
  registerData()
  registerPty(getWindow)
  registerSystem(getWindow)
}
