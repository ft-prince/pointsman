// The embedded console: real login shells in pseudo-terminals. Anything the renderer types goes to
// the shell as visible terminal input; nothing is ever run through a hidden shell.

import { mkdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename } from 'node:path'
import { spawn, type IPty } from 'node-pty'
import { isDemo } from './demo'
import { commanderDir, commanderPrompt } from './commander'
import { DEMO_ASSISTANT_TEXT } from './demo-live'
import type { AgentStart, PtyInfo, PtyKind, PtyRequest } from '../shared/types'

const DEFAULT_SHELL = '/bin/zsh'
const DEFAULT_COLS = 100
const DEFAULT_ROWS = 30
const AGENT_COMMAND = 'claude'
const ASSISTANT_NAME = 'Commander'

export type Send = (channel: string, ...args: unknown[]) => void

const ptys = new Map<string, { pty: IPty; info: PtyInfo }>()
let nextId = 1

const ensureDir = (path: string): string => {
  mkdirSync(path, { recursive: true })
  return path
}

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
    a.assistant && `--append-system-prompt ${shellQuote(commanderPrompt(commanderDir()))}`,
    !a.assistant && a.system && `--append-system-prompt ${shellQuote(a.system)}`,
    // a task starting with "-" would be read as a CLI option
    a.task?.trim() && shellQuote(a.task.trim().replace(/^-+\s*/, ''))
  ]
  return parts.filter(Boolean).join(' ')
}

/** Typed into a plain shell tab (a suggested command; Enter only when asked). */
const startupInput = (req: PtyRequest): string =>
  req.command ? req.command + (req.run ? '\r' : '') : ''

/**
 * How the tab's shell starts. An agent is handed to the shell as its command (`-l -i -c 'exec claude …'`), never
 * typed: typing raced the shell's startup (long team instructions lost their Enter and sat at a prompt). exec: when
 * the agent quits, the tab ends too, so nothing is ever typed into a bare shell by mistake.
 */
export const shellArgs = (req: PtyRequest): string[] =>
  req.agent ? ['-l', '-i', '-c', `exec ${agentCommand(req.agent)}`] : ['-l']

/**
 * The environment for a new tab: Pointsman's own, minus anything an agent host set (session ids, messaging sockets,
 * tokens, account details). Otherwise an agent started here thinks it's a child of whatever launched Pointsman and
 * never registers as its own session. The login shell re-reads the user's own config, so their settings come back.
 */
export function cleanEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined || /^(CLAUDE|ANTHROPIC_)/i.test(k)) continue
    out[k] = v
  }
  return out
}

const kindOf = (req: PtyRequest): PtyKind =>
  req.agent?.assistant ? 'assistant' : req.agent ? 'agent' : 'shell'

/** The dock tab whose shell is one of these processes (an agent's ancestors), if any. */
export const ptyForPids = (pids: number[]): string | undefined =>
  [...ptys.values()].find((p) => pids.includes(p.info.pid))?.info.id

export function createPty(req: PtyRequest, send: Send): PtyInfo {
  if (req.cwd && !isDirectory(req.cwd)) throw new Error(`That folder no longer exists: ${req.cwd}`)
  // the commander works from Pointsman's own folder (where its reports are): trusted once and remembered, unlike
  // the home folder, which the agent asks about again every session
  const cwd =
    req.cwd || (req.agent?.assistant && commanderDir() ? ensureDir(commanderDir()) : homedir())
  const id = String(nextId++)
  const pty = spawn(
    process.env.SHELL || DEFAULT_SHELL,
    isDemo && req.agent ? ['-l'] : shellArgs(req),
    {
      name: 'xterm-256color',
      cols: DEFAULT_COLS,
      rows: DEFAULT_ROWS,
      cwd,
      env: cleanEnv(process.env)
    }
  )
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
