import { useState } from 'react'
import type { RadarSnapshot, SessionView } from '../../../shared/types'
import { Flap } from '../components/Flap'
import { LineDiagram } from '../components/LineDiagram'
import { TitleBlock } from '../components/TitleBlock'
import { byLight, FLAP_TONE, LIGHT_LABEL, shortPath, timeAgo } from '../format'
import type { Go } from '../nav'

interface Props {
  snap: RadarSnapshot | null
  go: Go
  openShell: (cwd: string, agent: boolean) => void
}

export function Board({ snap, go, openShell }: Props): React.JSX.Element {
  const [showParked, setShowParked] = useState(false)
  const [selectedId, setSelectedId] = useState<string>()
  if (!snap) return <p className="empty-note">listening for agents…</p>

  const sessions = [...snap.sessions].sort(byLight)
  const parked = sessions.filter((s) => s.light === 'idle').length
  const rows = sessions.filter((s) => showParked || s.light !== 'idle')
  const selected = sessions.find((s) => s.sessionId === selectedId) ?? rows[0]
  const byId = new Map(sessions.map((s) => [s.sessionId, s]))

  return (
    <div className="chassis" style={{ display: 'grid', gap: 18 }}>
      <div className="screws" />
      <header className="label">
        Departures{' '}
        <span className="n">
          {sessions.length} sessions · {parked} parked
        </span>
      </header>

      <div className="flapboard" role="listbox" aria-label="Sessions">
        <div className="flap-head">
          <span /> <span>Session</span> <span>Project</span> <span>File</span> <span>Status</span>{' '}
          <span>Since</span>
        </div>
        {rows.length === 0 && (
          <p className="empty-note">No agents on the line. Start one from the console.</p>
        )}
        {rows.map((s) => (
          <button
            key={s.sessionId}
            role="option"
            aria-selected={s.sessionId === selected?.sessionId}
            className="flap-row"
            onClick={() => setSelectedId(s.sessionId)}
          >
            <span className={`lamp ${s.light}`} />
            <span className="cell">
              <Flap text={s.name} width={16} small />
            </span>
            <span className="cell">
              <Flap text={s.project} width={12} small tone="dim" />
            </span>
            <span className="cell">
              <Flap
                text={
                  s.currentFile ? (shortPath(s.currentFile, s.cwd).split('/').pop() ?? '') : '—'
                }
                width={16}
                small
              />
            </span>
            <span className="cell">
              <Flap text={LIGHT_LABEL[s.light]} width={9} small tone={FLAP_TONE[s.light]} />
            </span>
            <span className="cell">
              <Flap text={timeAgo(s.lastActivityAt, snap.at)} width={4} small tone="dim" />
            </span>
          </button>
        ))}
      </div>

      {parked > 0 && (
        <div>
          <button className="key small" onClick={() => setShowParked((v) => !v)}>
            {showParked ? 'Hide' : 'Show'} {parked} parked
          </button>
        </div>
      )}

      <Notices snap={snap} byId={byId} />

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.8fr) minmax(280px, 1fr)',
          gap: 18
        }}
      >
        <section className="sheet">
          <div className="sheet-head">
            <div>
              <div className="fig">fig. 1 · general arrangement</div>
              <h2>The line, right now</h2>
            </div>
            <TitleBlock
              rows={[
                ['dwg', 'PM-001'],
                ['scale', '1:1'],
                ['tracks', String(rows.filter((r) => r.light !== 'idle').length)],
                [
                  'rev',
                  new Date(snap.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                ]
              ]}
            />
          </div>
          <LineDiagram
            sessions={sessions}
            collisions={snap.collisions}
            selectedId={selected?.sessionId}
            onSelect={setSelectedId}
          />
        </section>
        {selected && <Detail s={selected} now={snap.at} go={go} openShell={openShell} />}
      </div>
    </div>
  )
}

function Notices({
  snap,
  byId
}: {
  snap: RadarSnapshot
  byId: Map<string, SessionView>
}): React.JSX.Element | null {
  const names = (ids: string[]): string => ids.map((id) => byId.get(id)?.name ?? id).join(' + ')
  if (!snap.collisions.length && !snap.sharedFolders.length) return null
  return (
    <section className="panel" style={{ display: 'grid', gap: 8 }} aria-label="Warnings">
      {snap.collisions.map((c) => (
        <p key={c.file} className="note" style={{ margin: 0, color: 'var(--danger)' }}>
          <b>NOTE 1 · CONFLICT</b> {names(c.sessionIds)} both edited{' '}
          <code>{shortPath(c.file, byId.get(c.sessionIds[0])?.cwd ?? '')}</code> in the last 10 min.
        </p>
      ))}
      {snap.sharedFolders.map((f) => (
        <p key={f.cwd} className="note" style={{ margin: 0 }}>
          <b>NOTE 2 · SHARED TRACK</b> {f.sessionIds.length} active sessions in{' '}
          <code>{f.cwd.split('/').pop()}</code>. Give one its own git worktree if they touch the
          same files.
        </p>
      ))}
    </section>
  )
}

function Detail({
  s,
  now,
  go,
  openShell
}: {
  s: SessionView
  now: number
  go: Go
  openShell: (cwd: string, agent: boolean) => void
}): React.JSX.Element {
  return (
    <section className="panel" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
      <div className="label">
        Selected <span className="n">{s.source}</span>
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <span className={`lamp ${s.light}`} />
        <strong style={{ fontSize: 18, lineHeight: 1.2 }}>{s.name}</strong>
      </div>
      <dl
        className="mono"
        style={{
          display: 'grid',
          gridTemplateColumns: '70px 1fr',
          gap: '6px 10px',
          margin: 0,
          fontSize: 12
        }}
      >
        <dt style={{ color: 'var(--muted)' }}>project</dt>
        <dd style={{ margin: 0 }}>
          {s.project}
          {s.branch ? ` · ${s.branch}` : ''}
        </dd>
        <dt style={{ color: 'var(--muted)' }}>status</dt>
        <dd style={{ margin: 0 }}>
          {LIGHT_LABEL[s.light]} · {timeAgo(s.lastActivityAt, now)} ago
        </dd>
        <dt style={{ color: 'var(--muted)' }}>file</dt>
        <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>
          {s.currentFile ? shortPath(s.currentFile, s.cwd) : '—'}
        </dd>
        <dt style={{ color: 'var(--muted)' }}>doing</dt>
        <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{s.lastTool ?? '—'}</dd>
        <dt style={{ color: 'var(--muted)' }}>edited</dt>
        <dd style={{ margin: 0 }}>{s.editedFiles.length} files · 10 min</dd>
      </dl>
      {s.stuckReason && s.light === 'stuck' && (
        <p className="note" style={{ margin: 0, color: 'var(--danger)' }}>
          HELD: {s.stuckReason}
        </p>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button
          className="key accent small"
          onClick={() => go('journey', { sessionId: s.sessionId })}
        >
          Journey →
        </button>
        <button className="key small" onClick={() => openShell(s.cwd, false)}>
          Shell here
        </button>
        <button className="key small" onClick={() => openShell(s.cwd, true)}>
          New agent here
        </button>
        <button className="key small" onClick={() => window.pointsman.system.openPath(s.cwd)}>
          Reveal folder
        </button>
      </div>
    </section>
  )
}
