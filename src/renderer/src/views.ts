// The app's views, in top-bar order (⌘1-5).

export type View = 'agents' | 'board' | 'ports' | 'discover' | 'tools'
export const VIEWS: { id: View; label: string }[] = [
  { id: 'agents', label: 'Agents' },
  { id: 'board', label: 'Board' },
  { id: 'ports', label: 'Ports' },
  { id: 'discover', label: 'Discover' },
  { id: 'tools', label: 'Tools' }
]
