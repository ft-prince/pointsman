// Pure parsing for the toolbox: SKILL.md frontmatter, skill uses and missing tools in transcript
// lines. No fs here; tested in toolbox.test.ts.

type Block = Record<string, unknown>
const asRecord = (v: unknown): Block => (v && typeof v === 'object' ? (v as Block) : {})

export interface Frontmatter {
  name?: string
  description?: string
}

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---/
const BLOCK_SCALAR = /^[>|][-+]?$/

const unquote = (s: string): string => s.replace(/^(["'])([\s\S]*)\1$/, '$2')

/** `key: value`, plus indented continuation lines (folded YAML or `>` / `|` block scalars). */
function fieldOf(lines: string[], key: string): string | undefined {
  const start = lines.findIndex((l) => l.startsWith(`${key}:`))
  if (start < 0) return undefined
  const first = lines[start].slice(key.length + 1).trim()
  const rest: string[] = []
  for (const l of lines.slice(start + 1)) {
    if (l.trim() && !/^\s/.test(l)) break
    rest.push(l.trim())
  }
  const parts = [BLOCK_SCALAR.test(first) ? '' : first, ...rest].filter(Boolean)
  const value = unquote(parts.join(' ').trim())
  return value || undefined
}

export function parseFrontmatter(text: string): Frontmatter {
  const m = FRONTMATTER.exec(text)
  if (!m) return {}
  const lines = m[1].split(/\r?\n/)
  return { name: fieldOf(lines, 'name'), description: fieldOf(lines, 'description') }
}

const TOOL = '([A-Za-z][A-Za-z0-9._+-]*)'
const ZSH_NOT_FOUND = new RegExp(`command not found: ${TOOL}`, 'g')
const BASH_NOT_FOUND = new RegExp(`(?:^|[\\s:])${TOOL}: command not found(?!:)`, 'gm')
const PLAYWRIGHT_MISSING = "Executable doesn't exist"
export const PLAYWRIGHT_TOOL = 'playwright browsers'

/** Tools a shell said it couldn't find, in order of first appearance. */
export function missingToolsIn(text: string): string[] {
  const found = [
    ...[...text.matchAll(ZSH_NOT_FOUND)].map((m) => m[1]),
    ...[...text.matchAll(BASH_NOT_FOUND)].map((m) => m[1]),
    ...(text.includes(PLAYWRIGHT_MISSING) ? [PLAYWRIGHT_TOOL] : [])
  ]
  return [...new Set(found)]
}

const RUSTUP = "curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh"
const INSTALL: Record<string, string> = {
  [PLAYWRIGHT_TOOL]: 'npx playwright install',
  cwebp: 'brew install webp',
  rg: 'brew install ripgrep',
  convert: 'brew install imagemagick',
  magick: 'brew install imagemagick',
  timeout: 'brew install coreutils',
  aws: 'brew install awscli',
  cargo: RUSTUP,
  rustc: RUSTUP
}

export function installFor(tool: string): string {
  return INSTALL[tool] ?? `brew install ${tool}`
}

/** "plugin:name" → "name" */
const bareName = (s: string): string => s.slice(s.lastIndexOf(':') + 1)
const COMMAND_NAME = /<command-name>\/?([^<\s]+)<\/command-name>/g

function parseEntry(line: string): { type: unknown; content: unknown } | undefined {
  try {
    const d = asRecord(JSON.parse(line))
    return { type: d.type, content: asRecord(d.message).content }
  } catch {
    return undefined
  }
}

const textsOf = (content: unknown): string[] =>
  typeof content === 'string'
    ? [content]
    : Array.isArray(content)
      ? content
          .map(asRecord)
          .filter((b) => b.type === 'text' && typeof b.text === 'string')
          .map((b) => b.text as string)
      : []

/** Skills used in one transcript line: `Skill` tool calls and `/name` slash commands you typed. */
export function skillUsesIn(line: string): string[] {
  const e = parseEntry(line)
  if (!e) return []
  if (e.type === 'assistant' && Array.isArray(e.content)) {
    return e.content
      .map(asRecord)
      .filter((b) => b.type === 'tool_use' && b.name === 'Skill')
      .map((b) => asRecord(b.input).skill)
      .filter((s): s is string => typeof s === 'string' && s.length > 0)
      .map(bareName)
  }
  // a slash command you typed is stored as plain string content
  if (e.type !== 'user' || typeof e.content !== 'string') return []
  return [e.content].flatMap((t) => [...t.matchAll(COMMAND_NAME)].map((m) => bareName(m[1])))
}

/** Missing tools reported by failed tool results in one transcript line. */
export function missingToolsInLine(line: string): string[] {
  const e = parseEntry(line)
  if (!e || e.type !== 'user' || !Array.isArray(e.content)) return []
  const failed = e.content
    .map(asRecord)
    .filter((b) => b.type === 'tool_result' && b.is_error === true)
  const texts = failed.flatMap((b) => textsOf(b.content))
  return [...new Set(texts.flatMap(missingToolsIn))]
}
