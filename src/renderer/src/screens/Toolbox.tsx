import { useState } from 'react'
import type { Inventory, RepoHit, SearchKind } from '../../../shared/types'

type View = 'installed' | 'suggestions' | 'find'

interface Props {
  inventory: Inventory | null
  rescan: () => void
  /** type a command into a new console tab; you press Enter to approve it */
  typeInConsole: (command: string, title: string) => void
}

export function Toolbox({ inventory, rescan, typeInConsole }: Props): React.JSX.Element {
  const [view, setView] = useState<View>('installed')
  const unused = inventory?.skills.filter((s) => s.uses === 0).length ?? 0
  const suggestions = (inventory?.missing.length ?? 0) + (unused ? 1 : 0)

  return (
    <div className="chassis" style={{ display: 'grid', gap: 18 }}>
      <div className="screws" />
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <div className="seg" role="tablist" aria-label="Toolbox views">
          {(['installed', 'suggestions', 'find'] as View[]).map((v) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}>
              {v === 'installed' ? 'Installed' : v === 'suggestions' ? 'Suggestions' : 'Find more'}
              {v === 'installed' && inventory && (
                <span className="n">{inventory.skills.length}</span>
              )}
              {v === 'suggestions' && suggestions > 0 && <span className="n">{suggestions}</span>}
            </button>
          ))}
        </div>
        <span className="mono" style={{ fontSize: 12, color: 'var(--muted)', marginLeft: 'auto' }}>
          {inventory
            ? `scanned ${inventory.scannedFiles} sessions · last ${inventory.scanDays} days`
            : 'scanning your history…'}
        </span>
        <button className="key small" onClick={rescan}>
          Rescan
        </button>
      </div>

      {!inventory && <p className="empty-note">Reading your skills, plugins and history…</p>}
      {inventory && view === 'installed' && <Installed inv={inventory} />}
      {inventory && view === 'suggestions' && (
        <Suggestions inv={inventory} typeInConsole={typeInConsole} />
      )}
      {view === 'find' && <Find typeInConsole={typeInConsole} />}
    </div>
  )
}

function Installed({ inv }: { inv: Inventory }): React.JSX.Element {
  const [q, setQ] = useState('')
  const skills = inv.skills
    .filter(
      (s) => !q || `${s.name} ${s.description} ${s.source}`.toLowerCase().includes(q.toLowerCase())
    )
    .sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name))
  const top = skills[0]?.uses ?? 0
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 300px', gap: 18 }}>
      <section className="panel" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
        <div className="label">
          Skills <span className="n">{skills.length}</span>
        </div>
        <div className="search">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="filter skills"
            aria-label="Filter skills"
          />
        </div>
        <div className="tool-grid">
          {skills.map((s) => (
            <div
              key={`${s.source}/${s.name}`}
              className={`key skill-key ${s.uses === 0 ? 'unused' : ''} ${top && s.uses === top ? 'hot' : ''}`}
              title={s.description}
            >
              <span>{s.name}</span>
              <span className="meta">
                <span>{s.source}</span>
                <span>{s.uses ? `used ${s.uses}×` : 'unused'}</span>
              </span>
            </div>
          ))}
        </div>
      </section>
      <div style={{ display: 'grid', gap: 18, alignContent: 'start' }}>
        <section className="panel" style={{ display: 'grid', gap: 10 }}>
          <div className="label">
            Plugins <span className="n">{inv.plugins.length}</span>
          </div>
          {inv.plugins.map((p) => (
            <div key={p.id} className="plug">
              <span
                className={`lamp ${p.enabled ? 'working' : ''}`}
                style={p.enabled ? { animation: 'none' } : undefined}
              />
              <span style={{ minWidth: 0 }}>
                <strong>{p.id}</strong>
                <br />
                <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
                  v{p.version} · {p.skills} skills
                </span>
              </span>
              <span className="mono" style={{ fontSize: 11 }}>
                {p.enabled ? 'ON' : 'OFF'}
              </span>
            </div>
          ))}
        </section>
        <section className="panel" style={{ display: 'grid', gap: 8 }}>
          <div className="label">
            MCP servers <span className="n">{inv.mcp.length}</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {inv.mcp.map((m) => (
              <span key={`${m.source}/${m.name}`} className="key small" title={`from ${m.source}`}>
                {m.name}
              </span>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

function Suggestions({
  inv,
  typeInConsole
}: {
  inv: Inventory
  typeInConsole: Props['typeInConsole']
}): React.JSX.Element {
  const idlePlugins = inv.plugins.filter(
    (p) => p.enabled && p.skills > 0 && !inv.skills.some((s) => s.source === p.id && s.uses > 0)
  )
  const unused = inv.skills.filter((s) => s.uses === 0)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 18 }}>
      <section className="sheet">
        <div className="fig">note 1 · tools your agents reached for</div>
        <h2 style={{ marginBottom: 12 }}>Missing tools</h2>
        {inv.missing.length === 0 && (
          <p className="note">Nothing missing: every command your agents ran was installed.</p>
        )}
        <div style={{ display: 'grid', gap: 10 }}>
          {inv.missing.map((m) => (
            <div key={m.tool} className="hit">
              <strong className="mono">{m.tool}</strong>
              <button
                className="key accent small"
                onClick={() => typeInConsole(m.install, `install ${m.tool}`)}
              >
                Install…
              </button>
              <p>
                not found {m.count}× · <code>{m.install}</code>
              </p>
            </div>
          ))}
        </div>
        <p className="note" style={{ marginTop: 12, opacity: 0.7 }}>
          Install… types the command in the console. Nothing runs until you press Enter.
        </p>
      </section>
      <section className="sheet">
        <div className="fig">note 2 · skill diet</div>
        <h2 style={{ marginBottom: 12 }}>{unused.length} skills never used</h2>
        <p className="note">
          Over the last {inv.scanDays} days, {unused.length} of {inv.skills.length} skills never
          ran. Every installed skill adds to what your agent reads at the start of a session.
        </p>
        <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
          {idlePlugins.map((p) => (
            <div key={p.id} className="hit">
              <strong className="mono">{p.id}</strong>
              <button
                className="key small"
                onClick={() => typeInConsole(`claude plugin disable ${p.id}`, `disable ${p.id}`)}
              >
                Turn off…
              </button>
              <p>
                {p.skills} skills, none ran. It may still work through hooks; you can turn it back
                on any time.
              </p>
            </div>
          ))}
          {idlePlugins.length === 0 && (
            <p className="note">Every enabled plugin earned its place.</p>
          )}
        </div>
      </section>
    </div>
  )
}

const KINDS: { id: SearchKind; label: string }[] = [
  { id: 'skill', label: 'Skills' },
  { id: 'plugin', label: 'Plugins' },
  { id: 'mcp', label: 'MCP servers' }
]

function Find({ typeInConsole }: { typeInConsole: Props['typeInConsole'] }): React.JSX.Element {
  const [kind, setKind] = useState<SearchKind>('skill')
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<RepoHit[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const search = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!q.trim()) return
    setBusy(true)
    setError('')
    try {
      setHits(await window.pointsman.toolbox.search(kind, q.trim()))
    } catch (err) {
      console.error('pointsman: search failed', err)
      setError('Search failed. Is the GitHub CLI (gh) installed and signed in?')
    } finally {
      setBusy(false)
    }
  }

  const install = async (hit: RepoHit): Promise<void> => {
    try {
      typeInConsole(
        await window.pointsman.toolbox.installCommand(kind, hit.fullName),
        `add ${hit.fullName.split('/')[1]}`
      )
    } catch (err) {
      console.error('pointsman: install command failed', err)
      setError(`Can't build an install command for ${hit.fullName}.`)
    }
  }

  return (
    <section className="panel" style={{ display: 'grid', gap: 14 }}>
      <form className="search" onSubmit={search}>
        <div className="seg">
          {KINDS.map((k) => (
            <button
              type="button"
              key={k.id}
              aria-pressed={kind === k.id}
              onClick={() => {
                setKind(k.id)
                setHits(null)
              }}
            >
              {k.label}
            </button>
          ))}
        </div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="what do you need? e.g. playwright testing, pdf, postgres"
          aria-label="Search GitHub"
          maxLength={100}
        />
        <button className="key accent" type="submit" disabled={busy}>
          {busy ? 'Searching…' : 'Search GitHub'}
        </button>
      </form>
      {error && (
        <p className="note" style={{ color: 'var(--danger)', margin: 0 }}>
          {error}
        </p>
      )}
      {hits && hits.length === 0 && <p className="empty-note">No repos found. Try fewer words.</p>}
      <div
        className="tool-grid"
        style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}
      >
        {hits?.map((h) => (
          <div key={h.fullName} className="hit">
            <strong>{h.fullName}</strong>
            <span className="mono" style={{ fontSize: 12 }}>
              ★ {h.stars.toLocaleString()}
            </span>
            <p>{h.description || 'No description.'}</p>
            <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
              updated {h.updatedAt.slice(0, 10)}
            </span>
            <span style={{ display: 'flex', gap: 6 }}>
              <a className="key small" href={h.url} target="_blank" rel="noreferrer">
                Read
              </a>
              <button className="key accent small" onClick={() => install(h)}>
                Install…
              </button>
            </span>
          </div>
        ))}
      </div>
      <p className="mono" style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>
        Install… types the command in the console for you to read. Nothing runs until you press
        Enter.
      </p>
    </section>
  )
}
