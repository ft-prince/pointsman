// One card, opened: what changed in its folder (git), its full run log, and the review actions.

import { useEffect, useId, useState } from 'react'
import type { Card, CardDiff, FeedItem, FeedKind, SessionView } from '../../../shared/types'
import { COLUMN_INFO } from '../board'
import { modelLabel, plainError, timeAgo, usageText } from '../format'
import { feedKeys, feedLineText } from '../monitor'
import { CopyButton } from './CopyButton'
import { Icon, type IconName } from './Icon'

const api = window.pointsman
const LOG_REFRESH_MS = 3000

/** Single-quoted for a POSIX shell (the command is only copied, never run). */
const shellQuote = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`

interface Props {
  card: Card
  session?: SessionView
  now: number
  onOpenTab: (ptyId: string) => void
  onClose: () => void
  onError: (message: string) => void
}

type Tab = 'changes' | 'log'

const KIND_ICON: Record<FeedKind, IconName> = {
  you: 'chat',
  tool: 'terminal',
  error: 'warning',
  said: 'sparkle'
}

function Changes({ card }: { card: Card }): React.JSX.Element {
  const [diff, setDiff] = useState<CardDiff | null>()
  const [error, setError] = useState<string>()
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let live = true
    api.board
      .diff(card.id)
      .then((d) => {
        if (!live) return
        setError(undefined)
        setDiff(d)
      })
      .catch((err: unknown) => live && setError(`Couldn’t read the changes: ${plainError(err)}`))
    return () => {
      live = false
    }
  }, [card.id, card.column, version])
  const load = (): void => setVersion((v) => v + 1)

  if (error) return <p className="error">{error}</p>
  if (diff === undefined) return <p className="note">Reading git…</p>
  if (diff === null)
    return (
      <div className="card-files">
        <p className="note">Not a git folder, so there’s no diff. Files it edited:</p>
        <ul>
          {(card.files ?? []).map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </div>
    )
  const nothing = !diff.stat && diff.untracked.length === 0
  return (
    <div className="card-diff">
      <div className="card-diff-head">
        <span className="note">Since {card.baseCommit?.slice(0, 7)}, committed or not</span>
        <button className="btn quiet" onClick={load}>
          <Icon name="refresh" size={14} /> Refresh
        </button>
      </div>
      {nothing && <p className="note">No changes in the folder.</p>}
      {diff.stat && <pre className="card-stat">{diff.stat}</pre>}
      {diff.untracked.length > 0 && (
        <p className="note">New, not yet tracked: {diff.untracked.join(', ')}</p>
      )}
      {diff.patch && (
        <pre className="card-patch">
          {diff.patch.split('\n').map((line, i) => (
            <span
              key={i}
              className={
                line.startsWith('+') && !line.startsWith('+++')
                  ? 'add'
                  : line.startsWith('-') && !line.startsWith('---')
                    ? 'del'
                    : line.startsWith('@@')
                      ? 'hunk'
                      : undefined
              }
            >
              {line + '\n'}
            </span>
          ))}
        </pre>
      )}
      {diff.truncated && (
        <p className="note">The patch is cut here; open the folder for the rest.</p>
      )}
    </div>
  )
}

function RunLog({ card }: { card: Card }): React.JSX.Element {
  const [items, setItems] = useState<FeedItem[]>()
  const [error, setError] = useState<string>()
  const running = card.column === 'running'
  useEffect(() => {
    if (!card.sessionId) return
    const id = card.sessionId
    let live = true
    const load = (): void =>
      void api.log
        .get(id)
        .then((got) => {
          if (!live) return
          setError(undefined)
          setItems(got)
        })
        .catch((err: unknown) => live && setError(`Couldn’t read the log: ${plainError(err)}`))
    load()
    const timer = running ? setInterval(load, LOG_REFRESH_MS) : undefined
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [card.sessionId, running])

  if (!card.sessionId) return <p className="note">No session yet: its agent hasn’t started.</p>
  if (error) return <p className="error">{error}</p>
  if (!items) return <p className="note">Reading the log…</p>
  const keys = feedKeys(items)
  return (
    <ol className="card-log" aria-label="Run log">
      {items.length === 0 && <li className="note">No steps.</li>}
      {items.map((item, i) => (
        <li key={keys[i]} className={`card-log-line ${item.kind}`}>
          <time className="mono muted">
            {item.at
              ? new Date(item.at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit'
                })
              : ''}
          </time>
          <Icon name={KIND_ICON[item.kind]} size={14} />
          <span>{feedLineText(item)}</span>
        </li>
      ))}
    </ol>
  )
}

export function CardDetail({
  card,
  session,
  now,
  onOpenTab,
  onClose,
  onError
}: Props): React.JSX.Element {
  const titleId = useId()
  const [tab, setTab] = useState<Tab>(card.column === 'review' ? 'changes' : 'log')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const act = (what: string, action: () => Promise<unknown>, close = false): void => {
    setBusy(true)
    action()
      .then(() => close && onClose())
      .catch((err: unknown) => onError(`Couldn't ${what}: ${plainError(err)}`))
      .finally(() => setBusy(false))
  }

  const usage = usageText(card.usage)
  return (
    <div
      className="dlg-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <section
        className="dlg card-detail"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="card-detail-head">
          <span className="stencil">{COLUMN_INFO[card.column].label}</span>
          <h2 id={titleId} className="dlg-title">
            {card.title}
          </h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>
        <p className="card-meta muted">
          {card.project}
          {card.model && ` · ${modelLabel(card.model) ?? card.model}`}
          {card.startedAt && ` · started ${timeAgo(card.startedAt, now)}`}
          {usage && ` · ${usage}`}
          {card.note && ` · ${card.note}`}
        </p>
        {card.branch && (
          <p className="card-branch">
            <span className="muted">
              {card.worktree ? 'Working on branch' : 'Its work is on branch'}
            </span>
            <code>{card.branch}</code>
            {card.column === 'done' && (
              <CopyButton
                quiet
                label="Copy merge command"
                getText={() => `git -C ${shellQuote(card.cwd)} merge ${card.branch}`}
              />
            )}
          </p>
        )}
        <details className="card-task">
          <summary>Task</summary>
          <p>{card.task}</p>
        </details>

        <div className="layout-switch card-tabs" role="tablist">
          {(['changes', 'log'] as Tab[]).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
              {t === 'changes' ? 'Changes' : 'Run log'}
            </button>
          ))}
        </div>
        <div className="card-body">
          {tab === 'changes' ? <Changes card={card} /> : <RunLog card={card} />}
        </div>

        {card.column === 'review' && (
          <form
            className="card-review"
            onSubmit={(e) => {
              e.preventDefault()
              if (note.trim())
                act('send it back', () => api.board.sendBack(card.id, note.trim()), true)
            }}
          >
            <input
              className="input"
              aria-label="Note for its agent"
              placeholder="Not done? Tell its agent what's missing…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <button type="submit" className="btn" disabled={busy || !note.trim()}>
              Send back
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={busy}
              onClick={() => act('accept it', () => api.board.accept(card.id), true)}
            >
              <Icon name="check" size={14} /> Accept
            </button>
          </form>
        )}
        <footer className="dlg-footer">
          {card.column === 'running' && card.ptyId && (
            <button className="btn" onClick={() => onOpenTab(card.ptyId!)}>
              <Icon name="terminal" size={14} /> Open its tab
            </button>
          )}
          {card.column === 'running' && session?.light === 'waiting' && (
            <span className="error">It’s asking you something.</span>
          )}
          {card.column === 'running' && (
            <button
              className="btn quiet"
              disabled={busy}
              onClick={() => act('stop it', () => api.board.stop(card.id))}
            >
              <Icon name="stop" size={14} /> Stop
            </button>
          )}
          {card.column !== 'running' && (
            <button
              className="btn quiet"
              disabled={busy}
              onClick={() => act('remove it', () => api.board.remove(card.id), true)}
            >
              Remove
            </button>
          )}
        </footer>
      </section>
    </div>
  )
}
