import { useEffect, useState } from 'react'
import type { Light, RadarSnapshot, SessionView } from '../../shared/types'
import { LIGHT_LABEL, shortPath } from './format'
import { SessionCard } from './SessionCard'

const ORDER: Light[] = ['stuck', 'waiting', 'working', 'idle']

function Warnings({ snap }: { snap: RadarSnapshot }): React.JSX.Element | null {
  const byId = new Map(snap.sessions.map((s) => [s.sessionId, s]))
  const names = (ids: string[]): string =>
    ids
      .map((id) => {
        const s = byId.get(id)
        return s ? `${s.name} (${s.source})` : id
      })
      .join(' and ')

  if (!snap.collisions.length && !snap.sharedFolders.length) return null
  return (
    <section className="warnings" aria-label="Warnings">
      {snap.collisions.map((c) => {
        const cwd = byId.get(c.sessionIds[0])?.cwd ?? ''
        return (
          <p key={c.file} className="warn warn-hard">
            ⚠️ <b>{names(c.sessionIds)}</b> both edited <code>{shortPath(c.file, cwd)}</code> in the
            last 10 min
          </p>
        )
      })}
      {snap.sharedFolders.map((f) => (
        <p key={f.cwd} className="warn">
          👀 <b>{names(f.sessionIds)}</b> are working in the same folder{' '}
          <code>{f.cwd.split('/').pop()}</code>. Give one its own git worktree if they touch the
          same files.
        </p>
      ))}
    </section>
  )
}

export default function App(): React.JSX.Element {
  const [snap, setSnap] = useState<RadarSnapshot | null>(null)
  const [showParked, setShowParked] = useState(false)

  useEffect(() => window.radar.onSnapshot(setSnap), [])

  if (!snap) return <main className="empty">looking for Claude sessions…</main>

  const collidingFiles = new Set(snap.collisions.map((c) => c.file))
  const count = (l: Light): number => snap.sessions.filter((s) => s.light === l).length
  const visible = snap.sessions
    .filter((s) => showParked || s.light !== 'idle')
    .sort((a, b) => ORDER.indexOf(a.light) - ORDER.indexOf(b.light))
  const isColliding = (s: SessionView): boolean =>
    !!s.currentFile && collidingFiles.has(s.currentFile)

  return (
    <main>
      <header className="top">
        <h1>
          claude<span>for</span>us <small>radar</small>
        </h1>
        <ul className="counts">
          {ORDER.map((l) => (
            <li key={l} className={`count light-${l}`}>
              <span className={`dot dot-${l}`} aria-hidden />
              <b>{count(l)}</b> {LIGHT_LABEL[l]}
            </li>
          ))}
        </ul>
      </header>

      <Warnings snap={snap} />

      {snap.sessions.length === 0 ? (
        <p className="empty">
          No Claude sessions running. Start one in a terminal or in Claude Desktop.
        </p>
      ) : (
        <section className="grid">
          {visible.map((s) => (
            <SessionCard key={s.sessionId} session={s} now={snap.at} isColliding={isColliding(s)} />
          ))}
        </section>
      )}

      {count('idle') > 0 && (
        <button className="toggle" onClick={() => setShowParked((v) => !v)}>
          {showParked ? 'hide' : 'show'} {count('idle')} parked session
          {count('idle') > 1 ? 's' : ''}
        </button>
      )}
    </main>
  )
}
