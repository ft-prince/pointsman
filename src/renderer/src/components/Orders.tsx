// "From the commander": orders it proposes for agents. Nothing reaches an agent until you press Send.

import { useState } from 'react'
import type { Proposal } from '../../../shared/types'
import { Icon } from './Icon'

const api = window.pointsman

interface Props {
  proposals: Proposal[]
  onError: (message: string) => void
  onSent: (p: Proposal) => void
}

export function Orders({ proposals, onError, onSent }: Props): React.JSX.Element | null {
  const [busy, setBusy] = useState<string>()
  if (proposals.length === 0) return null

  const act = async (p: Proposal, send: boolean): Promise<void> => {
    setBusy(p.id)
    try {
      if (send) await api.sessions.send(p.sessionId, p.text)
      await api.commander.dismiss(p.id)
      if (send) onSent(p)
    } catch (err) {
      console.error('pointsman: commander order failed', err)
      onError(
        `Couldn't send to ${p.name}: ${err instanceof Error ? err.message.replace(/^.*Error: /, '') : String(err)}`
      )
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <section className="section orders" aria-label="Orders from the commander">
      <div className="section-head">
        <h2>From the commander</h2>
        <span className="muted">{proposals.length} waiting for your yes</span>
      </div>
      {proposals.map((p) => (
        <div key={p.id} className="list-row order">
          <Icon name="sparkle" />
          <div className="order-body">
            <p>
              <b>To {p.name}:</b> {p.text}
            </p>
            {p.reason && <p className="muted">Why: {p.reason}</p>}
          </div>
          <span className="order-actions">
            <button
              className="btn quiet"
              disabled={busy === p.id}
              onClick={() => void act(p, false)}
            >
              Dismiss
            </button>
            <button
              className="btn primary"
              disabled={busy === p.id}
              onClick={() => void act(p, true)}
            >
              Send <Icon name="go" size={14} />
            </button>
          </span>
        </div>
      ))}
    </section>
  )
}
