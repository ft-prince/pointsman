import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FeedItem, FeedKind, PtyInfo, RadarSnapshot, SessionView } from '../../../shared/types'
import { Icon, type IconName } from '../components/Icon'
import { CopyBrief } from '../components/CopyBrief'
import { LiveScreen } from '../components/LiveScreen'
import { planProgress } from '../brief'
import { PlansContext } from '../hooks'
import { EndButton } from './Agents'
import { describeState, modelLabel, needsYou, plainError, timeAgo, usageText } from '../format'
import {
  isDelivered,
  feedKeys,
  feedLineText,
  filterSessions,
  sortForMonitor,
  type MonitorFilter
} from '../monitor'
import '../styles/monitor.css'

interface Props {
  snap: RadarSnapshot | null
  go: (s: SessionView) => void
  end: (s: SessionView) => void
  /** shows a toast */
  onError: (message: string) => void
  /** the List / Wall switch, shown top right */
  switcher: React.ReactNode
  /** shown above the tiles (the commander's orders) */
  above?: React.ReactNode
  /** dock tabs: an agent running in one gets a live screen */
  ptys: PtyInfo[]
  openTab: (ptyId: string) => void
}

const MAX_ORDER = 2000
/** How long "Delivered" stays, and how long to wait for an order to show up before saying it hasn't. */
const DELIVERED_MS = 4000
const UNSEEN_MS = 20_000
const clock = (): number => Date.now()
/** px from the bottom that still counts as "following the feed" */
const STICK_PX = 24
const QUICK_ORDERS = ['Continue', 'Run the tests', "Explain what you're doing"] as const

export function Monitor({
  snap,
  go,
  end,
  onError,
  switcher,
  above,
  ptys,
  openTab
}: Props): React.JSX.Element {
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
      {above}
      {shown.length === 0 ? (
        <p className="note">Nobody needs you right now.</p>
      ) : (
        <div className="mon-grid">
          {shown.map((s) => (
            <Tile
              key={s.sessionId}
              s={s}
              now={snap.at}
              go={go}
              end={end}
              onError={onError}
              // agents started from Pointsman are exec'd, so the session pid is the tab's pid
              ptyId={ptys.find((p) => p.pid === s.pid)?.id}
              openTab={openTab}
            />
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
  end: (s: SessionView) => void
  onError: (message: string) => void
  ptyId?: string
  openTab: (ptyId: string) => void
}

function Tile({ s, now, go, end, onError, ptyId, openTab }: TileProps): React.JSX.Element {
  const [steps, setSteps] = useState(false)
  const progress = planProgress(useContext(PlansContext).find((p) => p.sessionId === s.sessionId))
  const hot = needsYou(s)
  const [word, rest] = describeState(s)
  const sub = [s.project, modelLabel(s.model), usageText(s.usage)].filter(Boolean).join(' · ')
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
        <CopyBrief s={s} compact />
        <EndButton s={s} end={end} />
      </div>
      <p className="mon-state" title={rest || word}>
        <b>{word}</b>
        {rest && ` ${rest}`}
        {progress && <span className="muted"> · tasks {progress}</span>}
      </p>
      {ptyId && (
        <span className="layout-switch mon-view-switch" role="radiogroup" aria-label="Show">
          <button role="radio" aria-checked={!steps} onClick={() => setSteps(false)}>
            <Icon name="terminal" size={14} /> Screen
          </button>
          <button role="radio" aria-checked={steps} onClick={() => setSteps(true)}>
            <Icon name="list" size={14} /> Steps
          </button>
        </span>
      )}
      {ptyId && !steps ? (
        <LiveScreen ptyId={ptyId} name={s.name} onOpen={() => openTab(ptyId)} />
      ) : (
        <Feed name={s.name} items={s.recent ?? []} />
      )}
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

type Delivery =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'waiting'; text: string; at: number }
  | { kind: 'delivered'; text: string }
  | { kind: 'unseen'; text: string }

export function OrderBar({
  s,
  onError
}: {
  s: SessionView
  onError: (message: string) => void
}): React.JSX.Element {
  const [text, setText] = useState('')
  const [delivery, setDelivery] = useState<Delivery>({ kind: 'idle' })
  const sending = delivery.kind === 'sending'
  const recent = s.recent ?? []

  // waiting shows as delivered as soon as the order is in its history; it clears after a moment,
  // and a waiting order that never shows up turns into "unseen"
  const arrived = delivery.kind === 'waiting' && isDelivered(delivery.text, delivery.at, recent)
  const shown: Delivery =
    delivery.kind === 'waiting' && arrived ? { kind: 'delivered', text: delivery.text } : delivery
  useEffect(() => {
    if (delivery.kind !== 'waiting') return
    const next: Delivery = arrived ? { kind: 'idle' } : { kind: 'unseen', text: delivery.text }
    const t = setTimeout(() => setDelivery(next), arrived ? DELIVERED_MS : UNSEEN_MS)
    return () => clearTimeout(t)
  }, [delivery, arrived])

  const send = async (order: string): Promise<void> => {
    const trimmed = order.trim()
    if (!trimmed || sending) return
    setDelivery({ kind: 'sending' })
    try {
      await window.pointsman.sessions.send(s.sessionId, trimmed)
      setText('')
      setDelivery({ kind: 'waiting', text: trimmed, at: clock() })
    } catch (err) {
      setDelivery({ kind: 'idle' })
      onError(plainError(err, 'Could not send the order.'))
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
      </div>
      <DeliveryLine d={shown} />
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

/** What happened to the last order, in plain words. */
function DeliveryLine({ d }: { d: Delivery }): React.JSX.Element | null {
  if (d.kind === 'idle') return null
  const quote = 'text' in d ? `“${d.text.length > 48 ? `${d.text.slice(0, 47)}…` : d.text}”` : ''
  const line: Record<Exclude<Delivery['kind'], 'idle'>, [IconName | null, string]> = {
    sending: [null, 'Sending…'],
    waiting: [null, `Sent ${quote}. Waiting for it to show up in its history…`],
    delivered: ['check', `Delivered: it got ${quote}`],
    unseen: [
      'warning',
      `Sent ${quote}, but it hasn't shown up yet. It may be busy or asking you something; check with Go.`
    ]
  }
  const [icon, words] = line[d.kind]
  return (
    <p className={`mon-delivery ${d.kind}`} role="status">
      {icon && <Icon name={icon} size={14} />}
      {words}
    </p>
  )
}
