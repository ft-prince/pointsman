import { describe, expect, it } from 'vitest'
import {
  installFor,
  missingToolsIn,
  missingToolsInLine,
  parseFrontmatter,
  PLAYWRIGHT_TOOL,
  skillUsesIn
} from './toolbox-parse'

const line = (d: unknown): string => JSON.stringify(d)
const assistant = (content: unknown[]): string =>
  line({ type: 'assistant', message: { role: 'assistant', content } })
const user = (content: unknown): string =>
  line({ type: 'user', message: { role: 'user', content } })

describe('parseFrontmatter', () => {
  it('reads a one-line name and description', () => {
    // Arrange
    const text = '---\nname: tidy\ndescription: Keeps imports sorted.\n---\n# Tidy'

    // Act
    const fm = parseFrontmatter(text)

    // Assert
    expect(fm).toEqual({ name: 'tidy', description: 'Keeps imports sorted.' })
  })

  it('joins an indented multi-line description', () => {
    const text = '---\nname: a11y\ndescription: Audit pages\n  for WCAG issues.\norigin: X\n---\n'

    const fm = parseFrontmatter(text)

    expect(fm.description).toBe('Audit pages for WCAG issues.')
  })

  it('reads folded block scalars and strips quotes', () => {
    const text = '---\nname: "quoted"\ndescription: >\n  Folded\n  text\n---\n'

    const fm = parseFrontmatter(text)

    expect(fm).toEqual({ name: 'quoted', description: 'Folded text' })
  })

  it('returns nothing when there is no frontmatter', () => {
    expect(parseFrontmatter('# Just a heading\nname: nope')).toEqual({})
  })
})

describe('missingToolsIn', () => {
  it('finds zsh and bash style "command not found" messages', () => {
    const text = 'zsh: command not found: cwebp\nbash: line 1: rg: command not found'

    expect(missingToolsIn(text)).toEqual(['cwebp', 'rg'])
  })

  it('maps a missing Playwright browser to the playwright browsers tool', () => {
    const text = "browserType.launch: Executable doesn't exist at /x/chrome"

    expect(missingToolsIn(text)).toEqual([PLAYWRIGHT_TOOL])
  })

  it('returns each tool once and nothing for clean output', () => {
    expect(missingToolsIn('command not found: jq\ncommand not found: jq')).toEqual(['jq'])
    expect(missingToolsIn('all good')).toEqual([])
  })
})

describe('missingToolsInLine', () => {
  it('reads failed tool results only', () => {
    const failed = user([
      { type: 'tool_result', is_error: true, content: 'zsh: command not found: cwebp' }
    ])
    const ok = user([{ type: 'tool_result', content: 'docs mention command not found: foo' }])

    expect(missingToolsInLine(failed)).toEqual(['cwebp'])
    expect(missingToolsInLine(ok)).toEqual([])
  })

  it('reads text blocks inside a tool result', () => {
    const l = user([
      {
        type: 'tool_result',
        is_error: true,
        content: [{ type: 'text', text: 'convert: command not found' }]
      }
    ])

    expect(missingToolsInLine(l)).toEqual(['convert'])
  })

  it('ignores broken lines', () => {
    expect(missingToolsInLine('{"type":"user"')).toEqual([])
  })
})

describe('skillUsesIn', () => {
  it('reads Skill tool calls and drops the plugin prefix', () => {
    const l = assistant([
      { type: 'tool_use', name: 'Skill', input: { skill: 'ecc:tdd-workflow' } },
      { type: 'tool_use', name: 'Bash', input: { command: 'ls' } }
    ])

    expect(skillUsesIn(l)).toEqual(['tdd-workflow'])
  })

  it('reads slash commands from your prompts', () => {
    const l = user('<command-name>/impeccable</command-name>\n<command-args>x</command-args>')

    expect(skillUsesIn(l)).toEqual(['impeccable'])
  })

  it('returns nothing for unrelated lines', () => {
    expect(skillUsesIn(user('hello'))).toEqual([])
    expect(skillUsesIn('not json')).toEqual([])
  })
})

describe('installFor', () => {
  it('knows common tools and falls back to brew', () => {
    expect(installFor('cwebp')).toBe('brew install webp')
    expect(installFor('rg')).toBe('brew install ripgrep')
    expect(installFor(PLAYWRIGHT_TOOL)).toBe('npx playwright install')
    expect(installFor('cargo')).toContain('sh.rustup.rs')
    expect(installFor('jq')).toBe('brew install jq')
  })
})
