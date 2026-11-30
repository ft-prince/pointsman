// A wall tile's live screen: a read-only copy of the agent's dock terminal, scaled down to the tile's width.

import { useEffect, useRef, useState } from 'react'
import { openMirror } from '../termRegistry'

/** gap around the copy, px (matches .mon-screen-host's offset) */
const INSET = 6
/** tallest a live screen gets in a tile, px */
const MAX_HEIGHT = 320
/** rows kept visible below the cursor */
const CURSOR_MARGIN = 2

export function LiveScreen({
  ptyId,
  name,
  onOpen
}: {
  ptyId: string
  name: string
  /** show the real tab in the dock */
  onOpen: () => void
}): React.JSX.Element {
  const frame = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState({ scale: 1, height: 220, shift: 0 })

  useEffect(() => {
    const el = host.current
    const box = frame.current
    if (!el || !box) return
    const { term, close } = openMirror(ptyId, el)
    // the copy keeps the tab's columns; shrink it to the tile instead of re-wrapping it, and when it's taller
    // than the tile, slide it up just enough to keep the cursor line (where the agent's prompt is) in view
    const measure = (): void => {
      const screen = el.querySelector<HTMLElement>('.xterm-screen')
      if (!screen?.offsetWidth) return
      const scale = Math.min(1, (box.clientWidth - INSET * 2) / screen.offsetWidth)
      const natural = screen.offsetHeight * scale
      const height = Math.min(MAX_HEIGHT, Math.ceil(natural) + INSET * 2)
      const rowHeight = natural / term.rows
      const cursorBottom = (term.buffer.active.cursorY + 1 + CURSOR_MARGIN) * rowHeight
      const shift = Math.max(
        0,
        Math.min(natural - (height - INSET * 2), cursorBottom - (height - INSET * 2))
      )
      // same numbers: keep the old object so React skips the render
      setFit((old) =>
        old.scale === scale && old.height === height && old.shift === shift
          ? old
          : { scale, height, shift }
      )
    }
    // the cursor moves on every keystroke of output; measure (which forces layout) at most once per frame
    let frameId = 0
    const schedule = (): void => {
      if (frameId) return
      frameId = requestAnimationFrame(() => {
        frameId = 0
        measure()
      })
    }
    const cursor = term.onCursorMove(schedule)
    const observer = new ResizeObserver(schedule)
    observer.observe(box)
    const screen = el.querySelector('.xterm-screen')
    if (screen) observer.observe(screen)
    schedule()
    return () => {
      cancelAnimationFrame(frameId)
      cursor.dispose()
      observer.disconnect()
      close()
    }
  }, [ptyId])

  return (
    <div
      role="button"
      tabIndex={0}
      className="mon-screen"
      ref={frame}
      style={{ height: fit.height }}
      title="Open this agent's terminal in the dock"
      aria-label={`Live screen of ${name}. Open its terminal`}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onOpen()
      }}
    >
      <div
        ref={host}
        className="mon-screen-host"
        style={{ transform: `translateY(${-fit.shift}px) scale(${fit.scale})` }}
        aria-hidden="true"
      />
    </div>
  )
}
