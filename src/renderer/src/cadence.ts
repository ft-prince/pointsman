import type { Autopilot } from '../../shared/types'

const DAY_NAMES = [
  'Sundays',
  'Mondays',
  'Tuesdays',
  'Wednesdays',
  'Thursdays',
  'Fridays',
  'Saturdays'
]

/** "Daily at 09:00", "Weekdays at 18:30", "Mondays at 08:00". */
export function cadenceText(a: Pick<Autopilot, 'cadence' | 'at' | 'day'>): string {
  const when =
    a.cadence === 'daily' ? 'Daily' : a.cadence === 'weekdays' ? 'Weekdays' : DAY_NAMES[a.day ?? 1]
  return `${when} at ${a.at}`
}
