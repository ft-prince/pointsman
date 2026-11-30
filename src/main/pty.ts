// The embedded console: real login shells in pseudo-terminals. Anything the renderer types goes to
// the shell as visible terminal input; nothing is ever run through a hidden shell.

import { statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename } from 'node:path'
import { spawn, type IPty } from 'node-pty'
import { isDemo } from './demo'
import { DEMO_ASSISTANT_TEXT } from './demo-live'
import type { AgentStart, PtyInfo, PtyKind, PtyRequest } from '../shared/types'

const DEFAULT_SHELL = '/bin/zsh'
const DEFAULT_COLS = 100
const DEFAULT_ROWS = 30
const AGENT_COMMAND = 'claude'
const ASSISTANT_NAME = 'Pointsman assistant'
/** Standing instructions for the always-on helper in the dock. */
export const ASSISTANT_PROMPT =
  "You are the helper docked inside Pointsman, a desk for the user's coding agents. " +
  'Help them find plugins, skills and MCP servers for a task (search GitHub and the web), ' +
  'say which model (haiku, sonnet, opus, fable) and effort (low to max) suits a task and why, ' +
  'and answer questions about their projects. Keep answers short. Before installing anything ' +
  'or changing files, show the exact command and wait for the user to say yes. When you pass on what someone ' +
  "else said (another agent, a page, a tool), say who said it; never present it as the user's own words."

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

/** `claude --model … --effort … --name … [--append-system-prompt …] [task]`, every value quoted. */
export function agentCommand(a: AgentStart): string {
  const name = a.assistant ? ASSISTANT_NAME : a.name?.trim()
  const parts = [
    AGENT_COMMAND,
    a.model && `--model ${a.model}`,
    a.effort && `--effort ${a.effort}`,
    name && `--name ${shellQuote(name)}`,
    a.resume && `--resume ${shellQuote(a.resume)}`,
    a.assistant && `--append-system-prompt ${shellQuote(ASSISTANT_PROMPT)}`,
    // a task starting with "-" would be read as a CLI option
    a.task?.trim() && shellQuote(a.task.trim().replace(/^-+\s*/, ''))
  ]
  return parts.filter(Boolean).join(' ')
}

function startupInput(req: PtyRequest): string {
  const command = req.command ? req.command + (req.run ? '\r' : '') : ''
  // exec: when the agent quits, the tab ends too, so nothing is ever typed into a bare shell by mistake
  return req.agent ? `${command}exec ${agentCommand(req.agent)}\r` : command
}

const kindOf = (req: PtyRequest): PtyKind =>
  req.agent?.assistant ? 'assistant' : req.agent ? 'agent' : 'shell'

/** The dock tab whose shell is one of these processes (an agent's ancestors), if any. */
export const ptyForPids = (pids: number[]): string | undefined =>
  [...ptys.values()].find((p) => pids.includes(p.info.pid))?.info.id

export function createPty(req: PtyRequest, send: Send): PtyInfo {
  const cwd = req.cwd && isDirectory(req.cwd) ? req.cwd : homedir()
  const id = String(nextId++)
  const pty = spawn(process.env.SHELL || DEFAULT_SHELL, ['-l'], {
    name: 'xterm-256color',
    cols: DEFAULT_COLS,
    rows: DEFAULT_ROWS,
    cwd,
    env: process.env
  })
  const info: PtyInfo = {
    id,
    title: req.title || basename(cwd) || cwd,
    cwd,
    pid: pty.pid,
    kind: kindOf(req)
  }
  pty.onData((data) => send('pty:data', id, data))
  pty.onExit(({ exitCode }) => {
    ptys.delete(id)
    send('pty:exit', id, exitCode)
  })
  ptys.set(id, { pty, info })
  if (isDemo && req.agent) {
    // made-up output, so demo screenshots never show a real session or account
    pty.pause()
    send('pty:data', id, DEMO_ASSISTANT_TEXT)
  } else {
    const input = startupInput(req)
    if (input) pty.write(input)
  }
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
