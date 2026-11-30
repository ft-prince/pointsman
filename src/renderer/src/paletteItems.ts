// Everything ⌘K can do, built from what's live right now.

import type { PortInfo, RecentSession, SessionView } from '../../shared/types'
import type { AgentsLayout } from './components/LayoutSwitch'
import { modelLabel, timeAgo } from './format'
import type { PaletteItem } from './palette'

type View = 'agents' | 'ports' | 'discover' | 'tools'

export interface PaletteContext {
  sessions: SessionView[]
  ports: PortInfo[]
  recent: RecentSession[]
  now: number
  setView: (v: View) => void
  setLayout: (l: AgentsLayout) => void
  newAgent: () => void
  newTeam: () => void
  newTerminal: () => void
  toggleDock: () => void
  go: (s: SessionView) => void
  end: (s: SessionView) => void
  openPort: (port: number) => void
  stopPort: (p: PortInfo) => void
  resume: (r: RecentSession) => void
}

const VIEWS: [View, string][] = [
  ['agents', 'Agents'],
  ['ports', 'Ports'],
  ['discover', 'Discover'],
  ['tools', 'Tools']
]

export function paletteItems(c: PaletteContext): PaletteItem[] {
  const agents = c.sessions.flatMap((s): PaletteItem[] => [
    {
      id: `go-${s.sessionId}`,
      group: 'Agents',
      label: `Go to ${s.name}`,
      hint: s.project,
      run: () => c.go(s)
    },
    ...(s.source === 'desktop'
      ? []
      : [
          {
            id: `end-${s.sessionId}`,
            group: 'Agents',
            label: `End ${s.name}`,
            hint: s.project,
            run: () => c.end(s)
          }
        ])
  ])
  const actions: PaletteItem[] = [
    { id: 'new-agent', group: 'Actions', label: 'New agent', hint: '⌘N', run: c.newAgent },
    {
      id: 'new-team',
      group: 'Actions',
      label: 'New team (a lieutenant and soldiers)',
      run: c.newTeam
    },
    { id: 'new-terminal', group: 'Actions', label: 'New terminal', hint: '⌘T', run: c.newTerminal },
    { id: 'dock', group: 'Actions', label: 'Show or hide the dock', hint: '⌘J', run: c.toggleDock },
    {
      id: 'wall',
      group: 'Actions',
      label: 'Agents as a wall',
      run: () => (c.setView('agents'), c.setLayout('wall'))
    },
    {
      id: 'list',
      group: 'Actions',
      label: 'Agents as a list',
      run: () => (c.setView('agents'), c.setLayout('list'))
    }
  ]
  const views = VIEWS.map(([v, label], i): PaletteItem => ({
    id: `view-${v}`,
    group: 'Views',
    label,
    hint: `⌘${i + 1}`,
    run: () => c.setView(v)
  }))
  const ports = c.ports.flatMap((p): PaletteItem[] => {
    const hint = [p.process, p.cwd?.split('/').pop(), p.agent?.name].filter(Boolean).join(' · ')
    return [
      {
        id: `open-${p.pid}-${p.port}`,
        group: 'Ports',
        label: `Open :${p.port}`,
        hint,
        run: () => c.openPort(p.port)
      },
      {
        id: `stop-${p.pid}-${p.port}`,
        group: 'Ports',
        label: `Stop :${p.port}`,
        hint,
        run: () => c.stopPort(p)
      }
    ]
  })
  const recent = c.recent.map((r): PaletteItem => ({
    id: `resume-${r.sessionId}`,
    group: 'Resume',
    label: `Resume ${r.title}`,
    hint: [r.project, modelLabel(r.model), `${timeAgo(r.lastActivityAt, c.now)} ago`]
      .filter(Boolean)
      .join(' · '),
    run: () => c.resume(r)
  }))
  return [...agents, ...actions, ...views, ...ports, ...recent]
}
