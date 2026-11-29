import type { FileCollision, SessionView } from '../../../shared/types'
import { fileName } from '../format'

const MAX_TRACKS = 6
const MAX_STATIONS = 9
const LEFT = 190
const RIGHT = 40
const TOP = 96
const ROW = 62
const VIEW_W = 920

interface Props {
  sessions: SessionView[]
  collisions: FileCollision[]
  selectedId?: string
  onSelect: (id: string) => void
}

/**
 * Rail diagram: each active session is a track, each recently edited file a station.
 * A file on two tracks gets a red junction, the "two trains on one track" warning.
 */
export function LineDiagram({
  sessions,
  collisions,
  selectedId,
  onSelect
}: Props): React.JSX.Element {
  const tracks = sessions
    .filter((s) => s.light !== 'idle' && s.editedFiles.length)
    .slice(0, MAX_TRACKS)
  const shared = new Set(collisions.map((c) => c.file))
  const files = [...new Set(tracks.flatMap((t) => t.editedFiles))]
    .sort((a, b) => Number(shared.has(b)) - Number(shared.has(a)))
    .slice(0, MAX_STATIONS)
  const colW = files.length > 1 ? (VIEW_W - LEFT - RIGHT) / (files.length - 1) : 0
  const x = (f: string): number => LEFT + files.indexOf(f) * colW
  const y = (i: number): number => TOP + i * ROW
  const height = TOP + Math.max(1, tracks.length) * ROW + 30

  if (!tracks.length) {
    return (
      <p className="note" style={{ padding: '40px 0', textAlign: 'center' }}>
        No track laid in the last 10 minutes: nobody has edited a file yet.
      </p>
    )
  }

  return (
    <svg
      className="drw"
      viewBox={`0 0 ${VIEW_W} ${height}`}
      width="100%"
      role="img"
      aria-label="Rail diagram of files edited by each session"
    >
      <defs>
        <marker
          id="arrow"
          viewBox="0 0 10 10"
          refX="5"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M0 2 L10 5 L0 8 z" fill="rgba(43,58,85,0.6)" />
        </marker>
      </defs>

      {files.map((f) => (
        <g key={f} transform={`translate(${x(f)} ${TOP - 26}) rotate(-28)`}>
          <text
            fontSize="11"
            fill={shared.has(f) ? 'var(--danger)' : undefined}
            fontWeight={shared.has(f) ? 700 : 400}
          >
            {fileName(f)}
          </text>
        </g>
      ))}

      {files
        .filter((f) => shared.has(f))
        .map((f) => {
          const rows = tracks
            .map((t, i) => (t.editedFiles.includes(f) ? i : -1))
            .filter((i) => i >= 0)
          return (
            <g key={`c-${f}`}>
              <line
                className="conflict"
                x1={x(f)}
                x2={x(f)}
                y1={y(rows[0])}
                y2={y(rows.at(-1) ?? rows[0])}
              />
              <text
                x={x(f) + 8}
                y={y(rows.at(-1) ?? 0) + 24}
                fontSize="10"
                fill="var(--danger)"
                fontWeight="700"
              >
                ⊗ CONFLICT
              </text>
            </g>
          )
        })}

      {tracks.map((t, i) => {
        const xs = t.editedFiles.filter((f) => files.includes(f)).map(x)
        const isSel = t.sessionId === selectedId
        return (
          <g key={t.sessionId} onClick={() => onSelect(t.sessionId)} style={{ cursor: 'pointer' }}>
            <line
              className="rail ghost"
              x1={LEFT - 6}
              x2={VIEW_W - RIGHT + 10}
              y1={y(i)}
              y2={y(i)}
            />
            <line
              className="rail"
              x1={Math.min(...xs)}
              x2={Math.max(...xs)}
              y1={y(i)}
              y2={y(i)}
              strokeWidth={isSel ? 5 : 3}
            />
            <circle
              cx={22}
              cy={y(i)}
              r={6}
              fill={`var(--${t.light === 'working' ? 'go' : t.light === 'waiting' ? 'caution' : 'danger'})`}
            />
            <text x={36} y={y(i) - 4} fontSize="12.5" fontWeight={isSel ? 700 : 500}>
              {t.project.slice(0, 18)}
            </text>
            <text x={36} y={y(i) + 12} fontSize="10" opacity={0.6}>
              {t.source}
            </text>
            {t.editedFiles
              .filter((f) => files.includes(f))
              .map((f) => (
                <circle
                  key={f}
                  className={`station ${shared.has(f) ? '' : 'edit'}`}
                  cx={x(f)}
                  cy={y(i)}
                  r={shared.has(f) ? 8 : 6}
                  stroke={shared.has(f) ? 'var(--danger)' : undefined}
                />
              ))}
          </g>
        )
      })}

      <line className="dim" x1={LEFT} x2={VIEW_W - RIGHT} y1={height - 14} y2={height - 14} />
      <text
        x={(LEFT + VIEW_W - RIGHT) / 2}
        y={height - 20}
        fontSize="10"
        textAnchor="middle"
        opacity={0.7}
      >
        FILES EDITED · LAST 10 MIN
      </text>
    </svg>
  )
}
