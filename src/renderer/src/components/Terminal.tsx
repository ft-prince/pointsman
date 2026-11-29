// Shows one dock tab's terminal, kept sized to its box. The terminals themselves live in termRegistry.ts.

import { useEffect, useRef } from 'react'
import { api, entry } from '../termRegistry'

/** Shows the terminal for `id`, kept sized to its box. */
export function TerminalView({ id }: { id: string }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const { term, fit, host } = entry(id)
    el.appendChild(host)
    const resize = (): void => {
      if (!el.clientWidth || !el.clientHeight) return
      fit.fit()
      api.pty.resize(id, term.cols, term.rows)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    requestAnimationFrame(() => {
      resize()
      term.focus()
    })
    return () => {
      observer.disconnect()
      host.remove()
    }
  }, [id])
  return <div className="term" ref={box} />
}
