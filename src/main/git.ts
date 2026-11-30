// The little git the board needs: the commit a card started from, what changed since, and a worktree per card.
// execFile (no shell). Writes only in a worktree Pointsman made, its branch, and the repo's local exclude file;
// a branch is never deleted.

import { execFile } from 'node:child_process'
import { appendFile, mkdir, readFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { promisify } from 'node:util'
import type { CardDiff } from '../shared/types'

const run = promisify(execFile)
const MAX_PATCH = 400 * 1024
const MAX_BUFFER = 8 * 1024 * 1024
const MAX_UNTRACKED = 100

/**
 * The folder is one an agent works in, so its git config is not trusted: no external diff tools, no textconv
 * filters, no fsmonitor, no hooks. Output past the buffer is cut, not an error (a huge lockfile diff).
 */
async function git(cwd: string, args: string[]): Promise<{ out: string; cut: boolean }> {
  try {
    const { stdout } = await run(
      'git',
      ['-C', cwd, '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', ...args],
      {
        maxBuffer: MAX_BUFFER
      }
    )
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
export async function diffSince(cwd: string, base: string, upTo?: string): Promise<CardDiff> {
  if (!/^[0-9a-f]{7,64}$/.test(base)) throw new Error('pointsman: invalid commit')
  if (upTo !== undefined && !BRANCH.test(upTo)) throw new Error('pointsman: invalid branch')
  const diff = ['diff', '--no-ext-diff', '--no-textconv', '--no-color']
  // upTo: a finished card's branch (its worktree is gone): committed work only
  const range = upTo ? [base, upTo, '--'] : [base, '--']
  const [stat, patch, untracked] = await Promise.all([
    git(cwd, [...diff, '--stat', ...range]),
    git(cwd, [...diff, ...range]),
    upTo
      ? Promise.resolve({ out: '', cut: false })
      : git(cwd, ['ls-files', '--others', '--exclude-standard'])
  ])
  return {
    stat: stat.out.trimEnd(),
    patch: patch.out.slice(0, MAX_PATCH),
    truncated: patch.cut || patch.out.length > MAX_PATCH,
    untracked: untracked.out.split('\n').filter(Boolean).slice(0, MAX_UNTRACKED)
  }
}

/** Branches Pointsman makes: pointsman/<card id>. */
const BRANCH = /^pointsman\/[a-z0-9-]{1,64}$/
/** Inside the repo, so the agent's folder trust for the repo covers it. */
export const WORKTREES_DIR = '.pointsman'

export interface Worktree {
  path: string
  branch: string
}

/** Keep `.pointsman/` out of `git status` via the repo's own, never-committed exclude file. */
async function excludeLocally(repo: string): Promise<void> {
  const common = (await git(repo, ['rev-parse', '--git-common-dir'])).out.trim()
  const file = join(isAbsolute(common) ? common : join(repo, common), 'info', 'exclude')
  const line = `/${WORKTREES_DIR}/`
  const text = await readFile(file, 'utf8').catch(() => '')
  if (text.split('\n').includes(line)) return
  await mkdir(join(file, '..'), { recursive: true })
  await appendFile(file, `${text && !text.endsWith('\n') ? '\n' : ''}${line}\n`)
}

/** A new worktree for one card, on its own branch from `base`. */
export async function addWorktree(repo: string, cardId: string, base: string): Promise<Worktree> {
  const top = (await git(repo, ['rev-parse', '--show-toplevel'])).out.trim()
  const branch = `pointsman/${cardId.toLowerCase()}`
  if (!BRANCH.test(branch)) throw new Error('pointsman: invalid card id')
  const path = join(top, WORKTREES_DIR, 'worktrees', cardId)
  await excludeLocally(top)
  await git(top, ['worktree', 'add', '-q', '-b', branch, path, base])
  return { path, branch }
}

/**
 * Close a card's worktree: anything uncommitted is committed to its branch (hooks skipped: it's a snapshot of the
 * agent's work, and repo hooks are code we don't run), then the folder goes. The branch stays.
 */
export async function closeWorktree(repo: string, wt: Worktree, title: string): Promise<void> {
  if (!BRANCH.test(wt.branch)) throw new Error('pointsman: invalid branch')
  const dirty = (await git(wt.path, ['status', '--porcelain'])).out.trim() !== ''
  if (dirty) {
    await git(wt.path, ['add', '-A'])
    await git(wt.path, ['commit', '-q', '--no-verify', '-m', `Card: ${title}`])
  }
  await git(repo, ['worktree', 'remove', wt.path])
}
