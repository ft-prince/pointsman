import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { diffSince, headCommit } from './git'

describe('git', () => {
  it('diffs a folder since its start commit, ignoring repo-set diff tools', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pointsman-git-'))
    const g = (...args: string[]): string => execFileSync('git', ['-C', dir, ...args]).toString()
    g('init', '-q')
    g('config', 'user.email', 't@t')
    g('config', 'user.name', 't')
    writeFileSync(join(dir, 'a.txt'), 'one\n')
    g('add', '.')
    g('commit', '-qm', 'start')
    const base = await headCommit(dir)
    // an external diff tool set by the repo must never run
    g('config', 'diff.external', 'false')
    writeFileSync(join(dir, 'a.txt'), 'two\n')
    writeFileSync(join(dir, 'new.txt'), 'x\n')
    const d = await diffSince(dir, base!)
    expect(d.stat).toContain('a.txt')
    expect(d.patch).toContain('+two')
    expect(d.untracked).toEqual(['new.txt'])
    expect(d.truncated).toBe(false)
  })

  it('has no commit outside a repo, and rejects a bad base', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pointsman-nogit-'))
    expect(await headCommit(dir)).toBeUndefined()
    await expect(diffSince(dir, '--output=x')).rejects.toThrow(/invalid commit/)
  })
})
