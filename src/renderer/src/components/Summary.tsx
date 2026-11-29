import type { SessionView } from '../../../shared/types'
import { allUsage, needsYou, usageText } from '../format'

/** Top bar: who needs you, who's working, and the running spend. */
export function Summary({ sessions }: { sessions: SessionView[] }): React.JSX.Element | null {
  if (sessions.length === 0) return null
  const hot = sessions.filter(needsYou).length
  const working = sessions.filter((s) => s.light === 'working').length
  const idle = sessions.filter((s) => s.light === 'idle').length
  const rest = [working && `${working} working`, idle && `${idle} idle`].filter(Boolean)
  const spend = usageText(allUsage(sessions))
  return (
    <span
      className="summary"
      aria-live="polite"
      title="Spend is estimated at API list prices for the agents running now. Plans with a monthly price don't pay per token."
    >
      {hot > 0 && <span className="hot">{hot} need you</span>}
      {hot > 0 && rest.length > 0 && ' · '}
      {rest.join(' · ')}
      {spend && <span className="spend"> · {spend}</span>}
    </span>
  )
}
