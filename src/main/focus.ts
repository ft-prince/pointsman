// "Go": bring a session forward wherever it runs (a dock tab, its Terminal/iTerm tab, or its own app), and
// "send": type an order into it. macOS only.

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { FocusResult, SendResult } from '../shared/types'

const run = promisify(execFile)
const MAX_ANCESTORS = 30
const TERMINAL = 'Terminal.app'
const ITERM = 'iTerm.app'
/** Enter goes separately, so the agent reads the text as typed input rather than a paste with a newline. */
const SUBMIT_DELAY_MS = 150
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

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

/** `ps` with every column's header blanked (one `-o name=` per field; `-o a,b=` would still print a header). */
async function ps(fields: string[], pid: number): Promise<string> {
  const { stdout } = await run('ps', [...fields.flatMap((f) => ['-o', `${f}=`]), '-p', String(pid)])
  return stdout
}

/** `ps -o ppid=,comm=` from the process up to launchd, and every pid on the way. */
export async function ancestry(pid: number): Promise<{ lines: string[]; pids: number[] }> {
  const lines: string[] = []
  const pids: number[] = []
  let p = pid
  for (let i = 0; i < MAX_ANCESTORS && p > 1; i++) {
    const line = (await ps(['ppid', 'comm'], p).catch(() => '')).trim()
    if (!line) break
    pids.push(p)
    lines.push(line)
    p = Number(line.split(/\s+/)[0])
  }
  return { lines, pids }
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

/**
 * Bring the session forward. `dockTabFor` maps ancestor pids to a Pointsman dock tab; when it finds one,
 * the renderer switches to that tab. Otherwise Terminal/iTerm get their exact tab, other apps come forward.
 */
export async function focusSession(
  pid: number,
  dockTabFor: (pids: number[]) => string | undefined
): Promise<FocusResult> {
  if (process.platform !== 'darwin') throw new Error('Go works on macOS only for now.')
  const { lines, pids } = await ancestry(pid)
  const ptyId = dockTabFor(pids)
  if (ptyId) return { ptyId }
  const app = appBundleOf(lines)
  if (!app) throw new Error('Could not find the app this agent runs in.')
  const script = SELECT_TAB[app.split('/').pop() ?? '']
  const tty = ttyOf(await ps(['tty'], pid).catch(() => ''))
  // ponytail: other terminals (VS Code, Ghostty, Warp…) just come to the front; add their tab scripts when needed
  if (script && tty) await osascript(script, tty)
  else await run('open', ['-a', app])
  return {}
}

// tty and text arrive as argv, never spliced into the script; `do script` / `write text` type into that tab
const TYPE_INTO: Record<string, string[]> = {
  [TERMINAL]: [
    'on run argv',
    'tell application "Terminal"',
    'repeat with w in windows',
    'repeat with t in tabs of w',
    'if tty of t is (item 1 of argv) then do script (item 2 of argv) in t',
    'end repeat',
    'end repeat',
    'end tell',
    'end run'
  ],
  [ITERM]: [
    'on run argv',
    'tell application "iTerm2"',
    'repeat with w in windows',
    'repeat with t in tabs of w',
    'repeat with s in sessions of t',
    'if tty of s is (item 1 of argv) then tell s to write text (item 2 of argv) newline no',
    'end repeat',
    'end repeat',
    'end repeat',
    'end tell',
    'end run'
  ]
}

/** `ps -o stat=` marks a process in its terminal's foreground group with "+". */
export const isForeground = (stat: string): boolean => stat.includes('+')

/**
 * Type `text` into the agent and press Enter. Only where Pointsman can type safely (a dock tab, Terminal,
 * iTerm) and only while the agent is the foreground program, so an order can never run as a shell command.
 */
export async function sendToSession(
  pid: number,
  text: string,
  dockTabFor: (pids: number[]) => string | undefined,
  writeDock: (ptyId: string, data: string) => void
): Promise<SendResult> {
  if (process.platform !== 'darwin') throw new Error('Orders work on macOS only for now.')
  const { lines, pids } = await ancestry(pid)
  const ptyId = dockTabFor(pids)
  const appName = appBundleOf(lines)?.split('/').pop() ?? ''
  const script = TYPE_INTO[appName]
  const tty = ttyOf(await ps(['tty'], pid).catch(() => ''))
  if (!ptyId && (!script || !tty))
    throw new Error(
      'Orders can be typed into the dock, Terminal or iTerm only. Use Go to open this one.'
    )
  if (!isForeground(await ps(['stat'], pid).catch(() => '')))
    throw new Error(
      'It is not the program in front in its terminal right now, so nothing was typed.'
    )
  if (ptyId) {
    writeDock(ptyId, text)
    await wait(SUBMIT_DELAY_MS)
    writeDock(ptyId, '\r')
    return { via: 'dock' }
  }
  if (!script || !tty) throw new Error('Use Go to open this one.') // checked above; narrows the types
  // Terminal's `do script` always adds Enter; the second, empty one submits if the first was read as a paste
  await osascript(script, tty, text)
  await wait(SUBMIT_DELAY_MS)
  await osascript(script, tty, appName === TERMINAL ? '' : '\r')
  return { via: appName === TERMINAL ? 'terminal' : 'iterm' }
}
