import { useCallback, useEffect, useRef, useState } from 'react'
import type { AgentStart, PtyInfo, PtyRequest } from '../../shared/types'
import { disposeTerminal } from './termRegistry'

const api = window.pointsman
/** The assistant answers questions and finds tools: everyday work, so the everyday model. */
const ASSISTANT: AgentStart = { assistant: true, model: 'sonnet', effort: 'medium' }
/** Let the agent take the typed prompt before Enter, so it isn't read as part of a paste. */
const SUBMIT_DELAY_MS = 120

export interface Terminals {
  ptys: PtyInfo[]
  active?: string
  exited: ReadonlySet<string>
  setActive: (id: string) => void
  open: (req: PtyRequest) => Promise<void>
  close: (id: string) => void
  startAssistant: () => void
  /** type a request into the assistant (starting it if needed) and send it */
  ask: (prompt: string) => void
}

export function useTerminals(onError: (message: string) => void): Terminals {
  const [ptys, setPtys] = useState<PtyInfo[]>([])
  const [active, setActive] = useState<string>()
  const [exited, setExited] = useState<ReadonlySet<string>>(new Set())

  const open = useCallback(
    async (req: PtyRequest) => {
      try {
        const info = await api.pty.create(req)
        setPtys((prev) => [...prev, info])
        setActive(info.id)
      } catch (err) {
        console.error('pointsman: could not open a terminal', err)
        onError("Couldn't open a terminal. Check that your shell starts normally.")
      }
    },
    [onError]
  )

  const startAssistant = useCallback(
    () => void open({ agent: ASSISTANT, title: 'Commander' }),
    [open]
  )

  useEffect(() => api.pty.onExit((id) => setExited((prev) => new Set(prev).add(id))), [])
  // team agents are started by main: show their tabs too (without stealing focus)
  useEffect(
    () =>
      api.pty.onCreated((info) =>
        setPtys((prev) => (prev.some((p) => p.id === info.id) ? prev : [...prev, info]))
      ),
    []
  )

  // after a window reload the shells are still running in main: pick them up; else start the assistant
  useEffect(() => {
    let live = true
    api.pty
      .list()
      .then((list) => {
        if (!live) return
        if (list.length === 0) return startAssistant()
        setPtys(list)
        setActive(list[0].id)
      })
      .catch((err: unknown) => console.error('pointsman: pty list failed', err))
    return () => {
      live = false
    }
  }, [startAssistant])

  const close = (id: string): void => {
    api.pty.kill(id)
    disposeTerminal(id)
    setPtys((prev) => {
      const rest = prev.filter((p) => p.id !== id)
      setActive((cur) => (cur === id ? rest.at(-1)?.id : cur))
      return rest
    })
  }

  // a second ask while the assistant is still starting must not start another one
  const starting = useRef<Promise<void> | null>(null)
  const ask = (prompt: string): void => {
    const helper = ptys.find((p) => p.kind === 'assistant' && !exited.has(p.id))
    if (!helper) {
      if (starting.current) return
      starting.current = open({
        agent: { ...ASSISTANT, task: prompt },
        title: 'Commander'
      }).finally(() => (starting.current = null))
      return
    }
    setActive(helper.id)
    api.pty.write(helper.id, prompt)
    setTimeout(() => api.pty.write(helper.id, '\r'), SUBMIT_DELAY_MS)
  }

  return { ptys, active, exited, setActive, open, close, startAssistant, ask }
}
