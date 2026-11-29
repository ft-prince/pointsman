// The app's only network use: search GitHub via the `gh` CLI when you ask, and suggest an
// install command for a hit (shown in the console for you to review, never run by itself).

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { RepoHit, SearchKind } from '../shared/types'

const run = promisify(execFile)

const SEARCH_TIMEOUT_MS = 15_000
const SEARCH_LIMIT = 15
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024
export const MAX_QUERY_LENGTH = 100
const REPO_NAME = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

const SUFFIX: Record<SearchKind, string> = {
  skill: ' skill',
  plugin: ' plugin marketplace',
  mcp: ' mcp server'
}

type Json = Record<string, unknown>
const asRecord = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {})
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

function toHit(raw: unknown): RepoHit {
  const r = asRecord(raw)
  return {
    fullName: str(r.fullName),
    description: str(r.description),
    stars: typeof r.stargazersCount === 'number' ? r.stargazersCount : 0,
    url: str(r.url),
    updatedAt: str(r.updatedAt)
  }
}

export async function search(kind: SearchKind, query: string): Promise<RepoHit[]> {
  const args = [
    'search',
    'repos',
    query + SUFFIX[kind],
    '--sort',
    'stars',
    '--limit',
    String(SEARCH_LIMIT),
    '--json',
    'fullName,description,stargazersCount,url,updatedAt'
  ]
  try {
    const { stdout } = await run('gh', args, {
      timeout: SEARCH_TIMEOUT_MS,
      maxBuffer: MAX_OUTPUT_BYTES
    })
    const parsed: unknown = JSON.parse(stdout)
    return Array.isArray(parsed) ? parsed.map(toHit).filter((h) => h.fullName) : []
  } catch (err) {
    console.error(`pointsman: gh search (${kind}) failed:`, err)
    return []
  }
}

export function installCommand(kind: SearchKind, fullName: string): string {
  const dotsOnly = fullName.split('/').some((part) => /^\.+$/.test(part))
  if (!REPO_NAME.test(fullName) || dotsOnly) throw new Error(`Not a GitHub repo name: ${fullName}`)
  const repo = fullName.split('/')[1]
  switch (kind) {
    case 'plugin':
      return `claude plugin marketplace add ${fullName}`
    case 'skill':
      return `git clone --depth 1 https://github.com/${fullName}.git ~/.claude/skills/${repo}`
    case 'mcp':
      return `open https://github.com/${fullName}#readme`
  }
}
