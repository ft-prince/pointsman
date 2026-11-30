// App-level data hooks: toasts, toolbox inventory, listening ports, recent sessions.

import { createContext, useCallback, useEffect, useRef, useState } from 'react'
import type { AgentPlan, Inventory, PortInfo, RecentSession } from '../../shared/types'

const TOAST_MS = 4000
const RECENT_EVERY_MS = 60_000
const api = window.pointsman

/** Electron wraps main-process errors as "Error invoking remote method 'x': Error: <message>". */
export const plainError = (err: unknown): string =>
  (err instanceof Error ? err.message : String(err)).replace(/^.*Error: /, '')

export function useToast(): [string, (msg: string) => void] {
  const [msg, setMsg] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const show = useCallback((m: string) => {
    clearTimeout(timer.current)
    setMsg(m)
    timer.current = setTimeout(() => setMsg(''), TOAST_MS)
  }, [])
  return [msg, show]
}

export function useInventory(): [Inventory | null, () => void] {
  const [inventory, setInventory] = useState<Inventory | null>(null)
  const fail = (e: unknown): void => console.error('pointsman: toolbox failed', e)
  useEffect(() => {
    api.toolbox.inventory().then(setInventory).catch(fail)
  }, [])
  const rescan = (): void => {
    setInventory(null)
    api.toolbox.rescan().then(setInventory).catch(fail)
  }
  return [inventory, rescan]
}

const PORTS_EVERY_MS = 10_000

/** Listening ports, refreshed every 10 s (lsof is cheap; per-program details are cached in main). */
export function usePorts(): { ports: PortInfo[] | null; error: string; refresh: () => void } {
  const [ports, setPorts] = useState<PortInfo[] | null>(null)
  const [error, setError] = useState('')
  const refresh = useCallback(() => {
    api.ports
      .list()
      .then((list) => {
        setPorts(list)
        setError('')
      })
      .catch((err: unknown) => {
        console.error('pointsman: ports failed', err)
        setError("Couldn't list ports.")
      })
  }, [])
  useEffect(() => {
    refresh()
    const t = setInterval(refresh, PORTS_EVERY_MS)
    return () => clearInterval(t)
  }, [refresh])
  return { ports, error, refresh }
}

/** Sessions that ended in the last days, refreshed every minute and on demand. */
export function useRecent(): { recent: RecentSession[] | null; refresh: () => void } {
  const [recent, setRecent] = useState<RecentSession[] | null>(null)
  const refresh = useCallback(() => {
    api.recent
      .list()
      .then(setRecent)
      .catch((err: unknown) => console.error('pointsman: recent sessions failed', err))
  }, [])
  useEffect(() => {
    refresh()
    const t = setInterval(refresh, RECENT_EVERY_MS)
    return () => clearInterval(t)
  }, [refresh])
  return { recent, refresh }
}

const PLANS_EVERY_MS = 10_000

/** Each live agent's own task list (what it recorded), shared with rows and tiles without prop threading. */
export const PlansContext = createContext<AgentPlan[]>([])

export function usePlans(): AgentPlan[] {
  const [plans, setPlans] = useState<AgentPlan[]>([])
  useEffect(() => {
    const load = (): void =>
      void api.plans
        .get()
        .then(setPlans)
        .catch((err: unknown) => console.error('pointsman: plans failed', err))
    load()
    const t = setInterval(load, PLANS_EVERY_MS)
    return () => clearInterval(t)
  }, [])
  return plans
}
