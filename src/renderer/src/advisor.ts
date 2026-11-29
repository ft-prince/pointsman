// Rule-based model and effort recommender for a new agent's task. Pure: no I/O, no state.
import { EFFORTS } from '../../shared/types'
import type { Effort, ModelAlias } from '../../shared/types'

export interface Advice {
  model: ModelAlias
  effort: Effort
  reason: string
}

/** Current lineup; prices per million tokens, input / output (as of 2026-11). */
export const MODEL_INFO: Record<ModelAlias, { label: string; blurb: string; price: string }> = {
  haiku: {
    label: 'Haiku',
    blurb: 'Fastest and cheapest',
    price: '$0.10 in / $0.50 out per million tokens'
  },
  sonnet: {
    label: 'Sonnet',
    blurb: 'Everyday coding',
    price: '$2 in / $10 out per million tokens'
  },
  opus: {
    label: 'Opus',
    blurb: 'Harder multi-file work',
    price: '$4 in / $20 out per million tokens'
  },
  fable: {
    label: 'Fable',
    blurb: 'Most capable, long runs',
    price: '$8 in / $40 out per million tokens'
  }
}

export const EFFORT_INFO: Record<Effort, string> = {
  low: 'Quick and cheap, fewer tool calls.',
  medium: 'Balanced: a good default for routine coding.',
  high: 'For work that needs real thinking.',
  xhigh: 'For the hardest coding and agent tasks.',
  max: 'Only when correctness matters more than time and cost.'
}

interface Tier {
  model: ModelAlias
  effort: Effort
  reason: string
  patterns: readonly RegExp[]
}

// Checked in order: the strongest tier that matches wins.
const TIERS: readonly Tier[] = [
  {
    model: 'fable',
    effort: 'high',
    reason: 'Long, demanding work: the most capable model pays off here',
    patterns: [
      /\bfrom scratch\b/,
      /\b(whole|entire|full|complete|new) (app|application|system|product|platform)\b/,
      /\bgreenfield\b/,
      /\bresearch/,
      /\balgorithms?\b/,
      /\bautonomous/,
      /\blong[- ]running\b/,
      /\blong[- ]horizon\b/,
      /\bovernight\b/
    ]
  },
  {
    model: 'opus',
    effort: 'high',
    reason: 'Harder multi-file work: worth the stronger model',
    patterns: [
      /\brefactor/,
      /\bmigrat/,
      /\barchitect/,
      /\bdesign (decision|doc|review)/,
      /\bsystem design\b/,
      /\brace conditions?\b/,
      /\bflaky\b/,
      /\bperformance\b/,
      /\bperf\b/,
      /\bmemory\b/,
      /\bleaks?\b/,
      /\bdeadlocks?\b/,
      /\bconcurren/,
      /\bintermittent/,
      /\bsecurity\b/,
      /\bvulnerab/,
      /\bmulti[- ]file\b/,
      /\bacross the (codebase|repo)\b/
    ]
  },
  {
    model: 'haiku',
    effort: 'low',
    reason: 'Small mechanical change: the fastest, cheapest model is enough',
    patterns: [
      /\brenam/,
      /\btypos?\b/,
      /\bformat/,
      /\blint/,
      /\bprettier\b/,
      /\bexplain/,
      /\bsummar/,
      /\bcommit messages?\b/,
      /\blook up\b/,
      /\blookup\b/,
      /\bdocs\b/,
      /\bcomments?\b/,
      /\bone[- ]line\b/,
      /\bsmall (edit|change|fix)\b/,
      /\bquick\b/
    ]
  },
  {
    model: 'sonnet',
    effort: 'medium',
    reason: 'Everyday coding work: Sonnet handles it well at a fair price',
    patterns: [
      /\bfeature/,
      /\bbugs?\b/,
      /\bfix/,
      /\btests?\b/,
      /\bcomponents?\b/,
      /\bendpoints?\b/,
      /\bapi\b/,
      /\bimplement/,
      /\badd\b/
    ]
  }
]

const DEFAULT_ADVICE: Advice = {
  model: 'sonnet',
  effort: 'medium',
  reason: 'Everyday coding: a good default'
}

const CARE_PATTERN = /\b(carefully|careful|thorough|thoroughly|production|critical)\b/
const EFFORT_CEILING: Effort = 'xhigh'

function bump(effort: Effort): Effort {
  const next = EFFORTS[EFFORTS.indexOf(effort) + 1]
  if (!next || EFFORTS.indexOf(next) > EFFORTS.indexOf(EFFORT_CEILING)) return effort
  return next
}

export function advise(task: string): Advice {
  const text = task.toLowerCase()
  const tier = TIERS.find((t) => t.patterns.some((p) => p.test(text)))
  const base = tier
    ? { model: tier.model, effort: tier.effort, reason: tier.reason }
    : { ...DEFAULT_ADVICE }
  if (!CARE_PATTERN.test(text)) return { ...base, reason: `${base.reason}.` }
  const effort = bump(base.effort)
  if (effort === base.effort) return { ...base, reason: `${base.reason}.` }
  return { ...base, effort, reason: `${base.reason}, with one level more effort for extra care.` }
}
