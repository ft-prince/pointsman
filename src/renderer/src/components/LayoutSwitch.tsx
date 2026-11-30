import { Icon } from './Icon'

export type AgentsLayout = 'list' | 'wall' | 'map'

const OPTIONS: { id: AgentsLayout; label: string; hint: string }[] = [
  { id: 'list', label: 'List', hint: 'One line per agent, grouped by project' },
  { id: 'wall', label: 'Wall', hint: 'A live tile per agent, with orders' },
  { id: 'map', label: 'Map', hint: 'A line per project; agents move along as they work' }
]

/** List, Wall or Map: three ways to look at the same agents. */
export function LayoutSwitch({
  value,
  onChange
}: {
  value: AgentsLayout
  onChange: (v: AgentsLayout) => void
}): React.JSX.Element {
  return (
    <span className="layout-switch" role="radiogroup" aria-label="Layout">
      {OPTIONS.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={value === o.id}
          title={o.hint}
          onClick={() => onChange(o.id)}
        >
          <Icon name={o.id} size={14} /> {o.label}
        </button>
      ))}
    </span>
  )
}
