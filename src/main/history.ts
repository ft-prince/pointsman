// Whole-transcript views of live sessions: the journey drawing and each agent's task list.
// Results are cached per transcript and recomputed only when the file's mtime changes.

import { stat } from 'node:fs/promises'
import { buildJourney, extractPlan } from './journey'
import { readMatchingLines } from './lines'
import { toView, type RawSession } from './radar'
import { findTranscript, readLiveSessions } from './sources'
import type { AgentPlan, Journey, PlanItem } from '../shared/types'

const JOURNEY_NEEDLES = ['"type":"user"', '"type":"assistant"']
const PLAN_NEEDLES = ['"TaskCreate"', '"TaskUpdate"', 'TodoWrite', 'Task #']

interface Cached<T> {
  mtimeMs: number
  value: T
}

const journeyCache = new Map<string, Cached<Journey>>()
const planCache = new Map<string, Cached<PlanItem[]>>()

async function cachedRead<T>(
  cache: Map<string, Cached<T>>,
  path: string,
  compute: (path: string) => Promise<T>
): Promise<T> {
  const { mtimeMs } = await stat(path)
  const hit = cache.get(path)
  if (hit && hit.mtimeMs === mtimeMs) return hit.value
  const value = await compute(path)
  cache.set(path, { mtimeMs, value })
  return value
}

export async function getJourney(sessionId: string): Promise<Journey | null> {
  const raw = (await readLiveSessions()).find((s) => s.sessionId === sessionId)
  if (!raw) return null
  const path = await findTranscript(raw)
  if (!path) return null
  try {
    return await cachedRead(journeyCache, path, async (p) =>
      buildJourney(sessionId, await readMatchingLines(p, JOURNEY_NEEDLES))
    )
  } catch (err) {
    console.error(`pointsman: journey failed for ${path}:`, err)
    return null
  }
}

async function planFor(raw: RawSession): Promise<AgentPlan | undefined> {
  const path = await findTranscript(raw)
  if (!path) return undefined
  try {
    const items = await cachedRead(planCache, path, async (p) =>
      extractPlan(await readMatchingLines(p, PLAN_NEEDLES))
    )
    if (items.length === 0) return undefined
    const view = toView(raw, { editedFiles: [] }, Date.now())
    return { sessionId: raw.sessionId, name: view.name, project: view.project, items }
  } catch (err) {
    console.error(`pointsman: plan failed for ${path}:`, err)
    return undefined
  }
}

export async function getPlans(): Promise<AgentPlan[]> {
  const plans = await Promise.all((await readLiveSessions()).map(planFor))
  return plans.filter((p): p is AgentPlan => p !== undefined)
}
