// The little git the board needs: the commit a card started from, and what changed since. Read-only commands,
// run with execFile (no shell), always in the card's own folder.

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { CardDiff } from '../shared/types'

const run = promisify(execFile)
const MAX_PATCH = 400 * 1024
const MAX_BUFFER = 8 * 1024 * 1024
const MAX_UNTRACKED = 100

/**
 * The folder is one an agent works in, so its git config is not trusted: no external diff tools, no textconv
 * filters, no fsmonitor hook. Output past the buffer is cut, not an error (a huge lockfile diff).
 */
async function git(cwd: string, args: string[]): Promise<{ out: string; cut: boolean }> {
  try {
    const { stdout } = await run('git', ['-C', cwd, '-c', 'core.fsmonitor=false', ...args], {
      maxBuffer: MAX_BUFFER
    })
    return { out: stdout, cut: false }
  } catch (err) {
    const e = err as { code?: string; stdout?: string }
    if (e.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return { out: e.stdout ?? '', cut: true }
    throw err
  }
}

/** HEAD's commit, or undefined outside a git repo (or before the first commit). */
export async function headCommit(cwd: string): Promise<string | undefined> {
  try {
    return (await git(cwd, ['rev-parse', 'HEAD'])).out.trim() || undefined
  } catch {
    return undefined // not a repo: the card simply has no diff
  }
}

/** Committed and uncommitted changes since `base`, plus new untracked files. */
export async function diffSince(cwd: string, base: string): Promise<CardDiff> {
  if (!/^[0-9a-f]{7,64}$/.test(base)) throw new Error('pointsman: invalid commit')
  const diff = ['diff', '--no-ext-diff', '--no-textconv', '--no-color']
  const [stat, patch, untracked] = await Promise.all([
    git(cwd, [...diff, '--stat', base, '--']),
    git(cwd, [...diff, base, '--']),
    git(cwd, ['ls-files', '--others', '--exclude-standard'])
  ])
  return {
    stat: stat.out.trimEnd(),
    patch: patch.out.slice(0, MAX_PATCH),
    truncated: patch.cut || patch.out.length > MAX_PATCH,
    untracked: untracked.out.split('\n').filter(Boolean).slice(0, MAX_UNTRACKED)
  }
}
