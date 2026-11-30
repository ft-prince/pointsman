// The board: tasks as cards, each worked by an agent in a dock tab. Todo → Running → Review → Done; a card moves to
// Review by itself when its agent stops, and only you move it to Done. Autopilots file cards on a schedule.

import { useState } from 'react'
import { CARD_COLUMNS } from '../../../shared/types'
import type { Autopilot, Card, RadarSnapshot, SessionView } from '../../../shared/types'
import { boardSpend, byColumn, COLUMN_INFO, sessionOf } from '../board'
import { cadenceText } from '../cadence'
import { costOf, formatCost } from '../cost'
import { describeTool, modelLabel, plainError, timeAgo } from '../format'
import { CardDetail } from '../components/CardDetail'
import { Icon } from '../components/Icon'

const api = window.pointsman

interface Props {
  snap: RadarSnapshot | null
  onNewCard: () => void
  onNewAutopilot: () => void
  onOpenTab: (ptyId: string) => void
  onError: (message: string) => void
}

/** One line under the title: what it's doing now, or why it's where it is. */
function cardStatus(card: Card, session: SessionView | undefined, now: number): string {
  if (card.column === 'todo') return `Filed ${timeAgo(card.createdAt, now)}`
  if (card.column === 'running') {
    if (!session) return 'Starting…'
    if (session.light === 'waiting') return 'Asking you something'
    if (session.light === 'stuck') return session.stuckReason ?? 'Stuck'
    return session.status === 'busy' ? describeTool(session.lastTool) : 'At its prompt'
  }
  return `${card.note ?? ''}${card.note ? ' · ' : ''}${timeAgo(card.finishedAt, now)}`
}

interface CardProps {
  card: Card
  session?: SessionView
  now: number
  onOpen: () => void
  onError: (message: string) => void
}

function CardItem({ card, session, now, onOpen, onError }: CardProps): React.JSX.Element {
  const [starting, setStarting] = useState(false)
  const cost = costOf(card.usage)
  const needs =
    card.column === 'running' && (session?.light === 'waiting' || session?.light === 'stuck')
  const light = card.column === 'running' ? (session?.light ?? 'idle') : undefined
  return (
    <li className={`bcard ${card.column} ${needs ? 'needs' : ''}`}>
      <button className="bcard-open" onClick={onOpen} aria-label={`Open ${card.title}`}>
        <span className="bcard-title">
          {light && <span className={`lamp ${light}`} aria-hidden="true" />}
          {card.title}
        </span>
        <span className="bcard-status">{cardStatus(card, session, now)}</span>
        <span className="bcard-meta mono">
          {card.project}
          {card.model && ` · ${modelLabel(card.model) ?? card.model}`}
          {cost !== undefined && ` · ≈${formatCost(cost)}`}
          {card.autopilot && ' · autopilot'}
        </span>
      </button>
      {card.column === 'todo' && (
        <button
          className="btn bcard-start"
          disabled={starting}
          onClick={() => {
            setStarting(true)
            api.board
              .start(card.id)
              .catch((err: unknown) => onError(`Couldn’t start it: ${plainError(err)}`))
              .finally(() => setStarting(false))
          }}
        >
          <Icon name="go" size={14} /> Start
        </button>
      )}
    </li>
  )
}

function Autopilots({
  pilots,
  onNew,
  onError
}: {
  pilots: Autopilot[]
  onNew: () => void
  onError: (m: string) => void
}): React.JSX.Element {
  const run = (what: string, p: Promise<unknown>): void =>
    void p.catch((err: unknown) => onError(`Couldn't ${what}: ${plainError(err)}`))
  return (
    <section className="section autopilots" aria-label="Autopilots">
      <header className="section-head">
        <h2>Autopilots</h2>
        <span className="note">
          Cards filed and started on a schedule, while Pointsman is open.
        </span>
        <span className="end">
          <button className="btn" onClick={onNew}>
            <Icon name="plus" size={14} /> New autopilot
          </button>
        </span>
      </header>
      {pilots.length > 0 && (
        <ul className="ap-list">
          {pilots.map((a) => (
            <li key={a.id} className={`ap-row ${a.enabled ? '' : 'off'}`}>
              <span className="ap-title">{a.title}</span>
              <span className="mono muted">{a.project}</span>
              <span className="ap-when">{cadenceText(a)}</span>
              <span className="muted">
                {a.lastRunAt ? `last ran ${new Date(a.lastRunAt).toLocaleString()}` : 'not run yet'}
              </span>
              <span className="ap-actions">
                <label className="ap-toggle">
                  <input
                    type="checkbox"
                    checked={a.enabled}
                    onChange={(e) =>
                      run('change it', api.autopilots.setEnabled(a.id, e.target.checked))
                    }
                  />
                  On
                </label>
                <button
                  className="btn quiet"
                  onClick={() => run('run it', api.autopilots.runNow(a.id))}
                >
                  Run now
                </button>
                <button
                  className="icon-btn"
                  aria-label={`Remove ${a.title}`}
                  onClick={() => run('remove it', api.autopilots.remove(a.id))}
                >
                  <Icon name="close" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function Board({
  snap,
  onNewCard,
  onNewAutopilot,
  onOpenTab,
  onError
}: Props): React.JSX.Element {
  const [openId, setOpenId] = useState<string>()
  const cards = snap?.cards ?? []
  const sessions = snap?.sessions ?? []
  const now = snap?.at ?? 0
  const cols = byColumn(cards)
  const spend = boardSpend(cards)
  const open = cards.find((c) => c.id === openId)

  return (
    <div className="page-inner board-page">
      <div className="view-top">
        <h1 className="page-title">Board</h1>
        <p className="note">File a task, an agent takes it, you review what comes back.</p>
        <span className="end">
          <button className="btn primary" onClick={onNewCard}>
            <Icon name="plus" size={14} /> New card
          </button>
        </span>
      </div>
      {spend.total !== undefined && (
        <p
          className="board-spend"
          title="Estimated at list prices from the tokens each card's agent used"
        >
          <span className="stencil">Spent</span> ≈{formatCost(spend.total)}
          {spend.projects.length > 1 &&
            spend.projects.map(([p, usd]) => (
              <span key={p} className="muted">
                {' '}
                · {p} ≈{formatCost(usd)}
              </span>
            ))}
        </p>
      )}

      <div className="board-cols">
        {CARD_COLUMNS.map((col) => (
          <section key={col} className={`bcol ${col}`} aria-label={COLUMN_INFO[col].label}>
            <h2 className="bcol-head">
              <span className="stencil">{COLUMN_INFO[col].label}</span>
              <span className="count">{cols[col].length}</span>
            </h2>
            <ul className="bcol-list">
              {cols[col].length === 0 && (
                <li className="note bcol-empty">{COLUMN_INFO[col].empty}</li>
              )}
              {cols[col].map((c) => (
                <CardItem
                  key={c.id}
                  card={c}
                  session={sessionOf(c, sessions)}
                  now={now}
                  onOpen={() => setOpenId(c.id)}
                  onError={onError}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>

      <Autopilots pilots={snap?.autopilots ?? []} onNew={onNewAutopilot} onError={onError} />

      {open && (
        <CardDetail
          card={open}
          session={sessionOf(open, sessions)}
          now={now}
          onOpenTab={(id) => {
            setOpenId(undefined)
            onOpenTab(id)
          }}
          onClose={() => setOpenId(undefined)}
          onError={onError}
        />
      )}
    </div>
  )
}
