import { useState } from 'react'
import type { AgentPlan, SessionView } from '../../../shared/types'
import type { BoardKind, ChecklistItem } from '../boards'

interface Props {
  focus?: BoardKind
  sessions: SessionView[]
  plans: AgentPlan[]
  checklist: {
    items: ChecklistItem[]
    add: (t: string, b: BoardKind, cwd?: string) => void
    toggle: (id: string) => void
    remove: (id: string) => void
  }
  boardOf: (cwd: string) => BoardKind
  moveProject: (cwd: string, b: BoardKind) => void
  startAgent: (cwd: string, task: string) => void
}

const TITLES: Record<BoardKind, string> = { office: 'Office', personal: 'Personal' }

/** Today: your checklist + each agent's own plan, on the office whiteboard and the personal cork board. */
export function Today(props: Props): React.JSX.Element {
  const boards: BoardKind[] =
    props.focus === 'personal' ? ['personal', 'office'] : ['office', 'personal']
  return (
    <div className="chassis">
      <div className="screws" />
      <div className="today">
        {boards.map((b) => (
          <BoardFace key={b} kind={b} {...props} />
        ))}
      </div>
    </div>
  )
}

function BoardFace({
  kind,
  sessions,
  plans,
  checklist,
  boardOf,
  moveProject,
  startAgent
}: Props & { kind: BoardKind }): React.JSX.Element {
  const [text, setText] = useState('')
  const folders = [...new Set(sessions.map((s) => s.cwd).filter((c) => boardOf(c) === kind))]
  const [cwd, setCwd] = useState('')
  const folder = cwd || folders[0] || ''
  const items = checklist.items.filter((i) => i.board === kind)
  const myPlans = plans.filter((p) => {
    const s = sessions.find((x) => x.sessionId === p.sessionId)
    return s && boardOf(s.cwd) === kind
  })
  const open = items.filter((i) => !i.done).length

  const submit = (e: React.FormEvent): void => {
    e.preventDefault()
    checklist.add(text, kind, folder || undefined)
    setText('')
  }

  return (
    <section className={`board-face ${kind}`} aria-label={`${TITLES[kind]} board`}>
      <h2>
        {TITLES[kind]} · today{' '}
        <small>
          {open} to do · {myPlans.length} agents planning
        </small>
      </h2>

      <form className="add-row" onSubmit={submit}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            kind === 'office' ? 'e.g. fix the webhook retries' : 'e.g. ship the garden app login'
          }
          aria-label="New task"
        />
        <select
          value={folder}
          onChange={(e) => setCwd(e.target.value)}
          aria-label="Folder for the agent"
        >
          {folders.length === 0 && <option value="">no folder yet</option>}
          {folders.map((f) => (
            <option key={f} value={f}>
              {f.split('/').pop()}
            </option>
          ))}
        </select>
        <button className="key accent" type="submit">
          Add
        </button>
      </form>
      {folders.length === 0 && (
        <p className="mono" style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
          Tasks get a folder once an agent runs in one. You can still add them now.
        </p>
      )}

      <div style={{ display: 'grid', gap: 6 }}>
        {items.length === 0 && (
          <p className="hand" style={{ opacity: 0.6, margin: 0 }}>
            Nothing here yet. Write the first thing you want done today.
          </p>
        )}
        {items.map((i) => (
          <div key={i.id} className={`check ${i.done ? 'done' : ''}`}>
            <input
              type="checkbox"
              checked={i.done}
              onChange={() => checklist.toggle(i.id)}
              aria-label={`Done: ${i.text}`}
            />
            <span className="hand">
              {i.text}
              {i.cwd && (
                <span className="mono" style={{ fontSize: 11, marginLeft: 8, opacity: 0.6 }}>
                  {i.cwd.split('/').pop()}
                </span>
              )}
            </span>
            <span className="acts">
              {!i.done && i.cwd && (
                <button
                  className="key accent small"
                  onClick={() => startAgent(i.cwd ?? '', i.text)}
                  title="Start an agent on this task"
                >
                  ▶ Agent
                </button>
              )}
              <button
                className="key small"
                onClick={() => checklist.remove(i.id)}
                aria-label={`Remove ${i.text}`}
              >
                ✕
              </button>
            </span>
          </div>
        ))}
      </div>

      {myPlans.map((p) => {
        const s = sessions.find((x) => x.sessionId === p.sessionId)
        const done = p.items.filter((i) => i.status === 'completed').length
        return (
          <div key={p.sessionId} className="plan">
            <div
              className="mono"
              style={{
                fontSize: 11,
                display: 'flex',
                justifyContent: 'space-between',
                gap: 8,
                letterSpacing: '0.06em',
                textTransform: 'uppercase'
              }}
            >
              <span>
                <span className={`lamp ${s?.light ?? ''}`} style={{ marginRight: 6 }} />
                {p.project} · agent plan · {done}/{p.items.length}
              </span>
              {s && (
                <button
                  className="key small move"
                  onClick={() => moveProject(s.cwd, kind === 'office' ? 'personal' : 'office')}
                >
                  move to {kind === 'office' ? 'personal' : 'office'}
                </button>
              )}
            </div>
            {p.items.map((it) => (
              <div key={it.id} className={`plan-item ${it.status}`}>
                <span aria-hidden>
                  {it.status === 'completed' ? '✓' : it.status === 'in_progress' ? '▶' : '○'}
                </span>
                <span>{it.subject}</span>
              </div>
            ))}
          </div>
        )
      })}
    </section>
  )
}
