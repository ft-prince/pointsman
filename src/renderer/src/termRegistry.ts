// One xterm per dock tab. Terminals live outside React so switching tabs or moving the dock never
// loses scrollback; React only decides which one is attached to the screen.

import { FitAddon } from '@xterm/addon-fit'
import { Terminal as XTerm } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'

export const api = window.pointsman

// light, to sit in the same world as the rest of the app; ANSI colours darkened for contrast on paper
const THEME = {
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
  white: '#8f8a82',
  brightBlack: '#57534d',
  brightRed: '#d9441f',
  brightGreen: '#3a9461',
  brightYellow: '#b07c00',
  brightBlue: '#3d72b8',
  brightMagenta: '#a24fa8',
  brightCyan: '#258f8f',
  brightWhite: '#57534d'
}

interface Entry {
  term: XTerm
  fit: FitAddon
  host: HTMLDivElement
}

const terms = new Map<string, Entry>()
/** closed tabs: late output for them must not resurrect a terminal */
const closed = new Set<string>()

export function entry(id: string): Entry {
  const known = terms.get(id)
  if (known) return known
  const term = new XTerm({
    theme: THEME,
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
  if (!closed.has(id)) entry(id).term.write(data)
})
api.pty.onExit((id, code) =>
  terms.get(id)?.term.write(`\r\n\x1b[2m[ended with code ${code}]\x1b[0m\r\n`)
)

export function disposeTerminal(id: string): void {
  closed.add(id)
  terms.get(id)?.term.dispose()
  terms.delete(id)
}
