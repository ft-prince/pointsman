// Every renderer → main call lands here. Arguments come from the renderer, so each one is
// validated before it reaches the filesystem, `gh`, or a PTY.

import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { demoInventory, demoJourney, demoPlans, isDemo } from './demo'
import { DEMO_PORTS, DEMO_RECENT } from './demo-live'
import { focusSession, sendToSession } from './focus'
import {
  MAX_ID_LENGTH,
  MAX_PATH_LENGTH,
  MAX_PTY_INPUT,
  MAX_TRENDING_DAYS,
  MAX_ORDER_LENGTH,
  MAX_PID,
  GOOGLE_SEARCH,
  fail,
  str,
  kind,
  query,
  oneLine,
  repoFilter,
  topic,
  size,
  ptyRequest,
  isDirectory
} from './ipc-validate'
import { installCommand, search, trending } from './github'
import { isStoppable, listPorts } from './ports'
import { listRecent } from './recent'
import { dropProposal } from './commander'
import { getJourney, getPlans } from './history'
import { registerBoard } from './ipc-board'
import { registerTeams, tabDeps } from './ipc-teams'
import { confirm, logged } from './ipc-util'
import { createPty, killPty, listPtys, ptyForPids, resizePty, writePty, type Send } from './pty'
import { inventory, rescan } from './toolbox'
import type { RadarSnapshot } from '../shared/types'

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

function registerPty(send: Send): void {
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
      // its Enter could pick "Yes" on a permission menu: only type when it's idle at its prompt
      if (session.status !== 'idle')
        throw new Error(
          `${session.name} is busy or asking you something. Go to it, or send this when it's back at its prompt.`
        )
      return sendToSession(session.pid, text, ptyForPids, writePty)
    })
  )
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
  const send: Send = (channel, ...args) => {
    const win = getWindow()
    if (win && !win.isDestroyed()) win.webContents.send(channel, ...args)
  }
  registerPty(send)
  registerTeams(getWindow, getSnapshot, send)
  registerBoard(tabDeps(getSnapshot, send))
  registerSystem(getWindow)
}
