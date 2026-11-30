// IPC for the board, autopilots and run logs. Every argument is checked (ipc-validate.ts) before it reaches git,
// a pty or the board file.

import { ipcMain } from 'electron'
import { isDemo } from './demo'
import { logged } from './ipc-util'
import {
  acceptCard,
  addAutopilot,
  addCard,
  initBoard,
  listCards,
  removeAutopilot,
  removeCard,
  runAutopilot,
  sendBack,
  setAutopilotEnabled,
  startCard,
  stopCard
} from './board'
import { diffSince } from './git'
import { cardNote, MAX_ID_LENGTH, newAutopilot, newCard, sessionUuid, str } from './ipc-validate'
import { runLog } from './runlog'
import type { BoardDeps } from './board'

type Handler = (...args: unknown[]) => unknown

const handle = (channel: string, fn: Handler): void => ipcMain.handle(channel, logged(channel, fn))

const id = (v: unknown): string => str(v, 'id', MAX_ID_LENGTH, 1)

export function registerBoard(deps: BoardDeps): void {
  initBoard(deps)
  handle('board:add', (c, start) => addCard(newCard(c), start === true))
  handle('board:start', async (c) => void (await startCard(id(c))))
  handle('board:accept', (c) => acceptCard(id(c)))
  handle('board:sendBack', (c, n) => sendBack(id(c), cardNote(n)))
  handle('board:stop', (c) => stopCard(id(c)))
  handle('board:remove', (c) => removeCard(id(c)))
  handle('board:diff', (c) => {
    // the folder and commit come from our own card, never from the renderer
    const card = listCards().find((x) => x.id === id(c))
    if (!card?.baseCommit) return null
    if (card.worktree) return diffSince(card.worktree, card.baseCommit)
    return diffSince(card.cwd, card.baseCommit, card.branch)
  })
  handle('autopilots:add', (a) => addAutopilot(newAutopilot(a)))
  handle('autopilots:setEnabled', (a, on) => setAutopilotEnabled(id(a), on === true))
  handle('autopilots:remove', (a) => removeAutopilot(id(a)))
  handle('autopilots:runNow', (a) => runAutopilot(id(a)))
  handle('log:get', (s) => (isDemo ? [] : runLog(sessionUuid(s))))
}
