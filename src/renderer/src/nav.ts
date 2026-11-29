import type { BoardKind } from './boards'

export type Tab = 'desk' | 'board' | 'journey' | 'today' | 'toolbox' | 'console'

export const TABS: { id: Tab; label: string }[] = [
  { id: 'desk', label: 'Desk' },
  { id: 'board', label: 'Board' },
  { id: 'journey', label: 'Journey' },
  { id: 'today', label: 'Today' },
  { id: 'toolbox', label: 'Toolbox' },
  { id: 'console', label: 'Console' }
]

export interface GoOptions {
  board?: BoardKind
  sessionId?: string
  /** open the console with the "start an agent" picker */
  newAgent?: boolean
}

export type Go = (tab: Tab, opts?: GoOptions) => void
