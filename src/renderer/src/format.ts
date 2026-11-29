import type { Light, SessionView } from '../../shared/types'

export const LIGHT_LABEL: Record<Light, string> = {
  working: 'working',
  waiting: 'your turn',
  stuck: 'stuck',
  idle: 'parked'
}

export const LIGHT_ORDER: Light[] = ['stuck', 'waiting', 'working', 'idle']

export const FLAP_TONE: Record<Light, 'green' | 'amber' | 'red' | 'dim'> = {
  working: 'green',
  waiting: 'amber',
  stuck: 'red',
  idle: 'dim'
}

export function timeAgo(then: number | undefined, now: number): string {
  if (!then) return '—'
  const s = Math.max(0, Math.round((now - then) / 1000))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.round(s / 60)}m`
  if (s < 86400) return `${Math.round(s / 3600)}h`
  return `${Math.round(s / 86400)}d`
}

/** Path relative to the session's folder, else the last two segments, so the filename is always visible. */
export const shortPath = (file: string, cwd: string): string => {
  if (file.startsWith(cwd + '/')) return file.slice(cwd.length + 1)
  const parts = file.split('/').filter(Boolean)
  return parts.length > 2 ? `…/${parts.slice(-2).join('/')}` : file
}

export const fileName = (file: string): string => file.split('/').pop() ?? file

export const byLight = (a: SessionView, b: SessionView): number =>
  LIGHT_ORDER.indexOf(a.light) - LIGHT_ORDER.indexOf(b.light) ||
  (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0)

/** The most urgent light on the desk: drives the lamp and the menu-bar colour. */
export function worstLight(sessions: SessionView[]): Light {
  return LIGHT_ORDER.find((l) => sessions.some((s) => s.light === l)) ?? 'idle'
}
