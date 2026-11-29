import { useCallback, useEffect, useState } from 'react'
import type { AgentPlan, Inventory, PtyInfo, PtyRequest, RadarSnapshot } from '../../shared/types'
import { useBoards, useChecklist, type BoardKind } from './boards'
import { Logo } from './components/Logo'
import { LIGHT_LABEL, LIGHT_ORDER } from './format'
import { TABS, type Go, type Tab } from './nav'
import { Board } from './screens/Board'
import { Console } from './screens/Console'
import { Desk } from './screens/Desk'
import { Journey } from './screens/Journey'
import { Today } from './screens/Today'
import { Toolbox } from './screens/Toolbox'

const PLANS_EVERY_MS = 10_000
const api = window.pointsman

function useLiveData(): {
  snap: RadarSnapshot | null
  plans: AgentPlan[]
  inventory: Inventory | null
  rescan: () => void
} {
  const [snap, setSnap] = useState<RadarSnapshot | null>(null)
  const [plans, setPlans] = useState<AgentPlan[]>([])
  const [inventory, setInventory] = useState<Inventory | null>(null)

  useEffect(() => api.radar.onSnapshot(setSnap), [])
  useEffect(() => {
    const load = (): void =>
      void api.plans
        .get()
        .then(setPlans)
        .catch((e: unknown) => console.error('pointsman: plans failed', e))
    load()
    const t = setInterval(load, PLANS_EVERY_MS)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    api.toolbox
      .inventory()
      .then(setInventory)
      .catch((e: unknown) => console.error('pointsman: inventory failed', e))
  }, [])

  const rescan = useCallback(() => {
    setInventory(null)
    api.toolbox
      .rescan()
      .then(setInventory)
      .catch((e: unknown) => console.error('pointsman: rescan failed', e))
  }, [])
  return { snap, plans, inventory, rescan }
}

const isTyping = (el: Element | null): boolean =>
  !!el &&
  (el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    !!el.closest('.xterm'))

export default function App(): React.JSX.Element {
  const { snap, plans, inventory, rescan } = useLiveData()
  const checklist = useChecklist()
  const { boardOf, moveProject } = useBoards()
  const [tab, setTab] = useState<Tab>('desk')
  const [journeyId, setJourneyId] = useState<string>()
  const [todayFocus, setTodayFocus] = useState<BoardKind>()
  const [wantAgent, setWantAgent] = useState(false)
  const [ptys, setPtys] = useState<PtyInfo[]>([])
  const [activePty, setActivePty] = useState<string>()

  const go: Go = useCallback((next, opts) => {
    if (opts?.sessionId) setJourneyId(opts.sessionId)
    if (opts?.board) setTodayFocus(opts.board)
    setWantAgent(!!opts?.newAgent)
    setTab(next)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(document.activeElement)) return
      const n = Number(e.key)
      if (n >= 1 && n <= TABS.length) go(TABS[n - 1].id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go])

  const openPty = useCallback(async (req: PtyRequest) => {
    try {
      const info = await api.pty.create(req)
      setPtys((prev) => [...prev, info])
      setActivePty(info.id)
      setTab('console')
    } catch (err) {
      console.error('pointsman: could not open a terminal', err)
    }
  }, [])

  const closePty = (id: string): void => {
    api.pty.kill(id)
    setPtys((prev) => prev.filter((p) => p.id !== id))
    setActivePty((cur) => (cur === id ? ptys.find((p) => p.id !== id)?.id : cur))
  }

  const sessions = snap?.sessions ?? []
  const folders = [...new Set(sessions.map((s) => s.cwd))]
  const counts = LIGHT_ORDER.filter((l) => l !== 'idle').map(
    (l) => [l, sessions.filter((s) => s.light === l).length] as const
  )

  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">
          <Logo /> Pointsman
        </span>
        <nav className="seg" aria-label="Sections">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              aria-pressed={tab === t.id}
              onClick={() => go(t.id)}
              title={`${t.label} (${i + 1})`}
            >
              {t.label}
              {t.id === 'console' && ptys.length > 0 && <span className="n">{ptys.length}</span>}
            </button>
          ))}
        </nav>
        <span className="status" aria-live="polite">
          {api.system.isDemo && <span className="key small dark">demo data</span>}
          {counts.map(([l, n]) => (
            <span
              key={l}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                opacity: n ? 1 : 0.45
              }}
            >
              <span className={`lamp ${l}`} /> {n} {LIGHT_LABEL[l]}
            </span>
          ))}
          <button className="key accent small" onClick={() => go('console', { newAgent: true })}>
            New agent
          </button>
        </span>
      </header>

      <main className="stage">
        {tab === 'desk' && (
          <Desk
            snap={snap}
            plans={plans}
            checklist={checklist.items}
            missingCount={inventory?.missing.length ?? 0}
            ptys={ptys}
            boardOf={boardOf}
            go={go}
          />
        )}
        {tab === 'board' && (
          <Board
            snap={snap}
            go={go}
            openShell={(cwd, agent) => openPty({ cwd, agent: agent ? {} : undefined })}
          />
        )}
        {tab === 'journey' && <Journey snap={snap} sessionId={journeyId} onPick={setJourneyId} />}
        {tab === 'today' && (
          <Today
            focus={todayFocus}
            sessions={sessions}
            plans={plans}
            checklist={checklist}
            boardOf={boardOf}
            moveProject={moveProject}
            startAgent={(cwd, task) => openPty({ cwd, agent: { task }, title: task.slice(0, 24) })}
          />
        )}
        {tab === 'toolbox' && (
          <Toolbox
            inventory={inventory}
            rescan={rescan}
            typeInConsole={(command, title) => openPty({ command, run: false, title })}
          />
        )}
        {/* the console stays mounted so terminals keep running while you look elsewhere */}
        <div style={{ display: tab === 'console' ? 'block' : 'none', height: '100%' }}>
          <Console
            ptys={ptys}
            active={activePty}
            visible={tab === 'console'}
            folders={folders}
            wantAgent={wantAgent && tab === 'console'}
            onActivate={setActivePty}
            onClose={closePty}
            onNew={(cwd, agent, task) => openPty({ cwd, agent: agent ? { task } : undefined })}
          />
        </div>
      </main>
    </div>
  )
}
