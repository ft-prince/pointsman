import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { useEffect, useRef, useState } from 'react'
import type { PtyInfo } from '../../../shared/types'

const THEME = {
  background: '#121110',
  foreground: '#e9e4d9',
  cursor: '#ff5a1f',
  cursorAccent: '#121110',
  selectionBackground: '#5a3a28',
  black: '#1d1b18',
  red: '#ff6a45',
  green: '#7fe0a6',
  yellow: '#f5a623',
  blue: '#8fb0e8',
  magenta: '#d7a3e8',
  cyan: '#7fd3d0',
  white: '#e9e4d9',
  brightBlack: '#6f685e',
  brightRed: '#ff8a6a',
  brightGreen: '#a6f0c3',
  brightYellow: '#ffc457',
  brightBlue: '#b2cbf5',
  brightMagenta: '#e8c2f2',
  brightCyan: '#a5e6e3',
  brightWhite: '#ffffff'
}

interface Term {
  term: Terminal
  fit: FitAddon
  opened: boolean
}

interface Props {
  ptys: PtyInfo[]
  active?: string
  visible: boolean
  folders: string[]
  /** "+ agent" picker was requested from elsewhere (keyboard on the desk) */
  wantAgent: boolean
  onActivate: (id: string) => void
  onClose: (id: string) => void
  onNew: (cwd: string | undefined, agent: boolean, task?: string) => void
}

export function Console({
  ptys,
  active,
  visible,
  folders,
  wantAgent,
  onActivate,
  onClose,
  onNew
}: Props): React.JSX.Element {
  const terms = useRef(new Map<string, Term>())
  const [exited, setExited] = useState<ReadonlySet<string>>(new Set())

  const get = (id: string): Term => {
    let t = terms.current.get(id)
    if (!t) {
      const term = new Terminal({
        theme: THEME,
        fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
        fontSize: 13,
        lineHeight: 1.25,
        cursorBlink: true,
        scrollback: 5000,
        allowProposedApi: false
      })
      const fit = new FitAddon()
      term.loadAddon(fit)
      term.onData((d) => window.pointsman.pty.write(id, d))
      t = { term, fit, opened: false }
      terms.current.set(id, t)
    }
    return t
  }

  // one listener for all terminals; data can arrive before the tab is drawn (xterm buffers it)
  useEffect(() => {
    const offData = window.pointsman.pty.onData((id, data) => get(id).term.write(data))
    const offExit = window.pointsman.pty.onExit((id, code) => {
      const t = get(id)
      t.term.write(`\r\n\x1b[2m[process exited with code ${code}]\x1b[0m\r\n`)
      setExited((prev) => new Set(prev).add(id))
    })
    return () => {
      offData()
      offExit()
    }
  }, [])

  // dispose terminals whose tab was closed
  useEffect(() => {
    const ids = new Set(ptys.map((p) => p.id))
    for (const [id, t] of terms.current) {
      if (!ids.has(id)) {
        t.term.dispose()
        terms.current.delete(id)
      }
    }
  }, [ptys])

  // keep the visible terminal sized to its screen
  useEffect(() => {
    if (!visible || !active) return
    const fit = (): void => {
      const t = terms.current.get(active)
      if (!t?.opened) return
      t.fit.fit()
      window.pointsman.pty.resize(active, t.term.cols, t.term.rows)
    }
    const raf = requestAnimationFrame(() => {
      fit()
      terms.current.get(active)?.term.focus()
    })
    window.addEventListener('resize', fit)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', fit)
    }
  }, [visible, active, ptys.length])

  const mount = (id: string) => (el: HTMLDivElement | null) => {
    if (!el) return
    const t = get(id)
    if (!t.opened) {
      t.term.open(el)
      t.opened = true
    }
  }

  return (
    <div className="chassis console" style={{ height: '100%' }}>
      <div className="screws" />
      <div className="picker">
        <div className="seg dark" role="tablist" aria-label="Terminals">
          {ptys.map((p) => (
            <button
              key={p.id}
              role="tab"
              aria-pressed={p.id === active}
              onClick={() => onActivate(p.id)}
              title={p.cwd}
            >
              {exited.has(p.id) ? '○' : '●'} {p.title}
              <span
                role="button"
                tabIndex={0}
                aria-label={`Close ${p.title}`}
                onClick={(e) => {
                  e.stopPropagation()
                  onClose(p.id)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.stopPropagation()
                    onClose(p.id)
                  }
                }}
                style={{ marginLeft: 6, opacity: 0.6 }}
              >
                ✕
              </span>
            </button>
          ))}
          {ptys.length === 0 && <button disabled>no terminals yet</button>}
        </div>
        <NewAgent folders={folders} autoFocus={wantAgent} onNew={onNew} />
      </div>
      <div className="screen">
        {ptys.length === 0 && (
          <p className="mono" style={{ color: '#8d877d', padding: 24, margin: 0 }}>
            Pick a folder and press <b style={{ color: '#ff5a1f' }}>Start agent</b>, or open a plain
            shell.
            <br />
            Install suggestions from the toolbox land here too, typed but not run.
          </p>
        )}
        {ptys.map((p) => (
          <div key={p.id} className="term" hidden={p.id !== active} ref={mount(p.id)} />
        ))}
      </div>
    </div>
  )
}

function NewAgent({
  folders,
  autoFocus,
  onNew
}: {
  folders: string[]
  autoFocus: boolean
  onNew: Props['onNew']
}): React.JSX.Element {
  const [cwd, setCwd] = useState('')
  const [task, setTask] = useState('')
  const taskRef = useRef<HTMLInputElement>(null)
  const folder = cwd || folders[0]

  useEffect(() => {
    if (autoFocus) taskRef.current?.focus()
  }, [autoFocus])

  const choose = async (): Promise<void> => {
    const picked = await window.pointsman.system.pickFolder()
    if (picked) setCwd(picked)
  }

  return (
    <form
      className="add-row"
      onSubmit={(e) => {
        e.preventDefault()
        onNew(folder, true, task.trim() || undefined)
        setTask('')
      }}
    >
      <select
        value={folder ?? ''}
        onChange={(e) => (e.target.value === '__pick' ? choose() : setCwd(e.target.value))}
        aria-label="Folder"
      >
        {[...new Set([cwd, ...folders].filter(Boolean))].map((f) => (
          <option key={f} value={f}>
            {f.split('/').pop()}
          </option>
        ))}
        <option value="__pick">Choose folder…</option>
      </select>
      <input
        ref={taskRef}
        value={task}
        onChange={(e) => setTask(e.target.value)}
        placeholder="first task for the agent (optional)"
        aria-label="First task"
      />
      <button className="key accent" type="submit">
        Start agent
      </button>
      <button className="key" type="button" onClick={() => onNew(folder, false)}>
        Shell
      </button>
    </form>
  )
}
