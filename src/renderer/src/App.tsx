import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  AgentStart,
  Inventory,
  PortInfo,
  RadarSnapshot,
  SessionView
} from '../../shared/types'
import { DropZones, Dock, Splitter } from './components/Dock'
import { useDockLayout } from './dockLayout'
import { Icon } from './components/Icon'
import { LayoutSwitch, type AgentsLayout } from './components/LayoutSwitch'
import { Logo } from './components/Logo'
import { NewAgentDialog } from './components/NewAgentDialog'
import { allUsage, needsYou, usageText } from './format'
import { Agents } from './screens/Agents'
import { Discover } from './screens/Discover'
import { Monitor } from './screens/Monitor'
import { Ports } from './screens/Ports'
import { Toolbox } from './screens/Toolbox'
import { useTerminals } from './useTerminals'

const TOAST_MS = 4000
const LAYOUT_KEY = 'pointsman.agentsLayout'
const api = window.pointsman
type View = 'agents' | 'ports' | 'discover' | 'tools'
const VIEWS: { id: View; label: string }[] = [
  { id: 'agents', label: 'Agents' },
  { id: 'ports', label: 'Ports' },
  { id: 'discover', label: 'Discover' },
  { id: 'tools', label: 'Tools' }
]

/** Electron wraps main-process errors as "Error invoking remote method 'x': Error: <message>". */
const plainError = (err: unknown): string =>
  (err instanceof Error ? err.message : String(err)).replace(/^.*Error: /, '')

function useToast(): [string, (msg: string) => void] {
  const [msg, setMsg] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const show = useCallback((m: string) => {
    clearTimeout(timer.current)
    setMsg(m)
    timer.current = setTimeout(() => setMsg(''), TOAST_MS)
  }, [])
  return [msg, show]
}

function useInventory(): [Inventory | null, () => void] {
  const [inventory, setInventory] = useState<Inventory | null>(null)
  const fail = (e: unknown): void => console.error('pointsman: toolbox failed', e)
  useEffect(() => {
    api.toolbox.inventory().then(setInventory).catch(fail)
  }, [])
  const rescan = (): void => {
    setInventory(null)
    api.toolbox.rescan().then(setInventory).catch(fail)
  }
  return [inventory, rescan]
}

const PORTS_EVERY_MS = 10_000

/** Listening ports, refreshed every 10 s (lsof is cheap; per-program details are cached in main). */
function usePorts(): { ports: PortInfo[] | null; error: string; refresh: () => void } {
  const [ports, setPorts] = useState<PortInfo[] | null>(null)
  const [error, setError] = useState('')
  const refresh = useCallback(() => {
    api.ports
      .list()
      .then((list) => {
        setPorts(list)
        setError('')
      })
      .catch((err: unknown) => {
        console.error('pointsman: ports failed', err)
        setError("Couldn't list ports.")
      })
  }, [])
  useEffect(() => {
    refresh()
    const t = setInterval(refresh, PORTS_EVERY_MS)
    return () => clearInterval(t)
  }, [refresh])
  return { ports, error, refresh }
}

function Summary({ sessions }: { sessions: SessionView[] }): React.JSX.Element | null {
  if (sessions.length === 0) return null
  const hot = sessions.filter(needsYou).length
  const working = sessions.filter((s) => s.light === 'working').length
  const idle = sessions.filter((s) => s.light === 'idle').length
  const rest = [working && `${working} working`, idle && `${idle} idle`].filter(Boolean)
  const spend = usageText(allUsage(sessions))
  return (
    <span
      className="summary"
      aria-live="polite"
      title="Spend is estimated at API list prices for the agents running now. Plans with a monthly price don't pay per token."
    >
      {hot > 0 && <span className="hot">{hot} need you</span>}
      {hot > 0 && rest.length > 0 && ' · '}
      {rest.join(' · ')}
      {spend && <span className="spend"> · {spend}</span>}
    </span>
  )
}

export default function App(): React.JSX.Element {
  const [snap, setSnap] = useState<RadarSnapshot | null>(null)
  const [view, setView] = useState<View>('agents')
  const [agentsLayout, setAgentsLayout] = useState<AgentsLayout>(() =>
    localStorage.getItem(LAYOUT_KEY) === 'wall' ? 'wall' : 'list'
  )
  const chooseLayout = (l: AgentsLayout): void => {
    localStorage.setItem(LAYOUT_KEY, l)
    setAgentsLayout(l)
  }
  const switcher = <LayoutSwitch value={agentsLayout} onChange={chooseLayout} />
  const [inventory, rescan] = useInventory()
  const [toast, showToast] = useToast()
  const [layout, updateLayout] = useDockLayout()
  const [dragging, setDragging] = useState(false)
  const [dialog, setDialog] = useState<{ folder?: string }>()
  const term = useTerminals(showToast)
  const ports = usePorts()

  useEffect(() => api.radar.onSnapshot(setSnap), [])

  // ⌘N new agent · ⌘1-4 views · ⌘J dock · ⌘T new terminal. Capture phase, so a focused terminal doesn't eat them.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  useEffect(() => {
    keys.current = (e) => {
      if (!e.metaKey || e.altKey || e.ctrlKey || e.shiftKey || dialog) return
      const view = VIEWS[Number(e.key) - 1]
      const action: Record<string, () => void> = {
        n: () => setDialog({}),
        j: () => updateLayout({ open: !layout.open }),
        t: () => {
          updateLayout({ open: true })
          void term.open({})
        }
      }
      const run = view ? () => setView(view.id) : action[e.key.toLowerCase()]
      if (!run) return
      e.preventDefault()
      run()
    }
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => keys.current(e)
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const showTab = (id: string): void => {
    term.setActive(id)
    updateLayout({ open: true })
  }

  const go = (s: SessionView): void =>
    void api.sessions
      .focus(s.sessionId)
      .then((r) => r.ptyId && showTab(r.ptyId))
      .catch((err: unknown) => {
        console.error('pointsman: go failed', err)
        showToast(`Couldn't open ${s.name}: ${plainError(err)}`)
      })

  const end = (s: SessionView): void =>
    void api.sessions
      .end(s.sessionId)
      .then((r) => {
        if (!r.ended) return
        showToast(`Ended ${s.name}.`)
        const tab = term.ptys.find((p) => p.pid === s.pid)
        if (tab) term.close(tab.id)
      })
      .catch((err: unknown) => {
        console.error('pointsman: end failed', err)
        showToast(`Couldn't end ${s.name}: ${plainError(err)}`)
      })

  const startAgent = (cwd: string, start: AgentStart): void => {
    setDialog(undefined)
    updateLayout({ open: true })
    void term.open({ cwd, agent: start, title: start.name || cwd.split('/').pop() })
  }

  const ask = (prompt: string): void => {
    updateLayout({ open: true })
    term.ask(prompt)
  }

  const folders = [
    ...new Set([...(snap?.sessions ?? []).map((s) => s.cwd), ...term.ptys.map((p) => p.cwd)])
  ]

  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">
          <Logo size={22} /> Pointsman
        </span>
        <nav className="views" aria-label="Views">
          {VIEWS.map((v, i) => (
            <button
              key={v.id}
              title={`${v.label} (⌘${i + 1})`}
              aria-current={view === v.id ? 'page' : undefined}
              onClick={() => setView(v.id)}
            >
              {v.label}
              {v.id === 'ports' && ports.ports && ports.ports.length > 0 && (
                <span className="count">{new Set(ports.ports.map((p) => p.port)).size}</span>
              )}
            </button>
          ))}
        </nav>
        <Summary sessions={snap?.sessions ?? []} />
        <span className="actions">
          {api.system.isDemo && <span className="demo-badge">Demo data</span>}
          <button
            className="icon-btn"
            aria-pressed={layout.open}
            title={layout.open ? 'Hide the dock (⌘J)' : 'Show the assistant and terminals (⌘J)'}
            aria-label="Assistant and terminals"
            onClick={() => updateLayout({ open: !layout.open })}
          >
            <Icon
              name={
                layout.side === 'left'
                  ? 'dockLeft'
                  : layout.side === 'bottom'
                    ? 'dockBottom'
                    : 'dockRight'
              }
            />
          </button>
          <button className="btn primary" title="New agent (⌘N)" onClick={() => setDialog({})}>
            <Icon name="plus" size={14} /> New agent
          </button>
        </span>
      </header>

      <div
        className={`workspace dock-${layout.side} ${layout.open ? '' : 'no-dock'}`}
        style={{ '--dock-size': `${layout.size}px` } as React.CSSProperties}
      >
        <main className="page">
          {view === 'agents' && agentsLayout === 'list' && (
            <div className="page-inner">
              <div className="view-top">
                <h1 className="page-title">Agents</h1>
                <p className="note">Grouped by project. Go takes you to each one.</p>
                <span className="end">{switcher}</span>
              </div>
              <Agents
                snap={snap}
                go={go}
                end={end}
                newAgent={(cwd) => setDialog({ folder: cwd })}
              />
            </div>
          )}
          {view === 'agents' && agentsLayout === 'wall' && (
            <Monitor
              snap={snap}
              go={go}
              end={end}
              onError={showToast}
              switcher={switcher}
              ptys={term.ptys}
              openTab={showTab}
            />
          )}
          {view === 'ports' && (
            <Ports
              ports={ports.ports}
              error={ports.error}
              refresh={ports.refresh}
              onError={showToast}
            />
          )}
          {view === 'discover' && <Discover onAskAssistant={ask} />}
          {view === 'tools' && <Toolbox inventory={inventory} rescan={rescan} />}
        </main>
        {layout.open && <Splitter layout={layout} update={updateLayout} />}
        {layout.open && (
          <Dock
            layout={layout}
            update={updateLayout}
            ptys={term.ptys}
            active={term.active}
            exited={term.exited}
            onActivate={term.setActive}
            onClose={term.close}
            onNewShell={() => void term.open({})}
            onNewAgent={() => setDialog({})}
            onStartAssistant={term.startAssistant}
            onDragging={setDragging}
          />
        )}
        {dragging && (
          <DropZones
            onDrop={(side) => {
              setDragging(false)
              updateLayout({ side })
            }}
          />
        )}
      </div>

      {dialog && (
        <NewAgentDialog
          folders={folders}
          initialFolder={dialog.folder}
          onStart={startAgent}
          onClose={() => setDialog(undefined)}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
