// The app's only network use: search GitHub via the `gh` CLI when you ask, and suggest an
// install command for a hit (shown in the console for you to review, never run by itself).

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { RepoHit, SearchKind, TrendingTopic, RepoFilter } from '../shared/types'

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

export const DEFAULT_FILTER: RepoFilter = { sort: 'stars', minStars: 0 }

/** gh args for a repo search: the words, an optional created-since date, then the filter. */
export function repoArgs(terms: string, filter: RepoFilter, createdSince?: string): string[] {
  return [
    'search',
    'repos',
    terms,
    ...(createdSince ? ['--created', `>=${createdSince}`] : []),
    ...(filter.minStars > 0 ? ['--stars', `>=${filter.minStars}`] : []),
    ...(filter.language ? ['--language', filter.language] : []),
    '--sort',
    filter.sort,
    '--order',
    'desc',
    '--limit',
    String(SEARCH_LIMIT),
    '--json',
    'fullName,description,stargazersCount,url,updatedAt'
  ]
}

export async function search(
  kind: SearchKind,
  query: string,
  filter: RepoFilter = DEFAULT_FILTER
): Promise<RepoHit[]> {
  const args = repoArgs(query + SUFFIX[kind], filter)
  try {
    const { stdout } = await run('gh', args, {
      timeout: SEARCH_TIMEOUT_MS,
      maxBuffer: MAX_OUTPUT_BYTES
    })
    const parsed: unknown = JSON.parse(stdout)
    return Array.isArray(parsed) ? parsed.map(toHit).filter((h) => h.fullName) : []
  } catch (err) {
    console.error(`pointsman: gh search (${kind}) failed:`, err)
    throw new Error('GitHub search failed. Is the GitHub CLI (gh) installed and signed in?', {
      cause: err
    })
  }
}

const TRENDING_TERMS: Record<TrendingTopic, string> = {
  plugins: 'claude-code plugin',
  skills: 'claude skills',
  mcp: 'mcp server',
  agents: 'coding agent'
}
const MIN_DAYS = 1
const MAX_DAYS = 90
const DEFAULT_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000

/** gh args for repos on `topic` created in the last `days` days (1..90; 0 = any time), ordered by `filter`. */
export function trendingQuery(
  topic: TrendingTopic,
  days: number,
  today = new Date(),
  filter: RepoFilter = DEFAULT_FILTER
): string[] {
  if (days === 0) return repoArgs(TRENDING_TERMS[topic], filter)
  const whole = Number.isFinite(days) ? Math.round(days) : DEFAULT_DAYS
  const span = Math.min(MAX_DAYS, Math.max(MIN_DAYS, whole))
  const since = new Date(today.getTime() - span * DAY_MS).toISOString().slice(0, 10)
  return repoArgs(TRENDING_TERMS[topic], filter, since)
}

export async function trending(
  topic: TrendingTopic,
  days: number,
  filter: RepoFilter = DEFAULT_FILTER
): Promise<RepoHit[]> {
  try {
    const { stdout } = await run('gh', trendingQuery(topic, days, new Date(), filter), {
      timeout: SEARCH_TIMEOUT_MS,
      maxBuffer: MAX_OUTPUT_BYTES
    })
    const parsed: unknown = JSON.parse(stdout)
    return Array.isArray(parsed) ? parsed.map(toHit).filter((h) => h.fullName) : []
  } catch (err) {
    console.error(`pointsman: gh trending (${topic}, ${days} days) failed:`, err)
    // rethrown so the page can say gh is missing or signed out, instead of showing an empty list
    throw new Error('GitHub search failed. Is the GitHub CLI (gh) installed and signed in?', {
      cause: err
    })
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
