// One xterm per dock tab. Terminals live outside React so switching tabs or moving the dock never
// loses scrollback; React only decides which one is attached to the screen.

import { FitAddon } from '@xterm/addon-fit'
import { Terminal as XTerm } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'

export const api = window.pointsman

// light, to sit in the same world as the rest of the app; ANSI colours darkened for contrast on paper
const LIGHT = {
  background: '#fbfaf8',
  foreground: '#1c1b19',
  cursor: '#1c1b19',
  cursorAccent: '#fbfaf8',
  selectionBackground: '#e8e2d6',
  black: '#1c1b19',
  red: '#c0392b',
  green: '#2f7d4f',
  yellow: '#9a6a00',
  blue: '#2f5f9e',
  magenta: '#8a3f8f',
  cyan: '#1f7a7a',
  white: '#6f6a62', // = --muted; 5.1:1 on the paper background
  brightBlack: '#57534d',
  brightRed: '#d9441f',
  brightGreen: '#3a9461',
  brightYellow: '#b07c00',
  brightBlue: '#3d72b8',
  brightMagenta: '#a24fa8',
  brightCyan: '#258f8f',
  brightWhite: '#57534d'
}

// dark: the same world on warm near-black (matches --paper in dark); ANSI colours lifted for contrast
const DARK = {
  background: '#1e1d1b',
  foreground: '#ecebe7',
  cursor: '#ecebe7',
  cursorAccent: '#1e1d1b',
  selectionBackground: '#45413b',
  black: '#3a3733',
  red: '#e8705a',
  green: '#7fbf8e',
  yellow: '#d9b05c',
  blue: '#7ea6d8',
  magenta: '#c68ac9',
  cyan: '#6fbdbd',
  white: '#b4b0a8',
  brightBlack: '#8a857d',
  brightRed: '#f28b72',
  brightGreen: '#96d3a4',
  brightYellow: '#e8c475',
  brightBlue: '#9bbbe6',
  brightMagenta: '#d8a2da',
  brightCyan: '#8ad1d1',
  brightWhite: '#ecebe7'
}

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')
const theme = (): typeof LIGHT => (darkQuery.matches ? DARK : LIGHT)

interface Entry {
  term: XTerm
  fit: FitAddon
  host: HTMLDivElement
}

const terms = new Map<string, Entry>()
/** closed tabs: late output for them must not resurrect a terminal */
const closed = new Set<string>()
/** recent raw output per tab, replayed into a mirror so it starts with the current screen */
const replay = new Map<string, string>()
const REPLAY_CHARS = 200_000
/** read-only copies of a tab shown elsewhere (the wall's live screens) */
const mirrors = new Map<string, Set<XTerm>>()

export function entry(id: string): Entry {
  const known = terms.get(id)
  if (known) return known
  const term = new XTerm({
    theme: theme(),
    fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
    fontSize: 12.5,
    lineHeight: 1.2,
    cursorBlink: true,
    scrollback: 5000
  })
  const fit = new FitAddon()
  term.loadAddon(fit)
  term.onData((d) => api.pty.write(id, d))
  const host = document.createElement('div')
  host.className = 'term-host'
  term.open(host)
  const created = { term, fit, host }
  terms.set(id, created)
  return created
}

// one listener for every terminal; output can arrive before its tab is shown (xterm buffers it)
api.pty.onData((id, data) => {
  if (closed.has(id)) return
  entry(id).term.write(data)
  replay.set(id, ((replay.get(id) ?? '') + data).slice(-REPLAY_CHARS))
  mirrors.get(id)?.forEach((m) => m.write(data))
})
api.pty.onExit((id, code) =>
  terms.get(id)?.term.write(`\r\n\x1b[2m[ended with code ${code}]\x1b[0m\r\n`)
)

// follow the system appearance: repaint every terminal and every mirror
darkQuery.addEventListener('change', () => {
  const next = theme()
  terms.forEach(({ term }) => (term.options.theme = next))
  mirrors.forEach((set) => set.forEach((m) => (m.options.theme = next)))
})

export function disposeTerminal(id: string): void {
  closed.add(id)
  terms.get(id)?.term.dispose()
  terms.delete(id)
  replay.delete(id)
  mirrors.get(id)?.forEach((m) => m.dispose())
  mirrors.delete(id)
}

/**
 * A read-only copy of tab `id`, opened into `host` at the tab's own size (so full-screen programs draw right)
 * and kept the same size as the tab. Returns the copy (to follow its cursor) and a cleanup function.
 */
export function openMirror(id: string, host: HTMLElement): { term: XTerm; close: () => void } {
  const main = entry(id).term
  const mirror = new XTerm({
    theme: theme(),
    fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
    fontSize: 12.5,
    lineHeight: 1.2,
    cols: main.cols,
    rows: main.rows,
    disableStdin: true,
    cursorBlink: false,
    scrollback: 0
  })
  mirror.open(host)
  mirror.write(replay.get(id) ?? '')
  const set = mirrors.get(id) ?? new Set<XTerm>()
  set.add(mirror)
  mirrors.set(id, set)
  const sizing = main.onResize(({ cols, rows }) => mirror.resize(cols, rows))
  const close = (): void => {
    sizing.dispose()
    set.delete(mirror)
    mirror.dispose()
  }
  return { term: mirror, close }
}
