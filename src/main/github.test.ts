import { describe, expect, it } from 'vitest'
import { installCommand, repoArgs, trendingQuery } from './github'

const TODAY = new Date('2026-11-29T12:00:00Z')

const createdArg = (args: string[]): string => args[args.indexOf('--created') + 1]

describe('trendingQuery', () => {
  it('asks for repos created since today minus the range', () => {
    expect(createdArg(trendingQuery('plugins', 7, TODAY))).toBe('>=2026-11-22')
    expect(createdArg(trendingQuery('plugins', 30, TODAY))).toBe('>=2026-10-30')
  })

  it('crosses year boundaries', () => {
    expect(createdArg(trendingQuery('mcp', 7, new Date('2026-01-03T12:00:00Z')))).toBe(
      '>=2025-12-27'
    )
  })

  it('clamps the range to 1..90 days, with 0 meaning any time', () => {
    expect(trendingQuery('skills', 0, TODAY)).not.toContain('--created')
    expect(createdArg(trendingQuery('skills', -5, TODAY))).toBe('>=2026-11-28')
    expect(createdArg(trendingQuery('skills', 365, TODAY))).toBe('>=2026-08-31')
    expect(createdArg(trendingQuery('skills', Number.NaN, TODAY))).toBe('>=2026-11-22')
  })

  it('applies the filter: sort, minimum stars and language', () => {
    const args = trendingQuery('mcp', 30, TODAY, { sort: 'updated', minStars: 100, language: 'Go' })
    expect(args.join(' ')).toContain('--stars >=100 --language Go --sort updated --order desc')
  })

  it('leaves out stars and language when they are "any"', () => {
    const args = repoArgs('pdf skill', { sort: 'forks', minStars: 0 })
    expect(args).not.toContain('--stars')
    expect(args).not.toContain('--language')
    expect(args.slice(0, 5)).toEqual(['search', 'repos', 'pdf skill', '--sort', 'forks'])
  })

  it('maps each topic to its search terms', () => {
    expect(trendingQuery('plugins', 7, TODAY)[2]).toBe('claude-code plugin')
    expect(trendingQuery('skills', 7, TODAY)[2]).toBe('claude skills')
    expect(trendingQuery('mcp', 7, TODAY)[2]).toBe('mcp server')
    expect(trendingQuery('agents', 7, TODAY)[2]).toBe('coding agent')
  })

  it('sorts by stars, limits to 15 and asks for the hit fields', () => {
    const args = trendingQuery('agents', 7, TODAY)
    expect(args.slice(0, 2)).toEqual(['search', 'repos'])
    expect(args[args.indexOf('--sort') + 1]).toBe('stars')
    expect(args[args.indexOf('--order') + 1]).toBe('desc')
    expect(args[args.indexOf('--limit') + 1]).toBe('15')
    expect(args[args.indexOf('--json') + 1]).toBe(
      'fullName,description,stargazersCount,url,updatedAt'
    )
  })
})

describe('installCommand', () => {
  it('builds a command for a valid repo name', () => {
    expect(installCommand('plugin', 'acme/tools')).toBe('claude plugin marketplace add acme/tools')
  })

  it.each(['acme', 'acme/tools; rm -rf ~', '../etc', 'acme/..', 'a/b/c', '', 'acme/$(x)'])(
    'rejects %j',
    (name) => {
      expect(() => installCommand('skill', name)).toThrow(/Not a GitHub repo name/)
    }
  )
})
