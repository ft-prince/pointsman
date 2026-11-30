// The olive top bar: the views (with counts), who needs you, the dock switch and New agent.

import type { DockLayout } from '../dockLayout'
import type { SessionView } from '../../../shared/types'
import { Icon } from './Icon'
import { Logo } from './Logo'
import { Summary } from './Summary'
import { VIEWS, type View } from '../views'

interface Props {
  view: View
  setView: (v: View) => void
  /** shown beside a view's name: ports listening, cards waiting for review */
  counts: Partial<Record<View, number>>
  sessions: SessionView[]
  layout: DockLayout
  toggleDock: () => void
  newAgent: () => void
}

const DOCK_ICON = { left: 'dockLeft', bottom: 'dockBottom', right: 'dockRight' } as const

export function TopBar(p: Props): React.JSX.Element {
  return (
    <header className="topbar">
      <span className="brand">
        <Logo size={22} /> Pointsman
      </span>
      <nav className="views" aria-label="Views">
        {VIEWS.map((v, i) => (
          <button
            key={v.id}
            title={`${v.label} (⌘${i + 1})`}
            aria-current={p.view === v.id ? 'page' : undefined}
            onClick={() => p.setView(v.id)}
          >
            {v.label}
            {(p.counts[v.id] ?? 0) > 0 && <span className="count">{p.counts[v.id]}</span>}
          </button>
        ))}
      </nav>
      <Summary sessions={p.sessions} />
      <span className="actions">
        {window.pointsman.system.isDemo && <span className="demo-badge">Demo data</span>}
        <button
          className="icon-btn"
          aria-pressed={p.layout.open}
          title={p.layout.open ? 'Hide the dock (⌘J)' : 'Show the assistant and terminals (⌘J)'}
          aria-label="Assistant and terminals"
          onClick={p.toggleDock}
        >
          <Icon name={DOCK_ICON[p.layout.side]} />
        </button>
        <button className="btn primary" title="New agent (⌘N)" onClick={p.newAgent}>
          <Icon name="plus" size={14} /> New agent
        </button>
      </span>
    </header>
  )
}
