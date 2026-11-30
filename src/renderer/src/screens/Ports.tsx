import { useState } from 'react'
import type { PortInfo } from '../../../shared/types'
import { Icon } from '../components/Icon'
import { addressLabel, plainStopError, projectName, stopTitle } from '../ports'
import '../styles/screens.css'

interface Props {
  /** null while the first list is loading */
  ports: PortInfo[] | null
  /** '' when fine */
  error: string
  refresh: () => void
  /** shows a toast */
  onError: (message: string) => void
}

// fixed action column so the register's column headings line up with every row
const COLUMNS = 'minmax(90px, 120px) minmax(0, 1.4fr) minmax(0, 1fr) 210px'
const ELLIPSIS: React.CSSProperties = {
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap'
}
const SMALL: React.CSSProperties = { fontSize: 12 }

export function Ports({ ports, error, refresh, onError }: Props): React.JSX.Element {
  const [stopping, setStopping] = useState<ReadonlySet<number>>(new Set())

  const stop = async (pid: number): Promise<void> => {
    setStopping((s) => new Set([...s, pid]))
    try {
      const { stopped } = await window.pointsman.ports.stop(pid)
      if (stopped) refresh()
    } catch (err) {
      onError(plainStopError(err))
    } finally {
      setStopping((s) => new Set([...s].filter((p) => p !== pid)))
    }
  }

  return (
    <div className="page-inner reg-screen">
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 8 }}>
        <div style={{ display: 'grid', gap: 2 }}>
          <h1 className="page-title">Ports</h1>
          <p className="note">
            Programs listening on this Mac. Open one in your browser, or stop the ones you
            don&apos;t need.
          </p>
        </div>
        <button className="btn quiet" onClick={refresh} style={{ marginLeft: 'auto' }}>
          <Icon name="refresh" /> Refresh
        </button>
      </div>
      <Body ports={ports} error={error} stopping={stopping} onStop={(pid) => void stop(pid)} />
    </div>
  )
}

function Body({
  ports,
  error,
  stopping,
  onStop
}: {
  ports: PortInfo[] | null
  error: string
  stopping: ReadonlySet<number>
  onStop: (pid: number) => void
}): React.JSX.Element {
  if (error) {
    return (
      <p className="error" style={{ marginTop: 28 }}>
        {error}
      </p>
    )
  }
  if (!ports) {
    return (
      <p className="note" style={{ marginTop: 28 }}>
        Looking for open ports…
      </p>
    )
  }
  if (ports.length === 0) {
    return (
      <div className="empty">
        <h2>No ports open</h2>
        <p>Nothing is listening right now.</p>
      </div>
    )
  }
  const sorted = [...ports].sort((a, b) => a.port - b.port || a.pid - b.pid)
  return (
    <div className="section">
      <div className="list-row reg-cols" style={{ gridTemplateColumns: COLUMNS }}>
        <span>Port</span>
        <span>Program</span>
        <span>Where</span>
        <span />
      </div>
      {sorted.map((p) => (
        <PortRow
          key={`${p.pid}:${p.port}`}
          row={p}
          title={stopTitle(p, ports)}
          isStopping={stopping.has(p.pid)}
          onStop={onStop}
        />
      ))}
    </div>
  )
}

function PortRow({
  row,
  title,
  isStopping,
  onStop
}: {
  row: PortInfo
  title: string
  isStopping: boolean
  onStop: (pid: number) => void
}): React.JSX.Element {
  return (
    <div className="list-row" style={{ gridTemplateColumns: COLUMNS }}>
      <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
        <span className="num big">:{row.port}</span>
        <span className="muted" style={{ ...SMALL, ...ELLIPSIS }} title={row.address}>
          {addressLabel(row.address)}
        </span>
      </div>
      <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0 }}>
          <span style={{ fontWeight: 600, ...ELLIPSIS }}>{row.process}</span>
          <span className="num small muted" style={{ flex: 'none' }}>
            pid {row.pid}
          </span>
        </span>
        <span className="mono muted" style={{ ...SMALL, ...ELLIPSIS }} title={row.command}>
          {row.command}
        </span>
      </div>
      <div style={{ display: 'grid', gap: 4, minWidth: 0, justifyItems: 'start' }}>
        {row.cwd && row.cwd !== '/' && (
          <span
            className="muted"
            style={{ ...SMALL, ...ELLIPSIS, maxWidth: '100%' }}
            title={row.cwd}
          >
            in {projectName(row.cwd)}
          </span>
        )}
        {row.agent && (
          <span className="chip" style={{ maxWidth: '100%' }} title={row.agent.name}>
            <span style={ELLIPSIS}>Started by {row.agent.name}</span>
          </span>
        )}
      </div>
      <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
        <a
          className="btn quiet"
          href={`http://localhost:${row.port}`}
          target="_blank"
          rel="noreferrer"
          title={`Open http://localhost:${row.port} in your browser`}
        >
          <Icon name="external" /> Open
        </a>
        <button className="btn" disabled={isStopping} title={title} onClick={() => onStop(row.pid)}>
          <Icon name="stop" /> {isStopping ? 'Stopping…' : 'Stop'}
        </button>
      </div>
    </div>
  )
}
