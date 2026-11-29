import { useLayoutEffect, useRef, useState } from 'react'
import type { AgentPlan, PtyInfo, RadarSnapshot, SessionView } from '../../../shared/types'
import type { BoardKind, ChecklistItem } from '../boards'
import { Flap } from '../components/Flap'
import { byLight, FLAP_TONE, LIGHT_LABEL, worstLight } from '../format'
import type { Go } from '../nav'

const W = 1320
const H = 700
const MONITOR_ROWS = 6
const WB_ROWS = 7
const NOTES = 4
const NOTE_COLORS = ['#ffe58a', '#ffc2d1', '#bfe8c9', '#c9dcff']

function useFitScale(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) =>
      setScale(Math.min(e.contentRect.width / W, e.contentRect.height / H))
    )
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, scale]
}

interface Props {
  snap: RadarSnapshot | null
  plans: AgentPlan[]
  checklist: ChecklistItem[]
  missingCount: number
  ptys: PtyInfo[]
  boardOf: (cwd: string) => BoardKind
  go: Go
}

export function Desk({
  snap,
  plans,
  checklist,
  missingCount,
  ptys,
  boardOf,
  go
}: Props): React.JSX.Element {
  const [ref, scale] = useFitScale()
  const sessions = [...(snap?.sessions ?? [])].sort(byLight)
  const count = (l: SessionView['light']): number => sessions.filter((s) => s.light === l).length
  const worst = worstLight(sessions)
  const onBoard = (b: BoardKind): ChecklistItem[] => checklist.filter((i) => i.board === b)
  const officePlans = plans.filter(
    (p) => boardOf(sessions.find((s) => s.sessionId === p.sessionId)?.cwd ?? '') === 'office'
  )

  return (
    <div className="desk-wrap" ref={ref}>
      <div className="desk" style={{ transform: `translateX(-50%) scale(${scale})` }}>
        {['A', 'B', 'C', 'D'].map((z, i) => (
          <span key={z} className="zone" style={{ left: 330 * i + 160, top: 14 }}>
            {z}
          </span>
        ))}

        <button
          className="obj sign"
          onClick={() => go('board')}
          aria-label="Departures: open the board"
        >
          <span className="sign-wire" style={{ left: 40 }} />
          <span className="sign-wire" style={{ right: 40 }} />
          <span className="sign-body">
            <span className="sign-cap">
              <span>DEPARTURES</span>
              <span>PLATFORM 1</span>
            </span>
            <Flap text={`${count('working')} running`} width={14} tone="green" small />
            <Flap text={`${count('waiting')} your turn`} width={14} tone="amber" small />
            <Flap
              text={
                count('stuck')
                  ? `${count('stuck')} stuck`
                  : `${snap?.collisions.length ?? 0} conflicts`
              }
              width={14}
              tone={count('stuck') || snap?.collisions.length ? 'red' : 'dim'}
              small
            />
          </span>
          <span className="tag">Board · live sessions</span>
        </button>

        <Whiteboard
          items={onBoard('office')}
          plans={officePlans}
          onOpen={() => go('today', { board: 'office' })}
        />
        <CorkBoard items={onBoard('personal')} onOpen={() => go('today', { board: 'personal' })} />

        <div className="slab-top" />
        <div className="slab" />

        <button
          className={`obj lamp-obj light-${worst}`}
          onClick={() => go('board')}
          aria-label={`Desk lamp: ${LIGHT_LABEL[worst]}`}
        >
          <span className="glow" />
          <span className="lamp-arm" />
          <span className="lamp-shade" />
          <span className="lamp-bulb" />
          <span className="lamp-foot" />
          <span className="tag">signal: {LIGHT_LABEL[worst]}</span>
        </button>

        <Laptop ptys={ptys} onOpen={() => go('console')} />
        <Monitor sessions={sessions} onOpen={() => go('board')} />

        <button className="obj mug" onClick={() => go('today')} aria-label="Chai: today's plan">
          {count('working') > 0 && (
            <svg className="steam" viewBox="0 0 20 24" aria-hidden>
              <path d="M5 22c-3-5 3-7 0-12s2-7 0-10" />
              <path d="M14 22c-3-5 3-7 0-12s2-7 0-10" style={{ animationDelay: '0.8s' }} />
            </svg>
          )}
          <span className="mug-body" />
          <span className="tag">chai · today</span>
        </button>

        <Keyboard onOpen={() => go('console', { newAgent: true })} />
        <button
          className="obj mouse tag-below"
          onClick={() => go('journey')}
          aria-label="Mouse: journeys"
        >
          <span className="mouse-body" />
          <span className="tag">journeys</span>
        </button>

        <button
          className="obj toolbox"
          onClick={() => go('toolbox')}
          aria-label={`Toolbox: ${missingCount} missing tools`}
        >
          <span className="tb-handle" />
          <span className="tb-lid" />
          <span className="tb-body">
            <span className="tb-latch" />
            TOOLS
            <span className="tb-latch" />
          </span>
          {missingCount > 0 && <span className="badge">{missingCount}</span>}
          <span className="tag">toolbox · skills &amp; plugins</span>
        </button>

        <button
          className="obj roll tag-below"
          onClick={() => go('journey')}
          aria-label="Blueprints: session journeys"
        >
          <span className="roll-body">
            <span className="roll-label">JOURNEYS</span>
          </span>
          <span className="tag">journey drawings</span>
        </button>

        <div className="slab-edge" />
        <p className="desk-hint">click anything on the desk · keys 1–6 jump straight there</p>
      </div>
    </div>
  )
}

function Monitor({
  sessions,
  onOpen
}: {
  sessions: SessionView[]
  onOpen: () => void
}): React.JSX.Element {
  const shown = sessions.filter((s) => s.light !== 'idle').slice(0, MONITOR_ROWS)
  return (
    <button className="obj monitor" onClick={onOpen} aria-label="Monitor: live sessions board">
      <span className="mon-bezel">
        <span className="mon-screen">
          {shown.length === 0 && <span className="mon-empty">no agents on the line</span>}
          {shown.map((s) => (
            <span key={s.sessionId} className="mon-row">
              <span className={`lamp ${s.light}`} />
              <Flap text={s.project} width={13} small />
              <Flap text={LIGHT_LABEL[s.light]} width={9} tone={FLAP_TONE[s.light]} small />
            </span>
          ))}
        </span>
      </span>
      <span className="mon-stand" style={{ display: 'block' }} />
      <span className="mon-foot" style={{ display: 'block' }} />
      <span className="tag">board · {sessions.length} sessions</span>
    </button>
  )
}

function Laptop({ ptys, onOpen }: { ptys: PtyInfo[]; onOpen: () => void }): React.JSX.Element {
  return (
    <button className="obj laptop" onClick={onOpen} aria-label="MacBook: console">
      <span className="lap-lid" style={{ display: 'block' }}>
        <span className="lap-screen" style={{ display: 'block' }}>
          {ptys.length === 0 ? (
            <>
              <span className="p">pointsman</span> ~ ready
              <br />
              <span className="g">$</span> start an agent from the keyboard
              <br />
              <span className="g">$</span> <span className="cursor">▍</span>
            </>
          ) : (
            ptys.slice(0, 6).map((p) => (
              <span key={p.id} style={{ display: 'block' }}>
                <span className="g">●</span> {p.title}{' '}
                <span className="p">~/{p.cwd.split('/').pop()}</span>
              </span>
            ))
          )}
        </span>
      </span>
      <span className="lap-base" style={{ display: 'block' }} />
      <span className="lap-notch" style={{ display: 'block' }} />
      <span className="tag">console · {ptys.length} open</span>
    </button>
  )
}

const KB_ROWS = [14, 14, 13, 12]

function Keyboard({ onOpen }: { onOpen: () => void }): React.JSX.Element {
  return (
    <button className="obj kbd tag-below" onClick={onOpen} aria-label="Keyboard: start a new agent">
      <span className="kbd-body">
        {KB_ROWS.map((n, r) => (
          <span key={r} className="kbd-row">
            {Array.from({ length: n }, (_, i) => (
              <span
                key={i}
                className={`kbd-key ${i === 0 && r > 0 ? 'wide' : ''} ${r === 2 && i === n - 1 ? 'hot wide' : ''}`}
              />
            ))}
          </span>
        ))}
        <span className="kbd-row">
          <span className="kbd-key" />
          <span className="kbd-key" />
          <span className="kbd-key space" />
          <span className="kbd-key" />
          <span className="kbd-key" />
        </span>
      </span>
      <span className="tag">new agent ⏎</span>
    </button>
  )
}

function Whiteboard({
  items,
  plans,
  onOpen
}: {
  items: ChecklistItem[]
  plans: AgentPlan[]
  onOpen: () => void
}): React.JSX.Element {
  const agentLines = plans.flatMap((p) => {
    const done = p.items.filter((i) => i.status === 'completed').length
    const now = p.items.find((i) => i.status === 'in_progress')
    return [`${p.project}: ${done}/${p.items.length}${now ? ` · ${now.subject}` : ''}`]
  })
  const mine = items.slice(0, Math.max(1, WB_ROWS - agentLines.length))
  return (
    <button className="obj wb" onClick={onOpen} aria-label="Office whiteboard: today's work plan">
      <span className="wb-frame">
        <span className="wb-face" style={{ display: 'block' }}>
          <h3>Office · today</h3>
          <ul>
            {mine.length === 0 && <li>+ write today’s first task</li>}
            {mine.map((i) => (
              <li key={i.id} className={i.done ? 'done' : ''}>
                <span className="box">{i.done ? '☑' : '☐'}</span>
                {i.text}
              </li>
            ))}
            {agentLines.slice(0, WB_ROWS - mine.length).map((l) => (
              <li key={l} className="agentline">
                ⚙ {l}
              </li>
            ))}
          </ul>
        </span>
      </span>
      <span className="wb-tray" />
      <span className="marker" style={{ left: 120, background: '#c22c1c' }} />
      <span className="marker" style={{ left: 162, background: '#1f3e8a' }} />
      <span className="marker" style={{ left: 204, background: '#1c7a44' }} />
      <span className="tag">office board · plan</span>
    </button>
  )
}

function CorkBoard({
  items,
  onOpen
}: {
  items: ChecklistItem[]
  onOpen: () => void
}): React.JSX.Element {
  const notes = items.slice(0, NOTES)
  const spots = [
    { left: 16, top: 14, rot: -4 },
    { left: 152, top: 22, rot: 3 },
    { left: 30, top: 122, rot: 2 },
    { left: 160, top: 128, rot: -3 }
  ]
  return (
    <button className="obj cork" onClick={onOpen} aria-label="Personal board: your own projects">
      <span className="cork-frame">
        <span className="cork-face" style={{ display: 'block' }}>
          {(notes.length ? notes : [{ id: 'hint', text: 'pin a personal task', done: false }]).map(
            (n, i) => (
              <span
                key={n.id}
                className={`sticky ${n.done ? 'done' : ''}`}
                style={{
                  left: spots[i].left,
                  top: spots[i].top,
                  transform: `rotate(${spots[i].rot}deg)`,
                  background: NOTE_COLORS[i]
                }}
              >
                {n.text}
              </span>
            )
          )}
        </span>
      </span>
      <span className="tag">personal board</span>
    </button>
  )
}
