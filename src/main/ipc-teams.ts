// IPC for teams (a lieutenant and its soldiers in dock tabs) and the shared tab plumbing teams and the board use.
// Every argument is checked before it reaches a pty.

import { BrowserWindow, ipcMain } from 'electron'
import { confirm, logged } from './ipc-util'
import {
  MAX_ID_LENGTH,
  MAX_PATH_LENGTH,
  MAX_TASK_LENGTH,
  agentStart,
  fail,
  isDirectory,
  oneLine,
  optStr,
  str,
  teamMode
} from './ipc-validate'
import { createPty, killPty, listPtys, writePty, type Send } from './pty'
import {
  addSoldier,
  approve,
  createTeam,
  dismiss,
  initTeams,
  setMode,
  stopTeam,
  type TeamDeps
} from './teams'
import type { Battalion, RadarSnapshot } from '../shared/types'

const MAX_MISSION_LENGTH = 4000
const MAX_BATTALION_NAME = 60
const MAX_OBJECTIVE = 300

function battalion(v: unknown): Battalion | undefined {
  if (v === undefined || v === null) return undefined
  if (typeof v !== 'object') return fail('battalion')
  const b = v as Record<string, unknown>
  const name = oneLine(str(b.name, 'battalion name', MAX_BATTALION_NAME, 1))?.trim()
  if (!name) return fail('battalion name (empty)')
  return {
    name,
    objective: oneLine(optStr(b.objective, 'objective', MAX_OBJECTIVE))?.trim() || undefined
  }
}

/** What teams and the board need to run agents in dock tabs (main-started tabs are announced to the dock). */
export const tabDeps = (getSnapshot: () => RadarSnapshot | null, send: Send): TeamDeps => ({
  spawn: (req) => {
    const info = createPty(req, send)
    send('pty:created', info)
    return info
  },
  write: writePty,
  kill: killPty,
  tabs: listPtys,
  sessions: () => getSnapshot()?.sessions ?? []
})

export function registerTeams(
  getWindow: () => BrowserWindow | null,
  getSnapshot: () => RadarSnapshot | null,
  send: Send
): void {
  initTeams(tabDeps(getSnapshot, send))
  const teamId = (v: unknown): string => str(v, 'team id', MAX_ID_LENGTH, 1)
  ipcMain.handle(
    'teams:create',
    logged('teams.create', async (c: unknown, m: unknown, st: unknown, b: unknown) => {
      const cwd = str(c, 'path', MAX_PATH_LENGTH, 1)
      if (!isDirectory(cwd)) return fail('path (not a directory)')
      const mission = oneLine(str(m, 'mission', MAX_MISSION_LENGTH, 1))?.trim()
      if (!mission) return fail('mission (empty)')
      const start = agentStart(st) ?? {}
      return createTeam(cwd, mission, { model: start.model, effort: start.effort }, battalion(b))
    })
  )
  ipcMain.handle(
    'teams:addSoldier',
    logged('teams.addSoldier', (t: unknown, task: unknown) =>
      addSoldier(teamId(t), oneLine(optStr(task, 'task', MAX_TASK_LENGTH)))
    )
  )
  ipcMain.handle(
    'teams:setMode',
    logged('teams.setMode', (t: unknown, m: unknown) => setMode(teamId(t), teamMode(m)))
  )
  ipcMain.handle(
    'teams:approve',
    logged('teams.approve', (t: unknown, id: unknown) =>
      approve(teamId(t), str(id, 'message id', MAX_ID_LENGTH, 1))
    )
  )
  ipcMain.handle(
    'teams:dismiss',
    logged('teams.dismiss', (t: unknown, id: unknown) =>
      dismiss(teamId(t), str(id, 'message id', MAX_ID_LENGTH, 1))
    )
  )
  ipcMain.handle(
    'teams:stop',
    logged('teams.stop', async (t: unknown) => {
      const id = teamId(t)
      const yes = await confirm(
        getWindow,
        'Stop this team?',
        'Every agent in it ends now. Their work so far is saved; each can be resumed later.',
        'Stop team'
      )
      if (!yes) return { stopped: false }
      stopTeam(id)
      return { stopped: true }
    })
  )
}
