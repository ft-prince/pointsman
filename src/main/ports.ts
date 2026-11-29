// Ports: which programs listen on TCP on this Mac, the folder they run in, and the agent session that
// started them (when one of their parent processes is a live session). macOS only (lsof, ps).

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { PortInfo } from '../shared/types'
import { ancestry } from './focus'

const run = promisify(execFile)
const LSOF_TIMEOUT_MS = 5000
const LOOKUP_TIMEOUT_MS = 3000
const DETAILS_TTL_MS = 30_000
const MAX_COMMAND = 160

export interface Listener {
  pid: number
  process: string
  address: string
  port: number
}

interface Session {
  sessionId: string
  name: string
  pid: number
}

type Details = Pick<PortInfo, 'command' | 'cwd' | 'agent'>

/** IPv6 addresses come bracketed ("[::1]"); "*" and IPv4 read better, so they win a tie. */
const isIpv6 = (address: string): boolean => address.startsWith('[')

/** "127.0.0.1:5173", "*:3000", "[::1]:5173" → address and port. */
function splitName(name: string): { address: string; port: number } | undefined {
  const i = name.lastIndexOf(':')
  if (i <= 0) return undefined
  const port = Number(name.slice(i + 1))
  if (!Number.isInteger(port) || port <= 0) return undefined
  return { address: name.slice(0, i), port }
}

/**
 * Output of `lsof -nP -iTCP -sTCP:LISTEN -F pcn`: a `p<pid>` line starts each process, `c<command>` names it,
 * then `f<fd>` / `n<addr:port>` pairs follow. One row per pid and port, sorted by port.
 */
export function parseLsof(output: string): Listener[] {
  const byKey = new Map<string, Listener>()
  let pid = 0
  let process = ''
  for (const line of output.split('\n')) {
    const tag = line[0]
    const value = line.slice(1).trim()
    if (tag === 'p') {
      pid = Number(value)
      process = ''
    } else if (tag === 'c') {
      process = value
    } else if (tag === 'n' && pid > 0) {
      const split = splitName(value)
      if (!split) continue
      const key = `${pid}:${split.port}`
      const seen = byKey.get(key)
      if (!seen || (isIpv6(seen.address) && !isIpv6(split.address))) {
        byKey.set(key, { pid, process, ...split })
      }
    }
  }
  return [...byKey.values()].sort((a, b) => a.port - b.port || a.pid - b.pid)
}

/** Only a program that is on the list, and never launchd or Pointsman itself. */
export function isStoppable(pid: number, ports: PortInfo[]): boolean {
  return pid > 1 && pid !== process.pid && ports.some((p) => p.pid === pid)
}

const shorten = (text: string): string =>
  text.length > MAX_COMMAND ? `${text.slice(0, MAX_COMMAND - 1)}…` : text

async function commandOf(pid: number): Promise<string | undefined> {
  const { stdout } = await run('ps', ['-o', 'command=', '-p', String(pid)], {
    timeout: LOOKUP_TIMEOUT_MS
  })
  const command = stdout.trim()
  return command ? shorten(command) : undefined
}

async function cwdOf(pid: number): Promise<string | undefined> {
  const { stdout } = await run('lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'], {
    timeout: LOOKUP_TIMEOUT_MS
  })
  const line = stdout.split('\n').find((l) => l.startsWith('n'))
  return line ? line.slice(1) : undefined
}

async function agentOf(pid: number, sessions: Session[]): Promise<PortInfo['agent']> {
  if (sessions.length === 0) return undefined
  const { pids } = await ancestry(pid)
  const session = sessions.find((s) => pids.includes(s.pid))
  return session ? { sessionId: session.sessionId, name: session.name } : undefined
}

/** A failed lookup leaves its field out instead of failing the whole list. */
const settled = <T>(result: PromiseSettledResult<T>): T | undefined =>
  result.status === 'fulfilled' ? result.value : undefined

async function lookUp(pid: number, sessions: Session[]): Promise<Details> {
  const results = await Promise.allSettled([commandOf(pid), cwdOf(pid), agentOf(pid, sessions)])
  const [command, cwd, agent] = [settled(results[0]), settled(results[1]), settled(results[2])]
  return { command: command ?? '', ...(cwd ? { cwd } : {}), ...(agent ? { agent } : {}) }
}

// per-pid details are stable for a while; a 10 s poll should not re-walk every process tree
const cache = new Map<number, { at: number; details: Details }>()

async function detailsOf(pid: number, sessions: Session[], now: number): Promise<Details> {
  const hit = cache.get(pid)
  if (hit && now - hit.at < DETAILS_TTL_MS) return hit.details
  const details = await lookUp(pid, sessions)
  cache.set(pid, { at: now, details })
  return details
}

async function listListeners(): Promise<Listener[]> {
  try {
    const { stdout } = await run('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-F', 'pcn'], {
      timeout: LSOF_TIMEOUT_MS
    })
    return parseLsof(stdout)
  } catch (err) {
    // lsof exits 1 with no output when nothing listens
    const code = (err as { code?: unknown }).code
    const stdout = (err as { stdout?: unknown }).stdout
    if (code === 1 && !stdout) return []
    console.error('pointsman: listing ports failed:', err)
    throw new Error("Couldn't list ports.", { cause: err })
  }
}

/** Listening TCP ports with the program, folder and agent behind each. */
export async function listPorts(sessions: Session[]): Promise<PortInfo[]> {
  const listeners = await listListeners()
  const now = Date.now()
  const pids = [...new Set(listeners.map((l) => l.pid))]
  for (const pid of cache.keys()) if (!pids.includes(pid)) cache.delete(pid)
  const details = new Map(
    await Promise.all(pids.map(async (pid) => [pid, await detailsOf(pid, sessions, now)] as const))
  )
  return listeners.map((l) => {
    const d = details.get(l.pid)
    return { ...l, ...d, command: d?.command || l.process }
  })
}
