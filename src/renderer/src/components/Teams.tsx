// Teams: a lieutenant agent with a mission, the soldiers it calls in, and what they said to each other.
// Messages travel through Pointsman; in Ask mode each one waits here for your Send.

import { useState } from 'react'
import { TEAM_MODES } from '../../../shared/types'
import type {
  SessionView,
  Team,
  TeamMember,
  TeamMessage,
  TeamMode,
  Battalion
} from '../../../shared/types'
import {
  canAddSoldier,
  isAskingInTab,
  LOG_PREVIEW,
  logLine,
  MAX_SOLDIERS,
  memberLight,
  memberTree,
  statusLabel,
  visibleLog,
  type MemberNode,
  groupByBattalion
} from '../teams'
import { plainError } from '../format'
import { Icon, type IconName } from './Icon'

const api = window.pointsman

interface Props {
  battalions?: Battalion[]
  teams: Team[]
  /** live sessions, to show each member's state (match by pid: member.pid === session.pid) */
  sessions: SessionView[]
  onOpenTab: (ptyId: string) => void
  onNewTeam: () => void
  onError: (message: string) => void
}

const MODE_INFO: Record<TeamMode, { label: string; hint: string }> = {
  auto: {
    label: 'Auto',
    hint: 'Messages and new soldiers go through on their own, within the guards'
  },
  ask: { label: 'Ask', hint: 'Each message and new soldier waits for your Send' }
}

export function Teams({
  battalions = [],
  teams,
  sessions,
  onOpenTab,
  onNewTeam,
  onError
}: Props): React.JSX.Element {
  return (
    <section className="section teams" aria-label="Teams">
      <header className="section-head">
        <h2>Teams</h2>
        <span className="end">
          <button className="btn" onClick={onNewTeam}>
            <Icon name="plus" size={14} /> New team
          </button>
        </span>
      </header>
      {teams.length === 0 ? (
        <p className="note team-empty">
          A team is a lieutenant agent with a mission and soldiers it can call in. They message each
          other through Pointsman.
        </p>
      ) : (
        groupByBattalion(teams, battalions).map((g) => (
          <div key={g.name ?? '·'} className={g.name ? 'battalion' : undefined}>
            {g.name && (
              <div className="battalion-head">
                <Icon name="flag" size={14} />
                <b>Battalion {g.name}</b>
                {g.objective && <span className="muted">{g.objective}</span>}
                <span className="muted battalion-count">
                  {g.teams.length} team{g.teams.length === 1 ? '' : 's'}
                </span>
              </div>
            )}
            {g.teams.map((t) => (
              <TeamBlock
                key={t.id}
                team={t}
                sessions={sessions}
                onOpenTab={onOpenTab}
                onError={onError}
              />
            ))}
          </div>
        ))
      )}
    </section>
  )
}

interface BlockProps {
  team: Team
  sessions: SessionView[]
  onOpenTab: (ptyId: string) => void
  onError: (message: string) => void
}

interface Action {
  /** key of the action in flight, to disable its buttons */
  busy?: string
  run: (key: string, what: string, action: () => Promise<unknown>) => Promise<void>
}

/** Runs one action at a time per team; reports failures as a toast. */
function useAction(onError: (message: string) => void): Action {
  const [busy, setBusy] = useState<string>()
  const run = async (key: string, what: string, action: () => Promise<unknown>): Promise<void> => {
    setBusy(key)
    try {
      await action()
    } catch (err) {
      console.error(`pointsman: team ${what} failed`, err)
      onError(`Couldn't ${what}: ${plainError(err)}`)
    } finally {
      setBusy(undefined)
    }
  }
  return { busy, run }
}

function TeamBlock({ team, sessions, onOpenTab, onError }: BlockProps): React.JSX.Element {
  const { busy, run } = useAction(onError)
  const canAdd = canAddSoldier(team)
  return (
    <div className="team">
      <div className="team-head">
        <span className="team-project">{team.project}</span>
        <span className="team-mission" title={team.mission}>
          {team.mission}
        </span>
        <span className="team-actions">
          <ModeSwitch
            mode={team.mode}
            disabled={busy === 'mode'}
            onChange={(mode) =>
              void run('mode', 'change the mode', () => api.teams.setMode(team.id, mode))
            }
          />
          <button
            className="btn quiet"
            disabled={!canAdd || busy === 'add'}
            title={
              canAdd
                ? 'Start another soldier under the lieutenant'
                : `A team has at most ${MAX_SOLDIERS} soldiers`
            }
            onClick={() => void run('add', 'add a soldier', () => api.teams.addSoldier(team.id))}
          >
            <Icon name="plus" size={14} /> Add soldier
          </button>
          <button
            className="icon-btn"
            title="Stop the team"
            aria-label={`Stop the ${team.project} team`}
            disabled={busy === 'stop'}
            onClick={() => void run('stop', 'stop the team', () => api.teams.stop(team.id))}
          >
            <Icon name="stop" />
          </button>
        </span>
      </div>
      <ul className="team-tree" aria-label="Members">
        {memberTree(team.members).map((n) => (
          <MemberBranch key={n.member.name} node={n} sessions={sessions} onOpenTab={onOpenTab} />
        ))}
      </ul>
      <MessageLog
        log={team.log}
        busy={busy}
        onApprove={(m) =>
          void run(m.id, m.spawn !== undefined ? 'start the soldier' : 'send the message', () =>
            api.teams.approve(team.id, m.id)
          )
        }
        onDismiss={(m) =>
          void run(m.id, 'dismiss the message', () => api.teams.dismiss(team.id, m.id))
        }
      />
    </div>
  )
}

function ModeSwitch(props: {
  mode: TeamMode
  disabled: boolean
  onChange: (mode: TeamMode) => void
}): React.JSX.Element {
  return (
    <span className="layout-switch" role="radiogroup" aria-label="Messages">
      {TEAM_MODES.map((m) => (
        <button
          key={m}
          role="radio"
          aria-checked={props.mode === m}
          title={MODE_INFO[m].hint}
          disabled={props.disabled}
          onClick={() => props.mode !== m && props.onChange(m)}
        >
          {MODE_INFO[m].label}
        </button>
      ))}
    </span>
  )
}

function MemberBranch(props: {
  node: MemberNode
  sessions: SessionView[]
  onOpenTab: (ptyId: string) => void
}): React.JSX.Element {
  const { node, sessions, onOpenTab } = props
  return (
    <li>
      <MemberRow m={node.member} sessions={sessions} onOpenTab={onOpenTab} />
      {node.children.length > 0 && (
        <ul className="team-branch">
          {node.children.map((c) => (
            <MemberBranch key={c.member.name} node={c} sessions={sessions} onOpenTab={onOpenTab} />
          ))}
        </ul>
      )}
    </li>
  )
}

/** the insignia a member wears: lieutenant a bar, soldier two chevrons, anyone else (the commander) a star */
function rankIcon(role: string): IconName {
  if (role === 'lieutenant') return 'bar'
  if (role === 'soldier') return 'chevron'
  return 'star'
}

/** read once per render of a row; the 2 s snapshot re-renders it */
const clock = (): number => Date.now()

function MemberRow(props: {
  m: TeamMember
  sessions: SessionView[]
  onOpenTab: (ptyId: string) => void
}): React.JSX.Element {
  const { m, sessions, onOpenTab } = props
  const asking = isAskingInTab(m, sessions, clock())
  const light = asking ? 'waiting' : memberLight(m, sessions)
  return (
    <div className={`team-member ${m.alive ? '' : 'ended'} ${asking ? 'asking' : ''}`}>
      <span className={`lamp ${light}`} title={light === 'ended' ? 'Ended' : light} />
      <span className="team-member-name">{m.name}</span>
      <span className="rank">
        <Icon name={rankIcon(m.role)} size={13} />
        {m.role}
      </span>
      <span className="team-member-task" title={asking ? undefined : m.task}>
        {asking ? (
          <b className="asking-note">
            Needs you in its tab: it hasn&apos;t started (a question like “trust this folder?”)
          </b>
        ) : (
          m.task
        )}
      </span>
      <button className={`btn ${asking ? 'hot' : 'quiet'}`} onClick={() => onOpenTab(m.ptyId)}>
        Open
      </button>
    </div>
  )
}

interface LogProps {
  log: TeamMessage[]
  busy?: string
  onApprove: (m: TeamMessage) => void
  onDismiss: (m: TeamMessage) => void
}

function MessageLog({ log, busy, onApprove, onDismiss }: LogProps): React.JSX.Element | null {
  const [showAll, setShowAll] = useState(false)
  if (log.length === 0) return null
  return (
    <div className="team-log">
      <h3>What they said</h3>
      <ul>
        {visibleLog(log, showAll).map((m) => (
          <MessageRow
            key={m.id}
            m={m}
            busy={busy === m.id}
            onApprove={() => onApprove(m)}
            onDismiss={() => onDismiss(m)}
          />
        ))}
      </ul>
      {log.length > LOG_PREVIEW && (
        <button className="btn quiet team-more" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show fewer' : `Show all ${log.length}`}
        </button>
      )}
    </div>
  )
}

function MessageRow(props: {
  m: TeamMessage
  busy: boolean
  onApprove: () => void
  onDismiss: () => void
}): React.JSX.Element {
  const { m, busy, onApprove, onDismiss } = props
  const text = logLine(m)
  return (
    <li className={`team-msg ${m.status}`}>
      <span className="team-msg-text" title={text}>
        {text}
      </span>
      {m.status === 'waiting' ? (
        <span className="team-msg-actions">
          <span className="team-msg-status">{statusLabel(m)}</span>
          <button className="btn quiet" disabled={busy} onClick={onDismiss}>
            Dismiss
          </button>
          <button className="btn" disabled={busy} onClick={onApprove}>
            {m.spawn !== undefined ? 'Approve' : 'Send'}
          </button>
        </span>
      ) : (
        <span className="team-msg-status" title={statusLabel(m)}>
          <Icon
            name={m.status === 'held' ? 'warning' : m.status === 'queued' ? 'list' : 'check'}
            size={13}
          />
          {m.status === 'delivered' ? (
            <span className="sr-only">{statusLabel(m)}</span>
          ) : (
            statusLabel(m)
          )}
        </span>
      )}
    </li>
  )
}
