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

describe('worktrees', () => {
  it('gives a card its own branch and folder, keeps the work on the branch when closed', async () => {
    const { addWorktree, closeWorktree } = await import('./git')
    const { readFileSync, existsSync, realpathSync } = await import('node:fs')
    const dir = realpathSync(mkdtempSync(join(tmpdir(), 'pointsman-wt-')))
    const g = (...args: string[]): string => execFileSync('git', ['-C', dir, ...args]).toString()
    g('init', '-q')
    g('config', 'user.email', 't@t')
    g('config', 'user.name', 't')
    writeFileSync(join(dir, 'a.txt'), 'one\n')
    g('add', '.')
    g('commit', '-qm', 'start')
    const base = (await headCommit(dir))!

    const wt = await addWorktree(dir, 'c1abc', base)
    expect(wt).toEqual({
      path: join(dir, '.pointsman', 'worktrees', 'c1abc'),
      branch: 'pointsman/c1abc'
    })
    // the main folder stays clean: the worktree is excluded locally
    expect(g('status', '--porcelain')).toBe('')
    expect(readFileSync(join(dir, '.git', 'info', 'exclude'), 'utf8')).toContain('/.pointsman/')

    writeFileSync(join(wt.path, 'a.txt'), 'two\n')
    expect((await diffSince(wt.path, base)).patch).toContain('+two')
    await closeWorktree(dir, wt, 'Change a')
    expect(existsSync(wt.path)).toBe(false)
    // the work is on the branch, and the diff still reads from it
    expect(g('show', 'pointsman/c1abc:a.txt')).toBe('two\n')
    expect((await diffSince(dir, base, wt.branch)).patch).toContain('+two')
    // the main folder never changed
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('one\n')
    // a second worktree for the same card fails (double Start)
    await expect(addWorktree(dir, 'c1abc', base)).rejects.toThrow()
  })
})
