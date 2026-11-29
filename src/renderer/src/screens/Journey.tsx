import { useEffect, useState } from 'react'
import type { Journey as JourneyData, RadarSnapshot } from '../../../shared/types'
import { TitleBlock } from '../components/TitleBlock'
import { byLight, fileName, LIGHT_LABEL } from '../format'

const MAX_FILES = 4
const PROMPT_CHARS = 220

interface Props {
  snap: RadarSnapshot | null
  sessionId?: string
  onPick: (id: string) => void
}

export function Journey({ snap, sessionId, onPick }: Props): React.JSX.Element {
  const sessions = [...(snap?.sessions ?? [])].sort(byLight)
  const current = sessions.find((s) => s.sessionId === sessionId) ?? sessions[0]
  const id = current?.sessionId
  const lastActivity = current?.lastActivityAt
  const [result, setResult] = useState<{
    id: string
    journey: JourneyData | null
    failed?: boolean
  }>()

  useEffect(() => {
    if (!id) return
    let alive = true
    window.pointsman.journey
      .get(id)
      .then((j) => alive && setResult({ id, journey: j }))
      .catch((err: unknown) => {
        console.error('pointsman: journey failed', err)
        if (alive) setResult({ id, journey: null, failed: true })
      })
    return () => {
      alive = false
    }
  }, [id, lastActivity])

  // keep showing the last drawing of this session while a fresh one loads
  const mine = result?.id === id ? result : undefined
  const journey = mine?.journey ?? null
  const state = !mine ? 'loading' : mine.failed ? 'error' : mine.journey ? 'idle' : 'missing'

  return (
    <div
      className="chassis"
      style={{
        display: 'grid',
        gridTemplateColumns: '260px minmax(0, 1fr)',
        gap: 18,
        minHeight: '100%'
      }}
    >
      <div className="screws" />
      <nav
        className="panel"
        style={{ display: 'grid', gap: 8, alignContent: 'start' }}
        aria-label="Sessions"
      >
        <div className="label">
          Sessions <span className="n">{sessions.length}</span>
        </div>
        {sessions.map((s) => (
          <button
            key={s.sessionId}
            className="key"
            aria-pressed={s.sessionId === id}
            onClick={() => onPick(s.sessionId)}
            style={{
              justifyContent: 'flex-start',
              outline: s.sessionId === id ? '2px solid var(--accent)' : undefined
            }}
          >
            <span className={`lamp ${s.light}`} />
            <span style={{ display: 'grid', minWidth: 0 }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {s.name}
              </span>
              <span
                className="mono"
                style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 400 }}
              >
                {s.project} · {LIGHT_LABEL[s.light]}
              </span>
            </span>
          </button>
        ))}
      </nav>

      <section className="sheet" style={{ minWidth: 0 }}>
        <div className="sheet-head">
          <div>
            <div className="fig">fig. 2 · route of travel</div>
            <h2>{current?.name ?? 'No session'}</h2>
          </div>
          {current && journey && (
            <TitleBlock
              rows={[
                ['dwg', `PM-${current.sessionId.slice(0, 4).toUpperCase()}`],
                ['stops', String(journey.stops.length)],
                ['drawn', current.source],
                ['held', String(journey.stops.filter((s) => s.leg.held).length)]
              ]}
            />
          )}
        </div>
        {state === 'loading' && !journey && <p className="note">tracing the route…</p>}
        {state === 'missing' && <p className="note">This session has no history file yet.</p>}
        {state === 'error' && (
          <p className="note" style={{ color: 'var(--danger)' }}>
            Couldn’t read this session’s history. Check the app log.
          </p>
        )}
        {journey && <Route journey={journey} />}
      </section>
    </div>
  )
}

function Route({ journey }: { journey: JourneyData }): React.JSX.Element {
  const stops = [...journey.stops].reverse() // newest at the top
  return (
    <ol className="route">
      {journey.truncated && (
        <li className="note" style={{ opacity: 0.6 }}>
          …earlier stops not drawn
        </li>
      )}
      {stops.map((stop, i) => (
        <li
          key={`${stop.at ?? i}-${i}`}
          className={`stop ${stop.leg.held ? 'is-held' : ''} ${i === 0 ? 'is-now' : ''}`}
        >
          <span className="station-dot" aria-hidden />
          <div className="stop-head">
            <span className="fig">
              {i === 0 ? 'now · ' : ''}stop {journey.stops.length - i}
              {stop.at
                ? ` · ${new Date(stop.at).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`
                : ''}
            </span>
            <p className="prompt">
              “
              {stop.prompt.length > PROMPT_CHARS
                ? `${stop.prompt.slice(0, PROMPT_CHARS)}…`
                : stop.prompt}
              ”
            </p>
          </div>
          <div className="leg">
            {stop.leg.held && <p className="held-note">⟲ held here: {stop.leg.held}</p>}
            <p className="mono tools">
              {stop.leg.tools.length
                ? stop.leg.tools.map(([t, n]) => `${t} ${n}`).join(' · ')
                : 'no tools, just talk'}
              {stop.leg.errors > 0 && (
                <span style={{ color: 'var(--danger)' }}> · {stop.leg.errors} failed</span>
              )}
            </p>
            {stop.leg.files.length > 0 && (
              <p className="mono files">
                {stop.leg.files.slice(0, MAX_FILES).map(fileName).join(', ')}
                {stop.leg.files.length > MAX_FILES ? ` +${stop.leg.files.length - MAX_FILES}` : ''}
              </p>
            )}
            {stop.reply && (
              <p className="reply">
                {stop.reply.slice(0, 180)}
                {stop.reply.length > 180 ? '…' : ''}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
