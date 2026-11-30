import { useContext, useEffect, useState } from 'react'
import type { FileCollision, Journey, RadarSnapshot, SessionView } from '../../../shared/types'
import { CopyBrief } from '../components/CopyBrief'
import { Icon } from '../components/Icon'
import { planProgress } from '../brief'
import { PlansContext } from '../hooks'
import { projectStatus } from '../lieutenant'
import {
  describeState,
  cleanPrompt,
  modelLabel,
  toolsSummary,
  usageText,
  allUsage,
  groupByProject,
  needsYou,
  shortPath,
  timeAgo,
  type ProjectGroup
} from '../format'

const api = window.pointsman

export interface AgentActions {
  /** bring the session's own terminal tab or app window forward */
  go: (s: SessionView) => void
  /** end it (main asks first); terminal and dock agents only */
  end: (s: SessionView) => void
  /** start a new agent; no folder = ask for one */
  newAgent: (cwd?: string) => void
}

interface Props extends AgentActions {
  snap: RadarSnapshot | null
}

export function Agents({ snap, go, end, newAgent }: Props): React.JSX.Element {
  const [open, setOpen] = useState<string>()
  if (!snap) return <p className="note empty">Looking for running agents…</p>
  if (snap.sessions.length === 0)
    return (
      <div className="empty">
        <h2>No agents running</h2>
        <p>Start one in a project folder and it shows up here.</p>
        <button className="btn primary" onClick={() => newAgent()}>
          <Icon name="plus" /> New agent
        </button>
      </div>
    )
  const toggle = (id: string): void => setOpen((cur) => (cur === id ? undefined : id))
  return (
    <>
      {groupByProject(snap.sessions, snap.collisions).map((g) => (
        <Project
          key={g.cwd}
          group={g}
          all={snap.sessions}
          now={snap.at}
          open={open}
          toggle={toggle}
          go={go}
          end={end}
          newAgent={newAgent}
        />
      ))}
    </>
  )
}

interface ProjectProps extends AgentActions {
  group: ProjectGroup
  all: SessionView[]
  now: number
  open?: string
  toggle: (id: string) => void
}

function Project({
  group,
  all,
  now,
  open,
  toggle,
  go,
  end,
  newAgent
}: ProjectProps): React.JSX.Element {
  const status = projectStatus(group, useContext(PlansContext))
  return (
    <section className="section line">
      <header className="section-head">
        <h2>{group.project}</h2>
        <span className="path">{group.cwd}</span>
        <span className="note mono" title="Tokens and estimated cost of this project's live agents">
          {usageText(allUsage(group.sessions))}
        </span>
        <span className="end">
          <button
            className="icon-btn"
            title="Show folder"
            aria-label={`Show ${group.project} folder`}
            onClick={() => void api.system.openPath(group.cwd).catch(logError('open folder'))}
          >
            <Icon name="folder" />
          </button>
          <button
            className="icon-btn"
            title="New agent here"
            aria-label={`New agent in ${group.project}`}
            onClick={() => newAgent(group.cwd)}
          >
            <Icon name="plus" />
          </button>
        </span>
      </header>
      <p className="lt-line">
        {status.hot && <span className="hot">{status.problem}</span>}
        {status.text.slice(status.problem.length)}
      </p>
      {group.sessions.map((s) => (
        <AgentRow
          key={s.sessionId}
          s={s}
          now={now}
          isOpen={open === s.sessionId}
          toggle={() => toggle(s.sessionId)}
          go={go}
          end={end}
        />
      ))}
      {group.collisions.map((c) => (
        <Clash key={c.file} c={c} all={all} cwd={group.cwd} />
      ))}
    </section>
  )
}

const logError =
  (what: string) =>
  (err: unknown): void =>
    console.error(`pointsman: ${what} failed`, err)

/** The session's journey, refetched whenever it does something new. */
function useJourney(s: SessionView, enabled: boolean): Journey | null | undefined {
  const [journey, setJourney] = useState<Journey | null>()
  useEffect(() => {
    if (!enabled) return
    let live = true
    api.journey
      .get(s.sessionId)
      .then((j) => live && setJourney(j))
      .catch(logError('journey'))
    return () => {
      live = false
    }
  }, [s.sessionId, s.lastActivityAt, enabled])
  return journey
}

interface RowProps {
  s: SessionView
  now: number
  isOpen: boolean
  toggle: () => void
  go: (s: SessionView) => void
  end: (s: SessionView) => void
}

function AgentRow({ s, now, isOpen, toggle, go, end }: RowProps): React.JSX.Element {
  const hot = needsYou(s)
  const journey = useJourney(s, isOpen || s.light === 'waiting')
  const last = journey?.stops.at(-1)
  const [word, rest] = describeState(s)
  const said = s.light === 'waiting' && last?.reply ? `“${firstLine(last.reply)}”` : rest
  return (
    <>
      <div className={`list-row agent ${hot ? 'hot' : ''} ${s.light}`} onClick={toggle}>
        <span className={`lamp ${s.light}`} />
        <span style={{ minWidth: 0 }}>
          <button className="row-toggle name" aria-expanded={isOpen}>
            {s.name}
          </button>
          <div className="sub">
            {[s.source, s.branch, modelLabel(s.model), usageText(s.usage)]
              .filter(Boolean)
              .join(' · ')}
          </div>
        </span>
        <span className="state" title={said}>
          <b>{word}</b>
          {said && <span className={s.light === 'waiting' ? 'quote' : ''}> {said}</span>}
        </span>
        <span className="ago">{timeAgo(s.lastActivityAt, now)}</span>
        <span className="row-actions">
          <GoButton s={s} hot={hot} go={go} />
          <EndButton s={s} end={end} />
        </span>
      </div>
      {isOpen && <Detail s={s} journey={journey} />}
    </>
  )
}

function GoButton({
  s,
  hot,
  go
}: {
  s: SessionView
  hot: boolean
  go: RowProps['go']
}): React.JSX.Element {
  return (
    <button
      className={`btn ${hot ? 'hot' : ''}`}
      title={s.source === 'terminal' ? 'Open its terminal tab' : 'Open its window'}
      onClick={(e) => {
        e.stopPropagation()
        go(s)
      }}
    >
      Go <Icon name="go" size={14} />
    </button>
  )
}

/** Ends a terminal or dock agent; the desktop app keeps its own (so no button there). */
export function EndButton({
  s,
  end
}: {
  s: SessionView
  end: (s: SessionView) => void
}): React.JSX.Element {
  if (s.source === 'desktop') return <span className="end-spacer" />
  return (
    <button
      className="icon-btn"
      title={`End ${s.name}`}
      aria-label={`End ${s.name}`}
      onClick={(e) => {
        e.stopPropagation()
        end(s)
      }}
    >
      <Icon name="stop" />
    </button>
  )
}

const firstLine = (text: string): string => text.split('\n').find((l) => l.trim()) ?? text

function Detail({
  s,
  journey
}: {
  s: SessionView
  journey: Journey | null | undefined
}): React.JSX.Element {
  const plan = useContext(PlansContext).find((p) => p.sessionId === s.sessionId)
  if (journey === undefined) return <div className="detail note">Reading its history…</div>
  const last = journey?.stops.at(-1)
  if (!last) return <div className="detail note">No history found for this agent yet.</div>
  return (
    <div className="detail">
      <div>
        <h3>You asked</h3>
        <p className="said">{cleanPrompt(last.prompt)}</p>
        <h3 style={{ marginTop: 16 }}>{s.light === 'working' ? 'So far it has' : 'It then'}</h3>
        <div className="steps">
          <span>{toolsSummary(last.leg.tools) || 'Not started yet'}</span>
          {last.leg.errors > 0 && (
            <span className="fail">
              {last.leg.errors} step{last.leg.errors > 1 ? 's' : ''} failed
              {last.leg.held && `: ${last.leg.held}`}
            </span>
          )}
          {last.leg.files.length > 0 && (
            <span className="files">
              {last.leg.files.map((f) => (
                <span key={f}>{shortPath(f, s.cwd)}</span>
              ))}
            </span>
          )}
        </div>
      </div>
      <div>
        <h3>Its last reply</h3>
        <p className="said">{last.reply ?? 'Still working, no reply yet.'}</p>
        {plan && plan.items.length > 0 && (
          <>
            <h3 style={{ marginTop: 16 }}>Its task list · {planProgress(plan)}</h3>
            <ul className="plan">
              {plan.items.map((i) => (
                <li key={i.id} className={i.status}>
                  <Icon name={i.status === 'completed' ? 'check' : 'list'} size={14} /> {i.subject}
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="buttons">
          <CopyBrief s={s} />
        </div>
      </div>
    </div>
  )
}

function Clash({
  c,
  all,
  cwd
}: {
  c: FileCollision
  all: SessionView[]
  cwd: string
}): React.JSX.Element {
  const names = c.sessionIds.map((id) => all.find((s) => s.sessionId === id)?.name ?? 'an agent')
  const who = names.length === 2 ? names.join(' and ') : `${names.length} agents`
  return (
    <div className="clash" role="alert">
      <Icon name="warning" />
      <span>
        <b>{who}</b> {names.length === 2 ? 'are both editing' : 'are all editing'}{' '}
        <span className="mono">{shortPath(c.file, cwd)}</span>
      </span>
    </div>
  )
}
