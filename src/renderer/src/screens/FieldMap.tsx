import { useContext, useState } from 'react'
import type { RadarSnapshot, SessionView } from '../../../shared/types'
import { Icon } from '../components/Icon'
import { mapLines, type MapAgent } from '../fieldmap'
import { describeState, needsYou } from '../format'
import { PlansContext } from '../hooks'
import { OrderBar } from './Monitor'
import '../styles/fieldmap.css'

interface Props {
  snap: RadarSnapshot | null
  go: (s: SessionView) => void
  onError: (message: string) => void
  /** the List / Wall / Map switch, shown top right */
  switcher: React.ReactNode
  /** shown above the board (the commander's orders, teams) */
  above?: React.ReactNode
}

/** The Map: one line per project, each agent a marker moved along by the work it has done. Click one to order it. */
export function FieldMap({ snap, go, onError, switcher, above }: Props): React.JSX.Element {
  const plans = useContext(PlansContext)
  const [chosen, setChosen] = useState<string>()
  const sessions = snap?.sessions ?? []
  const lines = mapLines(sessions, plans)
  const picked = sessions.find((s) => s.sessionId === chosen) ?? sessions.find((s) => needsYou(s))

  return (
    <div className="mon fmap">
      <header className="mon-top">
        <h1 className="page-title">Agents</h1>
        <p className="note">
          Each line is a project. An agent moves right as its work gets done. Click one to give it
          an order.
        </p>
        <span className="mon-filter">{switcher}</span>
      </header>
      {above}
      {!snap && <p className="note empty">Looking for running agents…</p>}
      {snap && sessions.length === 0 && <p className="note empty">No agents running.</p>}
      {lines.length > 0 && (
        <section className="fmap-board" aria-label="Field map">
          <div className="fmap-legend" aria-hidden="true">
            <span>
              <i className="working" /> working
            </span>
            <span>
              <i className="hot" /> needs you
            </span>
            <span>
              <i className="idle" /> idle
            </span>
          </div>
          {lines.map((line) => (
            <div key={line.cwd} className={`fmap-line ${line.needsYou ? 'hot' : ''}`}>
              <div className="fmap-label" title={`${line.project} · ${line.cwd}`}>
                <b>{line.project}</b>
                <span>
                  {line.agents.length} agent{line.agents.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="fmap-tracks">
                {line.agents.map((a) => (
                  <Track
                    key={a.s.sessionId}
                    a={a}
                    isPicked={picked?.sessionId === a.s.sessionId}
                    pick={() => setChosen(a.s.sessionId)}
                  />
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
      {picked && <Slip s={picked} go={go} onError={onError} />}
    </div>
  )
}

function Track({
  a,
  isPicked,
  pick
}: {
  a: MapAgent
  isPicked: boolean
  pick: () => void
}): React.JSX.Element {
  const [word, rest] = describeState(a.s)
  // anchor the box at the same fraction of its own width, so it stays on the line at both ends
  const pct = (a.at * 100).toFixed(1)
  const place = { left: `${pct}%`, transform: `translateX(-${pct}%)` }
  return (
    <div className="fmap-track">
      <button
        className={`fmap-agent ${a.s.light} ${needsYou(a.s) ? 'hot' : ''}`}
        style={place}
        aria-pressed={isPicked}
        title={`${a.s.name}: ${word}${rest ? ` ${rest}` : ''} · ${a.label}`}
        onClick={pick}
      >
        {a.s.name}
      </button>
      <span className="fmap-at" style={place}>
        {a.label}
      </span>
    </div>
  )
}

/** The order slip for the picked agent: its state, Go, and the same order form as the Wall. */
function Slip({
  s,
  go,
  onError
}: {
  s: SessionView
  go: (s: SessionView) => void
  onError: (message: string) => void
}): React.JSX.Element {
  const [word, rest] = describeState(s)
  return (
    <section className={`fmap-slip ${needsYou(s) ? 'hot' : ''}`} aria-label={`Order for ${s.name}`}>
      <header className="fmap-slip-head">
        <span className="stencil">Order for</span>
        <b>{s.name}</b>
        <span className="muted">on {s.project}</span>
        <button className={`btn ${needsYou(s) ? 'hot' : ''}`} onClick={() => go(s)}>
          Go <Icon name="go" size={14} />
        </button>
      </header>
      <p className="fmap-slip-state">
        <b>{word}</b> {rest}
      </p>
      {s.source === 'desktop' ? (
        <p className="note">Orders can&apos;t be typed into the desktop app. Use Go to open it.</p>
      ) : (
        <OrderBar s={s} onError={onError} />
      )}
    </section>
  )
}
