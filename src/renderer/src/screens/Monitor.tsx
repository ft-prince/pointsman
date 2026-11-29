import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FeedItem, FeedKind, RadarSnapshot, SessionView } from '../../../shared/types'
import { Icon, type IconName } from '../components/Icon'
import { describeState, modelLabel, needsYou, timeAgo } from '../format'
import {
  feedKeys,
  feedLineText,
  filterSessions,
  plainError,
  sortForMonitor,
  type MonitorFilter
} from '../monitor'
import '../styles/monitor.css'

interface Props {
  snap: RadarSnapshot | null
  go: (s: SessionView) => void
  /** shows a toast */
  onError: (message: string) => void
  /** the List / Wall switch, shown top right */
  switcher: React.ReactNode
}

const MAX_ORDER = 2000
const SENT_MS = 2000
/** px from the bottom that still counts as "following the feed" */
const STICK_PX = 24
const QUICK_ORDERS = ['Continue', 'Run the tests', "Explain what you're doing"] as const

export function Monitor({ snap, go, onError, switcher }: Props): React.JSX.Element {
  const [filter, setFilter] = useState<MonitorFilter>('all')
  if (!snap)
    return (
      <div className="mon">
        <p className="note empty">Looking for running agents…</p>
      </div>
    )
  if (snap.sessions.length === 0)
    return (
      <div className="mon">
        <div className="empty">
          <h2>No agents running</h2>
          <p>Start one in a project folder and it shows up here.</p>
        </div>
      </div>
    )
  const shown = sortForMonitor(filterSessions(snap.sessions, filter))
  return (
    <div className="mon">
      <header className="mon-top">
        <h1 className="page-title">Agents</h1>
        <p className="note">Live. Type an order to send it straight to that agent.</p>
        <span className="mon-filter">
          <FilterButton label="All" value="all" filter={filter} setFilter={setFilter} />
          <FilterButton label="Needs you" value="needs-you" filter={filter} setFilter={setFilter} />
          {switcher}
        </span>
      </header>
      {shown.length === 0 ? (
        <p className="note">Nobody needs you right now.</p>
      ) : (
        <div className="mon-grid">
          {shown.map((s) => (
            <Tile key={s.sessionId} s={s} now={snap.at} go={go} onError={onError} />
          ))}
        </div>
      )}
    </div>
  )
}

interface FilterButtonProps {
  label: string
  value: MonitorFilter
  filter: MonitorFilter
  setFilter: (f: MonitorFilter) => void
}

function FilterButton({ label, value, filter, setFilter }: FilterButtonProps): React.JSX.Element {
  const pressed = filter === value
  return (
    <button
      className="btn quiet"
      aria-pressed={pressed}
      style={pressed ? { background: 'var(--hover)', color: 'var(--ink)' } : undefined}
      onClick={() => setFilter(value)}
    >
      {label}
    </button>
  )
}

interface TileProps {
  s: SessionView
  now: number
  go: (s: SessionView) => void
  onError: (message: string) => void
}

function Tile({ s, now, go, onError }: TileProps): React.JSX.Element {
  const hot = needsYou(s)
  const [word, rest] = describeState(s)
  const sub = [s.project, modelLabel(s.model)].filter(Boolean).join(' · ')
  return (
    <article
      className={`mon-tile ${s.light} ${hot ? 'hot' : ''}`}
      aria-label={`${s.name}: ${word}${rest ? ` ${rest}` : ''}`}
    >
      <div className="mon-head">
        <span className={`lamp ${s.light}`} />
        <span className="mon-name" title={s.name}>
          {s.name}
        </span>
        <span className="mon-sub" title={sub}>
          {sub}
        </span>
        <span className="mon-ago">{timeAgo(s.lastActivityAt, now)}</span>
        <button
          className={`btn ${hot ? 'hot' : ''}`}
          title={s.source === 'terminal' ? 'Open its terminal tab' : 'Open its window'}
          aria-label={`Go to ${s.name}`}
          onClick={() => go(s)}
        >
          Go <Icon name="go" size={14} />
        </button>
      </div>
      <p className="mon-state" title={rest || word}>
        <b>{word}</b>
        {rest && ` ${rest}`}
      </p>
      <Feed name={s.name} items={s.recent ?? []} />
      {s.source === 'desktop' ? (
        <p className="note">Orders can&apos;t be typed into the desktop app. Use Go to open it.</p>
      ) : (
        <OrderBar s={s} onError={onError} />
      )}
    </article>
  )
}

const KIND_ICON: Record<FeedKind, IconName> = {
  you: 'chat',
  tool: 'terminal',
  error: 'warning',
  said: 'sparkle'
}

const lineTitle = (item: FeedItem): string =>
  item.at ? `${item.text}\n${new Date(item.at).toLocaleTimeString()}` : item.text

/** The tile's screen: the last steps, newest at the bottom, following new ones unless you scrolled up. */
function Feed({ name, items }: { name: string; items: FeedItem[] }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  const lastText = items.at(-1)?.text
  useLayoutEffect(() => {
    const el = box.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [items.length, lastText])
  const onScroll = (): void => {
    const el = box.current
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_PX
  }
  const keys = feedKeys(items)
  return (
    <div
      className="mon-feed"
      ref={box}
      onScroll={onScroll}
      role="log"
      aria-live="off"
      aria-label={`What ${name} is doing`}
      tabIndex={0}
    >
      {items.length === 0 && <p className="note">No steps yet.</p>}
      {items.map((item, i) => (
        <div
          key={keys[i]}
          className={`mon-line ${item.kind} ${i === items.length - 1 ? 'mon-new' : ''}`}
          title={lineTitle(item)}
        >
          <Icon name={KIND_ICON[item.kind]} />
          <span className="mon-text">{feedLineText(item)}</span>
        </div>
      ))}
    </div>
  )
}

function OrderBar({
  s,
  onError
}: {
  s: SessionView
  onError: (message: string) => void
}): React.JSX.Element {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  useEffect(() => {
    if (!sent) return
    const t = setTimeout(() => setSent(false), SENT_MS)
    return () => clearTimeout(t)
  }, [sent])

  const send = async (order: string): Promise<void> => {
    const trimmed = order.trim()
    if (!trimmed || sending) return
    setSending(true)
    try {
      await window.pointsman.sessions.send(s.sessionId, trimmed)
      setText('')
      setSent(true)
    } catch (err) {
      onError(plainError(err))
    } finally {
      setSending(false)
    }
  }

  const quick = (order: string): void => {
    setText(order)
    void send(order)
  }

  return (
    <form
      className="mon-order"
      onSubmit={(e) => {
        e.preventDefault()
        void send(text)
      }}
    >
      <div className="mon-chips">
        {QUICK_ORDERS.map((order) => (
          <button
            key={order}
            type="button"
            className="btn quiet mon-chip"
            disabled={sending}
            aria-label={`Send "${order}" to ${s.name}`}
            onClick={() => quick(order)}
          >
            {order}
          </button>
        ))}
        {sent && (
          <span className="mon-sent" role="status">
            Sent
          </span>
        )}
      </div>
      <div className="mon-send">
        <input
          className="input"
          value={text}
          maxLength={MAX_ORDER}
          placeholder="Tell it what to do next…"
          aria-label={`Order for ${s.name}`}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="btn primary" type="submit" disabled={!text.trim() || sending}>
          Send
        </button>
      </div>
    </form>
  )
}
