// The embedded console: real login shells in pseudo-terminals. Anything the renderer types goes to
// the shell as visible terminal input; nothing is ever run through a hidden shell.

import { statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename } from 'node:path'
import { spawn, type IPty } from 'node-pty'
import type { PtyInfo, PtyRequest } from '../shared/types'

const DEFAULT_SHELL = '/bin/zsh'
const DEFAULT_COLS = 100
const DEFAULT_ROWS = 30
const AGENT_COMMAND = 'claude'

export type Send = (channel: string, ...args: unknown[]) => void

const ptys = new Map<string, { pty: IPty; info: PtyInfo }>()
let nextId = 1

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

/** Single-quote for a POSIX shell: ' → '\'' */
export const shellQuote = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`

function startupInput(req: PtyRequest): string {
  const command = req.command ? req.command + (req.run ? '\r' : '') : ''
  if (!req.agent) return command
  const task = req.agent.task?.trim()
  return command + (task ? `${AGENT_COMMAND} ${shellQuote(task)}\r` : `${AGENT_COMMAND}\r`)
}

export function createPty(req: PtyRequest, send: Send): PtyInfo {
  const cwd = req.cwd && isDirectory(req.cwd) ? req.cwd : homedir()
  const id = String(nextId++)
  const info: PtyInfo = { id, title: req.title || basename(cwd) || cwd, cwd }
  const pty = spawn(process.env.SHELL || DEFAULT_SHELL, ['-l'], {
    name: 'xterm-256color',
    cols: DEFAULT_COLS,
    rows: DEFAULT_ROWS,
    cwd,
    env: process.env
  })
  pty.onData((data) => send('pty:data', id, data))
  pty.onExit(({ exitCode }) => {
    ptys.delete(id)
    send('pty:exit', id, exitCode)
  })
  ptys.set(id, { pty, info })
  const input = startupInput(req)
  if (input) pty.write(input)
  return info
}

export function writePty(id: string, data: string): void {
  ptys.get(id)?.pty.write(data)
}

export function resizePty(id: string, cols: number, rows: number): void {
  try {
    ptys.get(id)?.pty.resize(cols, rows)
  } catch (err) {
    console.error(`pointsman: resize of pty ${id} failed:`, err)
  }
}

export function killPty(id: string): void {
  const entry = ptys.get(id)
  if (!entry) return
  ptys.delete(id)
  try {
    entry.pty.kill()
  } catch (err) {
    console.error(`pointsman: kill of pty ${id} failed:`, err)
  }
}

export function listPtys(): PtyInfo[] {
  return [...ptys.values()].map((p) => p.info)
}

export function killAllPtys(): void {
  ;[...ptys.keys()].forEach(killPty)
}
