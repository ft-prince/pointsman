// What the agent has to work with: skills, plugins, MCP servers, and tools it tried to run but
// couldn't find. The history scan runs in the background at startup; inventory() serves the cache.

import { execFile } from 'node:child_process'
import { readdir, readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { readMatchingLines } from './lines'
import { CLAUDE_DIR, PROJECTS_DIR } from './sources'
import {
  installFor,
  missingToolsInLine,
  parseFrontmatter,
  PLAYWRIGHT_TOOL,
  skillUsesIn
} from './toolbox-parse'
import type { Inventory, McpInfo, MissingTool, PluginInfo, SkillInfo } from '../shared/types'

const run = promisify(execFile)

export const SCAN_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000
const SCAN_NEEDLES = [
  '"name":"Skill"',
  '<command-name>',
  'command not found',
  "Executable doesn't exist"
]
const SKILLS_DIR = join(CLAUDE_DIR, 'skills')
const PLUGINS_FILE = join(CLAUDE_DIR, 'plugins', 'installed_plugins.json')
const SETTINGS_FILE = join(CLAUDE_DIR, 'settings.json')
const USER_CONFIG_FILE = join(homedir(), '.claude.json')
const PLAYWRIGHT_CACHE =
  process.platform === 'darwin'
    ? join(homedir(), 'Library', 'Caches', 'ms-playwright')
    : join(homedir(), '.cache', 'ms-playwright')

type Json = Record<string, unknown>
const asRecord = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {})

async function readJson(path: string): Promise<Json> {
  try {
    return asRecord(JSON.parse(await readFile(path, 'utf8')))
  } catch {
    return {} // missing or unreadable config simply means "nothing configured"
  }
}

interface Plugin {
  id: string
  version: string
  installPath: string
  enabled: boolean
}

async function readPlugins(): Promise<Plugin[]> {
  const installed = asRecord((await readJson(PLUGINS_FILE)).plugins)
  const enabled = asRecord((await readJson(SETTINGS_FILE)).enabledPlugins)
  return Object.entries(installed).flatMap(([id, entries]) => {
    const list = Array.isArray(entries) ? entries.map(asRecord) : []
    const entry = list.find((e) => e.scope === 'user') ?? list[0]
    if (!entry || typeof entry.installPath !== 'string') return []
    const version = typeof entry.version === 'string' ? entry.version : ''
    return [{ id, version, installPath: entry.installPath, enabled: enabled[id] === true }]
  })
}

async function readSkillsIn(dir: string, source: string): Promise<SkillInfo[]> {
  const names = await readdir(dir).catch(() => [] as string[])
  const skills = await Promise.all(
    names.map(async (folder) => {
      const text = await readFile(join(dir, folder, 'SKILL.md'), 'utf8').catch(() => undefined)
      if (text === undefined) return undefined
      const fm = parseFrontmatter(text)
      return { name: fm.name ?? folder, description: fm.description ?? '', source, uses: 0 }
    })
  )
  return skills.filter((s): s is SkillInfo => s !== undefined)
}

const mcpKeys = (config: Json, source: string): McpInfo[] =>
  Object.keys(asRecord(config.mcpServers)).map((name) => ({ name, source }))

async function readMcp(plugins: Plugin[]): Promise<McpInfo[]> {
  const fromPlugins = await Promise.all(
    plugins.map(async (p) => mcpKeys(await readJson(join(p.installPath, '.mcp.json')), p.id))
  )
  const user = await readJson(USER_CONFIG_FILE)
  const fromProjects = Object.entries(asRecord(user.projects)).flatMap(([path, cfg]) =>
    mcpKeys(asRecord(cfg), path.split('/').filter(Boolean).pop() ?? path)
  )
  return [...fromPlugins.flat(), ...mcpKeys(user, 'you'), ...fromProjects]
}

/** All *.jsonl under the projects dir (subagent transcripts included) modified since `since`. */
async function recentTranscripts(dir: string, since: number): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
  const nested = await Promise.all(
    entries.map(async (e): Promise<string[]> => {
      const path = join(dir, e.name)
      if (e.isDirectory()) return recentTranscripts(path, since)
      if (!e.isFile() || !e.name.endsWith('.jsonl')) return []
      const s = await stat(path).catch(() => null)
      return s && s.mtimeMs >= since ? [path] : []
    })
  )
  return nested.flat()
}

interface HistoryCounts {
  skillUses: Map<string, number>
  missing: Map<string, number>
  files: number
}

const bump = (m: Map<string, number>, key: string): void => {
  m.set(key, (m.get(key) ?? 0) + 1)
}

async function scanHistory(now: number): Promise<HistoryCounts> {
  const files = await recentTranscripts(PROJECTS_DIR, now - SCAN_DAYS * DAY_MS)
  const skillUses = new Map<string, number>()
  const missing = new Map<string, number>()
  for (const file of files) {
    try {
      for (const line of await readMatchingLines(file, SCAN_NEEDLES)) {
        skillUsesIn(line).forEach((s) => bump(skillUses, s))
        missingToolsInLine(line).forEach((t) => bump(missing, t))
      }
    } catch (err) {
      console.error(`pointsman: could not scan ${file}:`, err)
    }
  }
  return { skillUses, missing, files: files.length }
}

async function isInstalled(tool: string): Promise<boolean> {
  if (tool === PLAYWRIGHT_TOOL) {
    const dirs = await readdir(PLAYWRIGHT_CACHE).catch(() => [] as string[])
    return dirs.some((d) => d.startsWith('chromium'))
  }
  try {
    await run('which', [tool])
    return true
  } catch {
    return false
  }
}

async function stillMissing(counts: Map<string, number>): Promise<MissingTool[]> {
  const checked = await Promise.all(
    [...counts].map(async ([tool, count]) => ((await isInstalled(tool)) ? [] : [{ tool, count }]))
  )
  return checked
    .flat()
    .map((m) => ({ ...m, install: installFor(m.tool) }))
    .sort((a, b) => b.count - a.count)
}

function dedupeSkills(skills: SkillInfo[]): SkillInfo[] {
  const seen = new Map(skills.map((s) => [`${s.source}\u0000${s.name}`, s]))
  return [...seen.values()]
}

async function buildInventory(): Promise<Inventory> {
  const now = Date.now()
  const plugins = await readPlugins()
  const own = await readSkillsIn(SKILLS_DIR, 'you')
  const bundled = await Promise.all(
    plugins.map((p) => readSkillsIn(join(p.installPath, 'skills'), p.id))
  )
  const history = await scanHistory(now)
  const skills = dedupeSkills([...own, ...bundled.flat()])
    .map((s) => ({ ...s, uses: history.skillUses.get(s.name) ?? 0 }))
    .sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name))
  const pluginInfos: PluginInfo[] = plugins.map((p) => ({
    id: p.id,
    version: p.version,
    enabled: p.enabled,
    skills: skills.filter((s) => s.source === p.id).length
  }))
  return {
    skills,
    plugins: pluginInfos,
    mcp: await readMcp(plugins),
    missing: await stillMissing(history.missing),
    scannedAt: now,
    scannedFiles: history.files,
    scanDays: SCAN_DAYS
  }
}

const EMPTY: Inventory = {
  skills: [],
  plugins: [],
  mcp: [],
  missing: [],
  scannedAt: 0,
  scannedFiles: 0,
  scanDays: SCAN_DAYS
}

let current: Promise<Inventory> | undefined

/** Start (or restart) the background scan; never rejects. */
export function rescan(): Promise<Inventory> {
  current = buildInventory().catch((err) => {
    console.error('pointsman: inventory scan failed:', err)
    return { ...EMPTY, scannedAt: Date.now() }
  })
  return current
}

export function inventory(): Promise<Inventory> {
  return current ?? rescan()
}
