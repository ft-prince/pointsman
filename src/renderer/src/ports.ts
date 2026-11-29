// Wording for the Ports view: where a port is reachable, which project it belongs to, and what Stop will do.

import type { PortInfo } from '../../shared/types'

const ALL_INTERFACES = new Set(['*', '0.0.0.0', '[::]'])
const LOOPBACK = new Set(['127.0.0.1', '[::1]', 'localhost'])

/** "*" → "all interfaces", loopback → "this Mac only", anything else as it is. */
export function addressLabel(address: string): string {
  if (ALL_INTERFACES.has(address)) return 'all interfaces'
  if (LOOPBACK.has(address)) return 'this Mac only'
  return address
}

/** The folder's last segment: "/Users/me/code/shop/" → "shop". */
export function projectName(cwd: string): string {
  const parts = cwd.split('/').filter(Boolean)
  return parts.at(-1) ?? cwd
}

/** Stop ends the whole program, so say which other ports go with it. */
export function stopTitle(row: PortInfo, ports: PortInfo[]): string {
  const others = [
    ...new Set(ports.filter((p) => p.pid === row.pid && p.port !== row.port).map((p) => p.port))
  ]
  const base = `Stops ${row.process} (pid ${row.pid})`
  return others.length === 0
    ? base
    : `${base}, which also holds ${others.map((p) => `:${p}`).join(', ')}`
}

/** Electron prefixes errors from the main process ("Error invoking remote method …: Error: "). */
export function plainStopError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err)
  return message.replace(/^.*Error: /, '') || "Couldn't stop that program."
}
