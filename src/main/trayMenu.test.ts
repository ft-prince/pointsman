import { describe, expect, it } from 'vitest'
import type { Light, SessionView } from '../shared/types'
import { trayEntries } from './trayMenu'

const s = (id: string, light: Light): SessionView => ({
  pid: 1,
  sessionId: id,
  name: `agent ${id}`,
  cwd: '/p/shop',
  project: 'shop',
  source: 'terminal',
  light,
  status: 'busy',
  editedFiles: []
})

describe('trayEntries', () => {
  it('lists who needs you first, then who is working', () => {
    const entries = trayEntries([s('a', 'working'), s('b', 'stuck'), s('c', 'idle')])
    expect(entries).toEqual([
      { kind: 'header', label: 'Needs you (1)' },
      { kind: 'session', label: 'agent b · stuck', sessionId: 'b' },
      { kind: 'separator' },
      { kind: 'header', label: 'Working (1)' },
      { kind: 'session', label: 'agent a · shop', sessionId: 'a' }
    ])
  })

  it('says so when nobody is busy', () => {
    expect(trayEntries([s('c', 'idle')])).toEqual([{ kind: 'header', label: 'Everyone is idle' }])
    expect(trayEntries([])).toEqual([{ kind: 'header', label: 'No agents running' }])
  })
})
