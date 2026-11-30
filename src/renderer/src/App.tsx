import './styles/signalbox.css'
import { useEffect, useRef, useState } from 'react'
import type {
  AgentStart,
  PortInfo,
  RadarSnapshot,
  RecentSession,
  SessionView
} from '../../shared/types'
import { NewTeamDialog } from './components/NewTeamDialog'
import { Orders } from './components/Orders'
import { Teams } from './components/Teams'
import { Palette } from './components/Palette'
import { RecentSessions } from './components/RecentSessions'
import { Summary } from './components/Summary'
import { paletteItems } from './paletteItems'
import { plainError } from './format'
import { PlansContext, useInventory, usePlans, usePorts, useRecent, useToast } from './hooks'
import { DropZones, Dock, Splitter } from './components/Dock'
import { useDockLayout } from './dockLayout'
import { Icon } from './components/Icon'
import { LayoutSwitch, type AgentsLayout } from './components/LayoutSwitch'
import { Logo } from './components/Logo'
import { NewAgentDialog } from './components/NewAgentDialog'
import { Agents } from './screens/Agents'
import { Discover } from './screens/Discover'
import { FieldMap } from './screens/FieldMap'
import { Monitor } from './screens/Monitor'
import { Ports } from './screens/Ports'
import { Toolbox } from './screens/Toolbox'
import { useTerminals } from './useTerminals'

const LAYOUT_KEY = 'pointsman.agentsLayout'
const LAYOUTS: AgentsLayout[] = ['list', 'wall', 'map']
const api = window.pointsman
type View = 'agents' | 'ports' | 'discover' | 'tools'
const VIEWS: { id: View; label: string }[] = [
  { id: 'agents', label: 'Agents' },
  { id: 'ports', label: 'Ports' },
  { id: 'discover', label: 'Discover' },
  { id: 'tools', label: 'Tools' }
]

export default function App(): React.JSX.Element {
  const [snap, setSnap] = useState<RadarSnapshot | null>(null)
  const [view, setView] = useState<View>('agents')
  const [agentsLayout, setAgentsLayout] = useState<AgentsLayout>(
    () => LAYOUTS.find((l) => l === localStorage.getItem(LAYOUT_KEY)) ?? 'list'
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
  const recent = useRecent()
  const plans = usePlans()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [teamDialog, setTeamDialog] = useState(false)

  useEffect(() => api.radar.onSnapshot(setSnap), [])

  // ⌘N new agent · ⌘1-4 views · ⌘J dock · ⌘T new terminal. Capture phase, so a focused terminal doesn't eat them.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  useEffect(() => {
    keys.current = (e) => {
      if (!e.metaKey || e.altKey || e.ctrlKey || e.shiftKey || dialog) return
      const view = VIEWS[Number(e.key) - 1]
      const action: Record<string, () => void> = {
        n: () => setDialog({}),
        k: () => setPaletteOpen((o) => !o),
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

  const resume = (r: RecentSession): void => {
    updateLayout({ open: true })
    void term.open({ cwd: r.cwd, agent: { resume: r.sessionId, name: r.title }, title: r.title })
    recent.refresh()
  }

  const stopPort = (p: PortInfo): void =>
    void api.ports
      .stop(p.pid)
      .then((r) => r.stopped && ports.refresh())
      .catch((err: unknown) => showToast(`Couldn't stop :${p.port}: ${plainError(err)}`))

  // menu-bar menu → window
  useEffect(
    () =>
      api.ui.onCommand((cmd) => {
        if (cmd.kind === 'newAgent') setDialog({})
        if (cmd.kind === 'view') setView(cmd.view)
        if (cmd.kind === 'showTab') {
          term.setActive(cmd.ptyId)
          updateLayout({ open: true })
        }
      }),
    [term, updateLayout]
  )

  const ask = (prompt: string): void => {
    updateLayout({ open: true })
    term.ask(prompt)
  }

  const folders = [
    ...new Set([...(snap?.sessions ?? []).map((s) => s.cwd), ...term.ptys.map((p) => p.cwd)])
  ]

  // the commander's orders and the teams, shown above the Wall and the Map
  const commandAbove = (
    <>
      <Orders
        proposals={snap?.proposals ?? []}
        onError={showToast}
        onSent={(p) => showToast(`Sent to ${p.name}.`)}
      />
      <Teams
        battalions={snap?.battalions ?? []}
        teams={snap?.teams ?? []}
        sessions={snap?.sessions ?? []}
        onOpenTab={showTab}
        onNewTeam={() => setTeamDialog(true)}
        onError={showToast}
      />
    </>
  )

  return (
    <PlansContext.Provider value={plans}>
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
                <Orders
                  proposals={snap?.proposals ?? []}
                  onError={showToast}
                  onSent={(p) => showToast(`Sent to ${p.name}.`)}
                />
                <Teams
                  battalions={snap?.battalions ?? []}
                  teams={snap?.teams ?? []}
                  sessions={snap?.sessions ?? []}
                  onOpenTab={showTab}
                  onNewTeam={() => setTeamDialog(true)}
                  onError={showToast}
                />
                <Agents
                  snap={snap}
                  go={go}
                  end={end}
                  newAgent={(cwd) => setDialog({ folder: cwd })}
                />
                <RecentSessions sessions={recent.recent} onResume={resume} />
              </div>
            )}
            {view === 'agents' && agentsLayout === 'wall' && (
              <Monitor
                snap={snap}
                go={go}
                end={end}
                onError={showToast}
                switcher={switcher}
                above={commandAbove}
                ptys={term.ptys}
                openTab={showTab}
              />
            )}
            {view === 'agents' && agentsLayout === 'map' && (
              <FieldMap
                snap={snap}
                go={go}
                onError={showToast}
                switcher={switcher}
                above={commandAbove}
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
        {teamDialog && (
          <NewTeamDialog
            folders={folders}
            onClose={() => setTeamDialog(false)}
            onStart={(cwd, mission, start, battalion) => {
              setTeamDialog(false)
              updateLayout({ open: true })
              void api.teams
                .create(cwd, mission, start, battalion)
                .then((t) => showToast(`Team ${t.project} started: the lieutenant is on it.`))
                .catch((err: unknown) => showToast(`Couldn't start the team: ${plainError(err)}`))
            }}
          />
        )}
        {paletteOpen && (
          <Palette
            onClose={() => setPaletteOpen(false)}
            items={paletteItems({
              sessions: snap?.sessions ?? [],
              ports: ports.ports ?? [],
              recent: recent.recent ?? [],
              now: snap?.at ?? 0,
              setView,
              setLayout: chooseLayout,
              newAgent: () => setDialog({}),
              newTeam: () => setTeamDialog(true),
              newTerminal: () => {
                updateLayout({ open: true })
                void term.open({})
              },
              toggleDock: () => updateLayout({ open: !layout.open }),
              go,
              end,
              openPort: (port) => window.open(`http://localhost:${port}`),
              stopPort,
              resume
            })}
          />
        )}
        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
      </div>
    </PlansContext.Provider>
  )
}
