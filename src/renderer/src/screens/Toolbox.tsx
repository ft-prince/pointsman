import { useState } from 'react'
import type { Inventory, RepoHit, SearchKind } from '../../../shared/types'
import { CopyButton } from '../components/CopyButton'
import { Icon } from '../components/Icon'
import '../styles/screens.css'

interface Props {
  inventory: Inventory | null
  rescan: () => void
}

const ELLIPSIS: React.CSSProperties = {
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap'
}
const SMALL_MUTED: React.CSSProperties = { fontSize: 12 }

export function Toolbox({ inventory, rescan }: Props): React.JSX.Element {
  return (
    <div className="page-inner reg-screen">
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 20 }}>
        <div style={{ display: 'grid', gap: 2 }}>
          <h1 className="page-title">Tools</h1>
          <p className="note">
            {inventory
              ? `Scanned ${inventory.scannedFiles.toLocaleString()} sessions from the last ${inventory.scanDays} days`
              : 'Scanning your history…'}
          </p>
        </div>
        <button className="btn" onClick={rescan} style={{ marginLeft: 'auto' }}>
          <Icon name="refresh" /> Rescan
        </button>
      </div>

      {!inventory && (
        <p className="note" style={{ marginTop: 28 }}>
          Reading your skills, plugins and history…
        </p>
      )}
      {inventory && (
        <>
          <Missing inv={inventory} />
          <Skills inv={inventory} />
          <Plugins inv={inventory} />
          <Mcp inv={inventory} />
        </>
      )}
      <Find />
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

/** "used 12 times", with the number set as a register numeral */
function Times({ n, verb }: { n: number; verb: string }): React.JSX.Element {
  return (
    <>
      {verb} <span className="num">{n.toLocaleString()}</span> {n === 1 ? 'time' : 'times'}
    </>
  )
}

function Missing({ inv }: { inv: Inventory }): React.JSX.Element | null {
  if (inv.missing.length === 0) return null
  const columns = 'minmax(100px, 160px) 140px minmax(0, 1fr) auto'
  return (
    <section className="section">
      <SectionHead title="Missing tools" />
      {inv.missing.map((m) => (
        <div key={m.tool} className="list-row" style={{ gridTemplateColumns: columns }}>
          <span className="mono" style={{ ...ELLIPSIS, fontWeight: 600 }}>
            {m.tool}
          </span>
          <span className="muted">
            <Times n={m.count} verb="not found" />
          </span>
          <span className="mono" style={{ ...ELLIPSIS, color: 'var(--ink-2)' }} title={m.install}>
            {m.install}
          </span>
          <CopyButton label="Copy command" getText={() => m.install} />
        </div>
      ))}
    </section>
  )
}

function Skills({ inv }: { inv: Inventory }): React.JSX.Element {
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const skills = inv.skills
    .filter(
      (s) => !needle || `${s.name} ${s.description} ${s.source}`.toLowerCase().includes(needle)
    )
    .sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name))
  const columns = 'minmax(140px, 220px) minmax(0, 1fr) minmax(80px, 140px) 110px'

  return (
    <section className="section">
      <SectionHead
        title="Skills"
        end={
          <input
            className="input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter skills"
            aria-label="Filter skills"
            maxLength={100}
            style={{ width: 220 }}
          />
        }
      />
      {skills.length === 0 && (
        <p className="note" style={{ padding: '11px 4px' }}>
          {needle ? 'No skills match that filter.' : 'No skills installed.'}
        </p>
      )}
      {skills.map((s) => (
        <div
          key={`${s.source}/${s.name}`}
          className="list-row"
          style={{ gridTemplateColumns: columns }}
        >
          <span style={{ ...ELLIPSIS, fontWeight: 600 }}>{s.name}</span>
          <span style={{ ...ELLIPSIS, color: 'var(--ink-2)' }} title={s.description}>
            {s.description}
          </span>
          <span className="muted" style={{ ...ELLIPSIS, ...SMALL_MUTED }}>
            {s.source}
          </span>
          <span className={s.uses ? undefined : 'muted'} style={{ textAlign: 'right' }}>
            {s.uses ? <Times n={s.uses} verb="used" /> : 'never used'}
          </span>
        </div>
      ))}
    </section>
  )
}

function Plugins({ inv }: { inv: Inventory }): React.JSX.Element {
  const isIdle = (id: string, enabled: boolean, skillCount: number): boolean =>
    enabled && skillCount > 0 && !inv.skills.some((s) => s.source === id && s.uses > 0)
  const columns = 'minmax(0, 1fr) 150px 36px auto'

  return (
    <section className="section">
      <SectionHead title="Plugins" />
      {inv.plugins.length === 0 && (
        <p className="note" style={{ padding: '11px 4px' }}>
          No plugins installed.
        </p>
      )}
      {inv.plugins.map((p) => (
        <div key={p.id} className="list-row" style={{ gridTemplateColumns: columns }}>
          <span style={{ ...ELLIPSIS, fontWeight: 600 }}>{p.id}</span>
          <span className="muted" style={SMALL_MUTED}>
            <span className="num">v{p.version}</span>, <span className="num">{p.skills}</span>{' '}
            {p.skills === 1 ? 'skill' : 'skills'}
          </span>
          <span className={p.enabled ? undefined : 'muted'}>{p.enabled ? 'On' : 'Off'}</span>
          {isIdle(p.id, p.enabled, p.skills) ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: 10, justifySelf: 'end' }}>
              <span className="muted" style={SMALL_MUTED}>
                None of its skills ran. It may still work through hooks.
              </span>
              <CopyButton
                quiet
                label="Copy turn-off command"
                getText={() => `claude plugin disable ${p.id}`}
              />
            </span>
          ) : (
            <span />
          )}
        </div>
      ))}
    </section>
  )
}

function Mcp({ inv }: { inv: Inventory }): React.JSX.Element {
  return (
    <section className="section">
      <SectionHead title="MCP servers" />
      {inv.mcp.length === 0 ? (
        <p className="note" style={{ padding: '11px 4px' }}>
          No MCP servers configured.
        </p>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '12px 4px' }}>
          {inv.mcp.map((m) => (
            <span key={`${m.source}/${m.name}`} className="chip" title={m.source}>
              {m.name}
            </span>
          ))}
        </div>
      )}
    </section>
  )
}

const KINDS: { id: SearchKind; label: string }[] = [
  { id: 'skill', label: 'Skills' },
  { id: 'plugin', label: 'Plugins' },
  { id: 'mcp', label: 'MCP servers' }
]

function Find(): React.JSX.Element {
  const [kind, setKind] = useState<SearchKind>('skill')
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<RepoHit[] | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState('')

  const search = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const query = q.trim()
    if (!query) return
    setIsBusy(true)
    setError('')
    try {
      setHits(await window.pointsman.toolbox.search(kind, query))
    } catch (err) {
      console.error('pointsman: search failed', err)
      setError('Search failed. Is the GitHub CLI (gh) installed and signed in?')
    } finally {
      setIsBusy(false)
    }
  }

  const columns = 'minmax(160px, 260px) minmax(0, 1fr) 90px 120px auto'

  return (
    <section className="section">
      <SectionHead title="Find more on GitHub" />
      <form
        onSubmit={search}
        style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 4px' }}
      >
        <span style={{ display: 'inline-flex', gap: 2 }} role="group" aria-label="What to find">
          {KINDS.map((k) => (
            <button
              type="button"
              key={k.id}
              className="btn quiet"
              aria-pressed={kind === k.id}
              style={
                kind === k.id ? { background: 'var(--hover)', color: 'var(--ink)' } : undefined
              }
              onClick={() => {
                setKind(k.id)
                setHits(null)
              }}
            >
              {k.label}
            </button>
          ))}
        </span>
        <input
          className="input"
          style={{ flex: 1 }}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="What do you need? e.g. pdf, postgres, playwright"
          aria-label="Search GitHub"
          maxLength={100}
        />
        <button className="btn primary" type="submit" disabled={isBusy}>
          <Icon name="search" /> {isBusy ? 'Searching…' : 'Search'}
        </button>
      </form>
      {error && (
        <p className="error" style={{ padding: '0 4px 8px' }}>
          {error}
        </p>
      )}
      {hits && hits.length === 0 && (
        <p className="note" style={{ padding: '0 4px 8px' }}>
          No repositories found. Try fewer words.
        </p>
      )}
      {hits?.map((h) => (
        <div key={h.fullName} className="list-row" style={{ gridTemplateColumns: columns }}>
          <span style={{ ...ELLIPSIS, fontWeight: 600 }} title={h.fullName}>
            {h.fullName}
          </span>
          <span style={{ ...ELLIPSIS, color: 'var(--ink-2)' }} title={h.description}>
            {h.description || 'No description.'}
          </span>
          <span className="muted" style={SMALL_MUTED}>
            <span className="num">{h.stars.toLocaleString()}</span>{' '}
            {h.stars === 1 ? 'star' : 'stars'}
          </span>
          <span className="muted" style={SMALL_MUTED}>
            updated <span className="num">{h.updatedAt.slice(0, 10)}</span>
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, justifySelf: 'end' }}>
            <a className="btn quiet" href={h.url} target="_blank" rel="noreferrer">
              <Icon name="external" /> Read
            </a>
            <CopyButton
              label="Copy install command"
              getText={() => window.pointsman.toolbox.installCommand(kind, h.fullName)}
            />
          </span>
        </div>
      ))}
    </section>
  )
}
