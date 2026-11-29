// Where the dock sits and how big it is, remembered per machine.

import { useState } from 'react'
import type { IconName } from './components/Icon'

export type DockSide = 'left' | 'right' | 'bottom'

export interface DockLayout {
  side: DockSide
  /** px: width for left/right, height for bottom */
  size: number
  open: boolean
}

const STORE_KEY = 'pointsman.dock'
export const MIN_SIZE = 260
export const MAX_SHARE = 0.7
const DEFAULT_LAYOUT: DockLayout = { side: 'right', size: 460, open: true }
export const SIDES: { side: DockSide; icon: IconName; label: string }[] = [
  { side: 'left', icon: 'dockLeft', label: 'Dock on the left' },
  { side: 'bottom', icon: 'dockBottom', label: 'Dock at the bottom' },
  { side: 'right', icon: 'dockRight', label: 'Dock on the right' }
]

function load(): DockLayout {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null')
    if (!raw || typeof raw !== 'object') return DEFAULT_LAYOUT
    const r = raw as Partial<DockLayout>
    return {
      side: SIDES.some((s) => s.side === r.side) ? (r.side as DockSide) : DEFAULT_LAYOUT.side,
      size: typeof r.size === 'number' && r.size >= MIN_SIZE ? r.size : DEFAULT_LAYOUT.size,
      open: r.open !== false
    }
  } catch {
    return DEFAULT_LAYOUT
  }
}

export function useDockLayout(): [DockLayout, (patch: Partial<DockLayout>) => void] {
  const [layout, setLayout] = useState(load)
  const update = (patch: Partial<DockLayout>): void =>
    setLayout((cur) => {
      const next = { ...cur, ...patch }
      localStorage.setItem(STORE_KEY, JSON.stringify(next))
      return next
    })
  return [layout, update]
}
