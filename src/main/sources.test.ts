import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { isSameProcess } from './sources'

describe.runIf(process.platform === 'darwin')('isSameProcess (real ps)', () => {
  it('accepts the process that really started then, and rejects a reused pid', async () => {
    const start = execFileSync('ps', ['-o', 'lstart=', '-p', String(process.pid)], {
      env: { ...process.env, TZ: 'UTC' }
    }).toString()
    expect(await isSameProcess(process.pid, start)).toBe(true)
    expect(await isSameProcess(process.pid, 'Thu Jan  1 00:00:00 2015')).toBe(false)
  })

  it('trusts sessions from agent versions that record no start time', async () => {
    expect(await isSameProcess(process.pid, undefined)).toBe(true)
  })
})
