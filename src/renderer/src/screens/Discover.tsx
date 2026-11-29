import { useEffect, useRef, useState } from 'react'
import type { RepoFilter, RepoHit, SearchKind, TrendingTopic } from '../../../shared/types'
import { Icon } from '../components/Icon'
import { RepoFilters } from '../components/RepoFilters'

interface Props {
  onAskAssistant: (prompt: string) => void
}

const COPIED_MS = 2000
const MAX_QUERY_LENGTH = 100
const GH_ERROR = "Couldn't reach GitHub. Is the GitHub CLI (gh) installed and signed in?"

const TOPICS: { id: TrendingTopic; label: string; kind: SearchKind }[] = [
  { id: 'plugins', label: 'Plugins', kind: 'plugin' },
  { id: 'skills', label: 'Skills', kind: 'skill' },
  { id: 'mcp', label: 'MCP servers', kind: 'mcp' },
  { id: 'agents', label: 'Coding agents', kind: 'plugin' }
]

/** Famous first by default; the filter row narrows it (newer, smaller, one language). */
const DEFAULT_FILTER: RepoFilter = { sort: 'stars', minStars: 0 }
const DEFAULT_DAYS = 7

const ROW_COLUMNS = 'minmax(0, 1fr) auto'
const SMALL_MUTED: React.CSSProperties = { fontSize: 12 }
const CLAMP_2: React.CSSProperties = {
  color: 'var(--ink-2)',
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden'
}
const PRESSED: React.CSSProperties = { background: 'var(--hover)', color: 'var(--ink)' }
const PAD: React.CSSProperties = { padding: '11px 4px' }

const UNITS: { ms: number; name: string }[] = [
  { ms: 365 * 24 * 3600_000, name: 'year' },
  { ms: 30 * 24 * 3600_000, name: 'month' },
  { ms: 24 * 3600_000, name: 'day' },
  { ms: 3600_000, name: 'hour' },
  { ms: 60_000, name: 'minute' }
]

function updatedText(iso: string, now = Date.now()): string {
  const then = Date.parse(iso)
  if (Number.isNaN(then)) return ''
  const elapsed = Math.max(0, now - then)
  const unit = UNITS.find((u) => elapsed >= u.ms)
  if (!unit) return 'updated just now'
  const n = Math.floor(elapsed / unit.ms)
  return `updated ${n} ${unit.name}${n === 1 ? '' : 's'} ago`
}

const askForTask = (q: string): string =>
  `Find the best plugin, skill or MCP server for this task: "${q}". Check GitHub and the web, ` +
  'compare the top 3 in one line each, then tell me which one to install and the exact command. ' +
  "Don't install anything until I say yes."

const askAboutRepo = (fullName: string): string =>
  `Look at https://github.com/${fullName}. Is it useful for the projects I work on? ` +
  'If yes, tell me the exact install command and wait for my yes before installing.'

export function Discover({ onAskAssistant }: Props): React.JSX.Element {
  const [filter, setFilter] = useState<RepoFilter>(DEFAULT_FILTER)
  return (
    <div className="page-inner">
      <div style={{ display: 'grid', gap: 2, marginTop: 8 }}>
        <h1 className="page-title">Discover</h1>
        <p className="note">
          New plugins, skills and tools, and a quick way to find one for a task.
        </p>
      </div>
      <FindForTask onAsk={onAskAssistant} filter={filter} setFilter={setFilter} />
      <Trending onAsk={onAskAssistant} filter={filter} setFilter={setFilter} />
    </div>
  )
}

function SectionHead({ title, end }: { title: string; end?: React.ReactNode }): React.JSX.Element {
  return (
    <div className="section-head">
      <h2>{title}</h2>
      {end && <div className="end">{end}</div>}
    </div>
  )
}

interface FilterProps {
  onAsk: (prompt: string) => void
  filter: RepoFilter
  setFilter: (f: RepoFilter) => void
}

function FindForTask({ onAsk, filter, setFilter }: FilterProps): React.JSX.Element {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<RepoHit[] | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState('')
  const query = q.trim()

  const ask = (e: React.FormEvent): void => {
    e.preventDefault()
    if (query) onAsk(askForTask(query))
  }

  const searchGitHub = async (using: RepoFilter = filter): Promise<void> => {
    if (!query) return
    setIsBusy(true)
    setError('')
    try {
      setHits(await window.pointsman.toolbox.search('plugin', query, using))
    } catch (err) {
      console.error('pointsman: GitHub search failed', err)
      setError(GH_ERROR)
    } finally {
      setIsBusy(false)
    }
  }

  const searchGoogle = async (): Promise<void> => {
    if (!query) return
    setError('')
    try {
      await window.pointsman.discover.webSearch(query)
    } catch (err) {
      console.error('pointsman: web search failed', err)
      setError("Couldn't open the browser.")
    }
  }

  return (
    <section className="section">
      <SectionHead title="Find something for a task" />
      <form onSubmit={ask} style={{ display: 'flex', alignItems: 'center', gap: 8, ...PAD }}>
        <input
          className="input"
          style={{ flex: 1 }}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="What do you need? e.g. test my React app in a real browser"
          aria-label="What do you need?"
          maxLength={MAX_QUERY_LENGTH}
        />
        <button className="btn primary" type="submit" disabled={!query}>
          <Icon name="chat" /> Ask the assistant
        </button>
        <button
          className="btn"
          type="button"
          onClick={() => void searchGitHub()}
          disabled={!query || isBusy}
        >
          <Icon name="search" /> {isBusy ? 'Searching…' : 'Search GitHub'}
        </button>
        <button className="btn quiet" type="button" onClick={searchGoogle} disabled={!query}>
          <Icon name="external" /> Search Google
        </button>
      </form>
      {error && (
        <p className="error" style={{ padding: '0 4px 8px' }}>
          {error}
        </p>
      )}
      {hits && (
        <RepoFilters
          filter={filter}
          onChange={(f) => {
            setFilter(f)
            void searchGitHub(f)
          }}
        />
      )}
      {hits && hits.length === 0 && (
        <p className="note" style={PAD}>
          No repositories found. Try fewer words or looser filters.
        </p>
      )}
      {hits?.map((h) => (
        <RepoRow key={h.fullName} hit={h} kind="plugin" onAsk={onAsk} />
      ))}
    </section>
  )
}

function Toggle({
  isPressed,
  label,
  onClick
}: {
  isPressed: boolean
  label: string
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      className="btn quiet"
      aria-pressed={isPressed}
      style={isPressed ? PRESSED : undefined}
      onClick={onClick}
    >
      {label}
    </button>
  )
}

interface TrendingResult {
  key: string
  hits: RepoHit[]
  error: string
}

function Trending({ onAsk, filter, setFilter }: FilterProps): React.JSX.Element {
  const [topic, setTopic] = useState<TrendingTopic>('plugins')
  const [days, setDays] = useState(DEFAULT_DAYS)
  const [result, setResult] = useState<TrendingResult | null>(null)
  const key = `${topic}:${days}:${filter.sort}:${filter.minStars}:${filter.language ?? ''}`

  useEffect(() => {
    let isCurrent = true
    window.pointsman.discover
      .trending(topic, days, filter)
      .then((found) => {
        if (isCurrent) setResult({ key, hits: found, error: '' })
      })
      .catch((err: unknown) => {
        console.error('pointsman: trending failed', err)
        if (isCurrent) setResult({ key, hits: [], error: GH_ERROR })
      })
    return () => {
      isCurrent = false
    }
  }, [topic, days, filter, key])

  const kind = TOPICS.find((t) => t.id === topic)?.kind ?? 'plugin'
  // a result for an older topic or range is stale: show loading until the current one arrives
  const current = result?.key === key ? result : null
  const isLoading = current === null
  const error = current?.error ?? ''
  const hits = current && !current.error ? current.hits : null

  return (
    <section className="section">
      <SectionHead
        title="Trending"
        end={
          <>
            <span role="group" aria-label="Topic" style={{ display: 'inline-flex', gap: 2 }}>
              {TOPICS.map((t) => (
                <Toggle
                  key={t.id}
                  label={t.label}
                  isPressed={topic === t.id}
                  onClick={() => setTopic(t.id)}
                />
              ))}
            </span>
          </>
        }
      />
      <RepoFilters filter={filter} onChange={setFilter} days={days} onDays={setDays} />
      {isLoading && (
        <p className="note" style={PAD}>
          Looking at GitHub…
        </p>
      )}
      {error && (
        <p className="error" style={PAD}>
          {error}
        </p>
      )}
      {hits && hits.length === 0 && (
        <p className="note" style={PAD}>
          Nothing matches these filters. Try fewer stars or a longer range.
        </p>
      )}
      {hits?.map((h) => (
        <RepoRow key={h.fullName} hit={h} kind={kind} onAsk={onAsk} />
      ))}
    </section>
  )
}

function RepoRow({
  hit,
  kind,
  onAsk
}: {
  hit: RepoHit
  kind: SearchKind
  onAsk: (prompt: string) => void
}): React.JSX.Element {
  return (
    <div className="list-row" style={{ gridTemplateColumns: ROW_COLUMNS }}>
      <span style={{ display: 'grid', gap: 2, minWidth: 0 }}>
        <span
          style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}
          title={hit.fullName}
        >
          {hit.fullName}
        </span>
        <span style={CLAMP_2} title={hit.description}>
          {hit.description || 'No description.'}
        </span>
        <span className="muted" style={SMALL_MUTED}>
          {hit.stars.toLocaleString()} {hit.stars === 1 ? 'star' : 'stars'} ·{' '}
          {updatedText(hit.updatedAt)}
        </span>
      </span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6, justifySelf: 'end' }}>
        <a className="btn quiet" href={hit.url} target="_blank" rel="noreferrer">
          <Icon name="external" /> Read
        </a>
        <CopyButton
          label="Copy install"
          getText={() => window.pointsman.toolbox.installCommand(kind, hit.fullName)}
        />
        <button
          className="btn quiet"
          type="button"
          onClick={() => onAsk(askAboutRepo(hit.fullName))}
        >
          <Icon name="chat" /> Ask about it
        </button>
      </span>
    </div>
  )
}

/** A button that copies a command to the clipboard. Nothing ever runs it. */
function CopyButton({
  label,
  getText
}: {
  label: string
  getText: () => string | Promise<string>
}): React.JSX.Element {
  const [message, setMessage] = useState('')
  const [isFailed, setIsFailed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )

  const flash = (text: string, isError: boolean): void => {
    if (timer.current) clearTimeout(timer.current)
    setMessage(text)
    setIsFailed(isError)
    timer.current = setTimeout(() => setMessage(''), COPIED_MS)
  }

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(await getText())
      flash('Copied. Paste it in a terminal.', false)
    } catch (err) {
      console.error('pointsman: copy failed', err)
      flash("Couldn't copy the command.", true)
    }
  }

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      {message && <span className={isFailed ? 'error' : 'note'}>{message}</span>}
      <button className="btn" type="button" onClick={copy}>
        <Icon name="copy" /> {label}
      </button>
    </span>
  )
}
