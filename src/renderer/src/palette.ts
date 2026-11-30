// Pure: what the ⌘K box shows for a query. Items are built in App from live state.

export interface PaletteItem {
  id: string
  group: string
  label: string
  /** extra words to match and to show muted, e.g. the project */
  hint?: string
  run: () => void
}

const MAX_RESULTS = 40

/** 3: label starts with the query · 2: a word in it does · 1: it appears anywhere (label or hint). */
function score(item: PaletteItem, q: string): number {
  const label = item.label.toLowerCase()
  if (label.startsWith(q)) return 3
  if (label.split(/[\s:·/-]+/).some((w) => w.startsWith(q))) return 2
  return `${label} ${(item.hint ?? '').toLowerCase()}`.includes(q) ? 1 : 0
}

/** Matching items, best first; every query word must match. Empty query: everything, in the given order. */
export function rankItems(items: PaletteItem[], query: string): PaletteItem[] {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return items.slice(0, MAX_RESULTS)
  return items
    .map((item, i) => ({ item, i, s: words.map((w) => score(item, w)) }))
    .filter((r) => r.s.every((x) => x > 0))
    .sort((a, b) => b.s.reduce((x, y) => x + y, 0) - a.s.reduce((x, y) => x + y, 0) || a.i - b.i)
    .slice(0, MAX_RESULTS)
    .map((r) => r.item)
}

/** Where the highlight is: the item with this id, else the first one. The list re-ranks as live state changes,
 * so the highlight follows the item, not a position. */
export function activeIndex(shown: PaletteItem[], activeId: string | null): number {
  const i = shown.findIndex((item) => item.id === activeId)
  return i === -1 ? 0 : i
}

/** The id `step` places away from the highlighted item, wrapping around; null when nothing is shown. */
export function stepActive(
  shown: PaletteItem[],
  activeId: string | null,
  step: number
): string | null {
  if (shown.length === 0) return null
  const next = (activeIndex(shown, activeId) + step + shown.length) % shown.length
  return shown[next].id
}
