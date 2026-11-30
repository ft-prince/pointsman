// The ⌘K box: type to find any agent, port, view or action, Enter to run it.

import { useEffect, useMemo, useRef, useState } from 'react'
import { activeIndex, rankItems, stepActive, type PaletteItem } from '../palette'
import { Icon } from './Icon'

export function Palette({
  items,
  onClose
}: {
  items: PaletteItem[]
  onClose: () => void
}): React.JSX.Element {
  const [query, setQuery] = useState('')
  // by id, not position: the list re-ranks every few seconds and Enter must run the item you see highlighted
  const [activeId, setActiveId] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const shown = useMemo(() => rankItems(items, query), [items, query])
  const current = activeIndex(shown, activeId)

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
      ArrowDown: () => setActiveId(stepActive(shown, activeId, 1)),
      ArrowUp: () => setActiveId(stepActive(shown, activeId, -1)),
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
              setActiveId(null)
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
                onMouseMove={() => setActiveId(item.id)}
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
