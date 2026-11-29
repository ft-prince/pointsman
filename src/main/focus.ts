// "Go" and "New agent": bring a session's own window forward, or start an agent in the user's terminal.
// macOS only. Pointsman never hosts the session itself; it sends you to where it already runs.

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)
const MAX_ANCESTORS = 30
const TERMINAL = 'Terminal.app'
const ITERM = 'iTerm.app'

/**
 * The app a process runs inside: the topmost ancestor that lives in an .app bundle.
 * `lines` are `ps -o ppid=,comm=` outputs from the process up to launchd.
 * Topmost, because agents may ship inside their own nested .app (e.g. the desktop app's helper).
 */
export function appBundleOf(lines: string[]): string | undefined {
  const bundles = lines
    .map((l) => l.trim().replace(/^\d+\s+/, ''))
    .map((comm) => {
      const i = comm.indexOf('.app/')
      return i === -1 ? undefined : comm.slice(0, i + 4)
    })
    .filter((b): b is string => !!b)
  return bundles.at(-1)
}

/** `ps -o tty=` gives "ttys003", or "??" for no terminal. */
export const ttyOf = (raw: string): string | undefined => {
  const t = raw.trim()
  return /^ttys\d+$/.test(t) ? `/dev/${t}` : undefined
}

/** Single-quote for a POSIX shell. */
export const shellQuote = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`

async function ps(field: string, pid: number): Promise<string> {
  const { stdout } = await run('ps', ['-o', `${field}=`, '-p', String(pid)])
  return stdout
}

async function ancestry(pid: number): Promise<string[]> {
  const lines: string[] = []
  let p = pid
  for (let i = 0; i < MAX_ANCESTORS && p > 1; i++) {
    const line = (await ps('ppid,comm', p).catch(() => '')).trim()
    if (!line) break
    lines.push(line)
    p = Number(line.split(/\s+/)[0])
  }
  return lines
}

// tty arrives as argv so nothing is spliced into the script
const SELECT_TAB: Record<string, string[]> = {
  [TERMINAL]: [
    'on run argv',
    'tell application "Terminal"',
    'repeat with w in windows',
    'repeat with t in tabs of w',
    'if tty of t is (item 1 of argv) then',
    'set selected of t to true',
    'set index of w to 1',
    'end if',
    'end repeat',
    'end repeat',
    'activate',
    'end tell',
    'end run'
  ],
  [ITERM]: [
    'on run argv',
    'tell application "iTerm2"',
    'repeat with w in windows',
    'repeat with t in tabs of w',
    'repeat with s in sessions of t',
    'if tty of s is (item 1 of argv) then',
    'select w',
    'select t',
    'select s',
    'end if',
    'end repeat',
    'end repeat',
    'end repeat',
    'activate',
    'end tell',
    'end run'
  ]
}

const osascript = (lines: string[], ...args: string[]): Promise<unknown> =>
  run('osascript', [...lines.flatMap((l) => ['-e', l]), ...args])

/** Bring the session's window forward; for Terminal and iTerm, also its exact tab. */
export async function focusSession(pid: number): Promise<void> {
  if (process.platform !== 'darwin') throw new Error('Go works on macOS only for now.')
  const app = appBundleOf(await ancestry(pid))
  if (!app) throw new Error('Could not find the app this agent runs in.')
  const script = SELECT_TAB[app.split('/').pop() ?? '']
  const tty = ttyOf(await ps('tty', pid).catch(() => ''))
  // ponytail: other terminals (VS Code, Ghostty, Warp…) just come to the front; add their tab scripts when needed
  if (script && tty) await osascript(script, tty)
  else await run('open', ['-a', app])
}

/** Open a new Terminal window in `cwd` and start the coding agent there. */
export async function startAgent(cwd: string): Promise<void> {
  if (process.platform !== 'darwin') throw new Error('New agent works on macOS only for now.')
  await osascript(
    [
      'on run argv',
      'tell application "Terminal"',
      'do script (item 1 of argv)',
      'activate',
      'end tell',
      'end run'
    ],
    `cd ${shellQuote(cwd)} && claude`
  )
}
