import { useCallback, useEffect, useRef, useState } from 'react'
import type { Inventory, RadarSnapshot, SessionView } from '../../shared/types'
import { Icon } from './components/Icon'
import { Logo } from './components/Logo'
import { needsYou } from './format'
import { Agents } from './screens/Agents'
import { Toolbox } from './screens/Toolbox'

const TOAST_MS = 4000
const api = window.pointsman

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

function Summary({ sessions }: { sessions: SessionView[] }): React.JSX.Element | null {
  if (sessions.length === 0) return null
  const hot = sessions.filter(needsYou).length
  const working = sessions.filter((s) => s.light === 'working').length
  const idle = sessions.filter((s) => s.light === 'idle').length
  const rest = [working && `${working} working`, idle && `${idle} idle`].filter(Boolean)
  return (
    <span className="summary" aria-live="polite">
      {hot > 0 && <span className="hot">{hot} need you</span>}
      {hot > 0 && rest.length > 0 && ' · '}
      {rest.join(' · ')}
    </span>
  )
}

export default function App(): React.JSX.Element {
  const [snap, setSnap] = useState<RadarSnapshot | null>(null)
  const [view, setView] = useState<'agents' | 'tools'>('agents')
  const [inventory, rescan] = useInventory()
  const [toast, showToast] = useToast()

  useEffect(() => api.radar.onSnapshot(setSnap), [])

  const go = useCallback(
    (s: SessionView) =>
      void api.sessions.focus(s.sessionId).catch((err: unknown) => {
        console.error('pointsman: go failed', err)
        showToast(`Couldn't open ${s.name}: ${plainError(err)}`)
      }),
    [showToast]
  )

  const newAgent = useCallback(
    async (cwd?: string) => {
      try {
        const folder = cwd ?? (await api.system.pickFolder())
        if (!folder) return
        await api.sessions.startAgent(folder)
        showToast(`Starting a new agent in ${folder.split('/').pop()}…`)
      } catch (err) {
        console.error('pointsman: new agent failed', err)
        showToast(`Couldn't start an agent: ${plainError(err)}`)
      }
    },
    [showToast]
  )

  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">
          <Logo size={22} /> Pointsman
        </span>
        <Summary sessions={snap?.sessions ?? []} />
        <span className="actions">
          {api.system.isDemo && <span className="demo-badge">Demo data</span>}
          <button
            className="icon-btn"
            aria-pressed={view === 'tools'}
            title="Skills, plugins and tools"
            aria-label="Tools"
            onClick={() => setView((v) => (v === 'tools' ? 'agents' : 'tools'))}
          >
            <Icon name="tools" />
          </button>
          <button className="btn primary" onClick={() => void newAgent()}>
            <Icon name="plus" size={14} /> New agent
          </button>
        </span>
      </header>
      <main className="page">
        {view === 'agents' ? (
          <div className="page-inner">
            <Agents snap={snap} go={go} newAgent={(cwd) => void newAgent(cwd)} />
          </div>
        ) : (
          <Toolbox inventory={inventory} rescan={rescan} onBack={() => setView('agents')} />
        )}
      </main>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
