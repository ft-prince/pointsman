// "Ended recently": sessions from the last days that aren't running, each one click from picking up again.

import { useState } from 'react'
import type { RecentSession } from '../../../shared/types'
import { endedAgo, RECENT_COLLAPSED, recentSubline, visibleRecent } from '../recent'
import { Icon } from './Icon'

interface Props {
  /** null while loading */
  sessions: RecentSession[] | null
  onResume: (s: RecentSession) => void
}

const COLUMNS = 'minmax(0, 1fr) 44px auto'
const ELLIPSIS: React.CSSProperties = {
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap'
}

function RecentRow({
  session,
  onResume
}: {
  session: RecentSession
  onResume: (s: RecentSession) => void
}): React.JSX.Element {
  const sub = recentSubline(session)
  return (
    <div className="list-row" style={{ gridTemplateColumns: COLUMNS }}>
      <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
        <span style={{ fontWeight: 600, ...ELLIPSIS }} title={session.title}>
          {session.title}
        </span>
        <span
          className="muted"
          style={{ fontSize: 12, ...ELLIPSIS }}
          title={`${sub} · ${session.cwd}`}
        >
          {sub}
        </span>
      </div>
      <span className="muted" style={{ fontSize: 12, textAlign: 'right' }}>
        {endedAgo(session.lastActivityAt)}
      </span>
      <button className="btn" onClick={() => onResume(session)} title={`Resume in ${session.cwd}`}>
        <Icon name="resume" />
        Resume
      </button>
    </div>
  )
}

export function RecentSessions({ sessions, onResume }: Props): React.JSX.Element | null {
  const [showAll, setShowAll] = useState(false)
  if (!sessions || sessions.length === 0) return null // loading shows nothing, to avoid a flicker
  return (
    <section className="section">
      <div className="section-head">
        <h2>Ended recently</h2>
        <span className="muted">{sessions.length}</span>
        {sessions.length > RECENT_COLLAPSED && (
          <div className="end">
            <button className="btn quiet" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Show fewer' : `Show all ${sessions.length}`}
            </button>
          </div>
        )}
      </div>
      {visibleRecent(sessions, showAll).map((s) => (
        <RecentRow key={s.sessionId} session={s} onResume={onResume} />
      ))}
    </section>
  )
}
