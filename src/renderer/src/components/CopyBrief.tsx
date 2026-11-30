// "Copy brief": a handoff note for one agent, to paste into another agent so it starts from facts, not guesses.

import { useContext, useState } from 'react'
import type { SessionView } from '../../../shared/types'
import { briefFor } from '../brief'
import { PlansContext } from '../hooks'
import { Icon } from './Icon'

const COPIED_MS = 2000

export function CopyBrief({
  s,
  compact
}: {
  s: SessionView
  compact?: boolean
}): React.JSX.Element {
  const plans = useContext(PlansContext)
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const copy = async (e: React.MouseEvent): Promise<void> => {
    e.stopPropagation()
    try {
      // the latest history, read at click time, so the note is as fresh as it can be
      const journey = await window.pointsman.journey.get(s.sessionId)
      const plan = plans.find((p) => p.sessionId === s.sessionId)
      await navigator.clipboard.writeText(briefFor(s, journey, plan, Date.now()))
      setState('copied')
    } catch (err) {
      console.error('pointsman: copy brief failed', err)
      setState('failed')
    }
    setTimeout(() => setState('idle'), COPIED_MS)
  }
  const label = state === 'copied' ? 'Copied' : state === 'failed' ? "Couldn't copy" : 'Copy brief'
  const hint = `Copy a handoff note for ${s.name}: its task, state, task list, files and last reply`
  return compact ? (
    <button
      className="icon-btn"
      title={state === 'idle' ? hint : label}
      aria-label={hint}
      onClick={(e) => void copy(e)}
    >
      <Icon name={state === 'copied' ? 'check' : 'copy'} />
    </button>
  ) : (
    <button className="btn quiet" title={hint} onClick={(e) => void copy(e)}>
      <Icon name={state === 'copied' ? 'check' : 'copy'} size={14} /> {label}
    </button>
  )
}
