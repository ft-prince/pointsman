// One row of filters for GitHub results: sort, minimum stars, language and (for Trending) how new.

import {
  REPO_LANGUAGES,
  type RepoFilter,
  type RepoLanguage,
  type RepoSort
} from '../../../shared/types'

const SORTS: { id: RepoSort; label: string }[] = [
  { id: 'stars', label: 'Most stars' },
  { id: 'updated', label: 'Recently updated' },
  { id: 'forks', label: 'Most forks' }
]
const STARS: { min: number; label: string }[] = [
  { min: 0, label: 'Any' },
  { min: 10, label: '10+' },
  { min: 100, label: '100+' },
  { min: 1000, label: '1k+' }
]
const RANGES: { days: number; label: string }[] = [
  { days: 7, label: 'This week' },
  { days: 30, label: 'This month' },
  { days: 90, label: 'Last 3 months' },
  { days: 0, label: 'Any time' }
]
const ANY = ''

interface Props {
  filter: RepoFilter
  onChange: (f: RepoFilter) => void
  /** Trending only: created within this many days (0 = any time) */
  days?: number
  onDays?: (days: number) => void
}

export function RepoFilters({ filter, onChange, days, onDays }: Props): React.JSX.Element {
  return (
    <div className="repo-filters" role="group" aria-label="Filter GitHub results">
      <Pick
        label="Sort"
        value={filter.sort}
        options={SORTS.map((s) => [s.id, s.label])}
        onChange={(v) => onChange({ ...filter, sort: v as RepoSort })}
      />
      <Pick
        label="Stars"
        value={String(filter.minStars)}
        options={STARS.map((s) => [String(s.min), s.label])}
        onChange={(v) => onChange({ ...filter, minStars: Number(v) })}
      />
      <Pick
        label="Language"
        value={filter.language ?? ANY}
        options={[[ANY, 'Any'], ...REPO_LANGUAGES.map((l): [string, string] => [l, l])]}
        onChange={(v) =>
          onChange({ ...filter, language: v === ANY ? undefined : (v as RepoLanguage) })
        }
      />
      {days !== undefined && onDays && (
        <Pick
          label="Created"
          value={String(days)}
          options={RANGES.map((r) => [String(r.days), r.label])}
          onChange={(v) => onDays(Number(v))}
        />
      )}
    </div>
  )
}

function Pick({
  label,
  value,
  options,
  onChange
}: {
  label: string
  value: string
  options: [string, string][]
  onChange: (v: string) => void
}): React.JSX.Element {
  return (
    <label className="repo-pick">
      <span>{label}</span>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}
