// The dock: the assistant and every terminal, beside the main view. Drag its grip onto an edge (or use
// the three layout buttons) to put it left, right or bottom; drag the splitter to resize. Remembered.

import type { PtyInfo } from '../../../shared/types'
import { MAX_SHARE, MIN_SIZE, SIDES, type DockLayout, type DockSide } from '../dockLayout'
import { Icon } from './Icon'
import { TerminalView } from './Terminal'

/** Drag handle between the main view and the dock. */
export function Splitter({
  layout,
  update
}: {
  layout: DockLayout
  update: (p: Partial<DockLayout>) => void
}): React.JSX.Element {
  const vertical = layout.side !== 'bottom'
  const onPointerDown = (e: React.PointerEvent): void => {
    e.preventDefault()
    const start = vertical ? e.clientX : e.clientY
    const startSize = layout.size
    const limit = (vertical ? window.innerWidth : window.innerHeight) * MAX_SHARE
    const sign = layout.side === 'left' ? 1 : -1
    const move = (ev: PointerEvent): void => {
      const delta = (vertical ? ev.clientX : ev.clientY) - start
      update({ size: Math.round(Math.min(limit, Math.max(MIN_SIZE, startSize + sign * delta))) })
    }
    const up = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      document.body.classList.remove('resizing')
    }
    document.body.classList.add('resizing')
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  return (
    <div
      className={`splitter ${vertical ? 'v' : 'h'}`}
      role="separator"
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      onPointerDown={onPointerDown}
    />
  )
}

/** Edge targets shown while the dock grip is dragged. */
export function DropZones({ onDrop }: { onDrop: (side: DockSide) => void }): React.JSX.Element {
  return (
    <div className="drop-zones">
      {SIDES.map(({ side, label }) => (
        <div
          key={side}
          className={`drop-zone ${side}`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            onDrop(side)
          }}
        >
          <span>{label}</span>
        </div>
      ))}
    </div>
  )
}

interface DockProps {
  layout: DockLayout
  update: (p: Partial<DockLayout>) => void
  ptys: PtyInfo[]
  active?: string
  exited: ReadonlySet<string>
  onActivate: (id: string) => void
  onClose: (id: string) => void
  onNewShell: () => void
  onNewAgent: () => void
  onStartAssistant: () => void
  onDragging: (dragging: boolean) => void
}

export function Dock(p: DockProps): React.JSX.Element {
  const hasAssistant = p.ptys.some((t) => t.kind === 'assistant')
  return (
    <aside className={`dock ${p.layout.side}`} aria-label="Assistant and terminals">
      <header className="dock-head">
        <span
          className="grip"
          draggable
          title="Drag to move the dock"
          onDragStart={(e) => {
            e.dataTransfer.setData('text/plain', 'dock')
            p.onDragging(true)
          }}
          onDragEnd={() => p.onDragging(false)}
        >
          <Icon name="grip" />
        </span>
        <div className="dock-tabs" role="tablist">
          {p.ptys.map((t) => (
            <span
              key={t.id}
              className={`dock-tab ${t.kind} ${p.exited.has(t.id) ? 'ended' : ''}`}
              aria-selected={p.active === t.id}
            >
              <button
                role="tab"
                aria-selected={p.active === t.id}
                onClick={() => p.onActivate(t.id)}
              >
                <Icon name={t.kind === 'assistant' ? 'sparkle' : 'terminal'} size={14} />
                {t.title}
              </button>
              <button className="x" aria-label={`Close ${t.title}`} onClick={() => p.onClose(t.id)}>
                <Icon name="close" size={12} />
              </button>
            </span>
          ))}
          <button
            className="icon-btn"
            title="New terminal"
            aria-label="New terminal"
            onClick={p.onNewShell}
          >
            <Icon name="plus" />
          </button>
        </div>
        <span className="dock-tools">
          {SIDES.map(({ side, icon, label }) => (
            <button
              key={side}
              className="icon-btn"
              aria-pressed={p.layout.side === side}
              title={label}
              aria-label={label}
              onClick={() => p.update({ side })}
            >
              <Icon name={icon} />
            </button>
          ))}
          <button
            className="icon-btn"
            title="Hide the dock"
            aria-label="Hide the dock"
            onClick={() => p.update({ open: false })}
          >
            <Icon name="close" />
          </button>
        </span>
      </header>
      <div className="dock-body">
        {p.active ? (
          <TerminalView key={p.active} id={p.active} />
        ) : (
          <div className="empty">
            <h2>Nothing open here</h2>
            <p>
              The assistant finds plugins and suggests a model for a task. Terminals run anything.
            </p>
            <span style={{ display: 'flex', gap: 8 }}>
              {!hasAssistant && (
                <button className="btn primary" onClick={p.onStartAssistant}>
                  <Icon name="sparkle" size={14} /> Start the assistant
                </button>
              )}
              <button className="btn" onClick={p.onNewAgent}>
                New agent
              </button>
              <button className="btn quiet" onClick={p.onNewShell}>
                New terminal
              </button>
            </span>
          </div>
        )}
      </div>
    </aside>
  )
}
