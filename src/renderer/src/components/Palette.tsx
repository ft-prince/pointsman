// The ⌘K box: type to find any agent, port, view or action, Enter to run it.

import { useEffect, useMemo, useRef, useState } from 'react'
import { rankItems, type PaletteItem } from '../palette'
import { Icon } from './Icon'

export function Palette({
  items,
  onClose
}: {
  items: PaletteItem[]
  onClose: () => void
}): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const shown = useMemo(() => rankItems(items, query), [items, query])
  const current = Math.min(active, Math.max(0, shown.length - 1))

  useEffect(() => input.current?.focus(), [])
  useEffect(() => {
    list.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [current])

  const run = (item: PaletteItem | undefined): void => {
    if (!item) return
    onClose()
    item.run()
  }

  const onKey = (e: React.KeyboardEvent): void => {
    const moves: Record<string, () => void> = {
      ArrowDown: () => setActive((current + 1) % Math.max(1, shown.length)),
      ArrowUp: () => setActive((current - 1 + shown.length) % Math.max(1, shown.length)),
      Enter: () => run(shown[current]),
      Escape: onClose
    }
    const move = moves[e.key]
    if (!move) return
    e.preventDefault()
    move()
  }

  return (
    <div className="pal-backdrop" onMouseDown={onClose}>
      <div
        className="pal"
        role="dialog"
        aria-modal="true"
        aria-label="Find anything"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={onKey}
      >
        <div className="pal-input">
          <Icon name="search" />
          <input
            ref={input}
            value={query}
            placeholder="Go to an agent, open a port, run an action…"
            aria-label="Find anything"
            aria-controls="pal-list"
            aria-activedescendant={shown[current] ? `pal-${shown[current].id}` : undefined}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
          />
          <kbd>esc</kbd>
        </div>
        <div className="pal-list" id="pal-list" role="listbox" ref={list}>
          {shown.length === 0 && <p className="note pal-empty">Nothing matches “{query}”.</p>}
          {shown.map((item, i) => (
            <div key={item.id}>
              {(i === 0 || shown[i - 1].group !== item.group) && (
                <div className="pal-group">{item.group}</div>
              )}
              <div
                id={`pal-${item.id}`}
                data-index={i}
                role="option"
                aria-selected={i === current}
                className="pal-item"
                onMouseMove={() => setActive(i)}
                onClick={() => run(item)}
              >
                <span className="pal-label">{item.label}</span>
                {item.hint && <span className="pal-hint">{item.hint}</span>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
