// Runs the real `ps` against this test process: guards the parsing that broke Go and orders once.
import { describe, expect, it } from 'vitest'
import { ancestry } from './focus'

describe.runIf(process.platform === 'darwin')('ancestry (real ps)', () => {
  it('walks from this process up through its parents', async () => {
    const { lines, pids } = await ancestry(process.pid)
    expect(pids[0]).toBe(process.pid)
    expect(pids[1]).toBe(process.ppid)
    expect(lines.every((l) => /^\d+\s+\S/.test(l))).toBe(true)
    expect(lines.some((l) => /PPID|COMM/.test(l))).toBe(false)
  })
})
