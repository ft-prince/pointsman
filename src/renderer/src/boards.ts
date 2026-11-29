// Office vs personal boards, and your own checklist. Stored in localStorage: it's yours, per machine.

import { useCallback, useEffect, useState } from 'react'

export type BoardKind = 'office' | 'personal'

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
  board: BoardKind
  /** folder an agent should start in for this item */
  cwd?: string
  createdAt: number
}

const CHECKLIST_KEY = 'pointsman.checklist.v1'
const OVERRIDES_KEY = 'pointsman.boardOverrides.v1'
/** ponytail: folder names that mean "personal" by default; per-project overrides cover the rest */
const PERSONAL_HINT = /(^|\/)(personal|personal-projects|side|play|hobby|me)(\/|$)/i

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch (err) {
    console.error(`pointsman: could not read ${key}`, err)
    return fallback
  }
}

function usePersisted<T>(key: string, fallback: T): [T, (next: (prev: T) => T) => void] {
  const [value, setValue] = useState<T>(() => load(key, fallback))
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value))
  }, [key, value])
  return [value, setValue]
}

export function useBoards(): {
  boardOf: (cwd: string) => BoardKind
  moveProject: (cwd: string, board: BoardKind) => void
} {
  const [overrides, setOverrides] = usePersisted<Record<string, BoardKind>>(OVERRIDES_KEY, {})
  const boardOf = useCallback(
    (cwd: string): BoardKind => overrides[cwd] ?? (PERSONAL_HINT.test(cwd) ? 'personal' : 'office'),
    [overrides]
  )
  const moveProject = useCallback(
    (cwd: string, board: BoardKind) => setOverrides((prev) => ({ ...prev, [cwd]: board })),
    [setOverrides]
  )
  return { boardOf, moveProject }
}

export function useChecklist(): {
  items: ChecklistItem[]
  add: (text: string, board: BoardKind, cwd?: string) => void
  toggle: (id: string) => void
  remove: (id: string) => void
} {
  const [items, setItems] = usePersisted<ChecklistItem[]>(CHECKLIST_KEY, [])
  return {
    items,
    add: (text, board, cwd) => {
      const t = text.trim().slice(0, 300)
      if (!t) return
      setItems((prev) => [
        ...prev,
        { id: crypto.randomUUID(), text: t, done: false, board, cwd, createdAt: Date.now() }
      ])
    },
    toggle: (id) =>
      setItems((prev) => prev.map((i) => (i.id === id ? { ...i, done: !i.done } : i))),
    remove: (id) => setItems((prev) => prev.filter((i) => i.id !== id))
  }
}
