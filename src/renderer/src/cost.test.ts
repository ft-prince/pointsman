import { describe, expect, it } from 'vitest'
import type { TokenCounts } from '../../shared/types'
import { costOf, formatCost, formatTokens, priceFor, PRICES, totalTokens } from './cost'

const M = 1_000_000
const counts = (c: Partial<TokenCounts>): TokenCounts => ({
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  ...c
})

describe('priceFor', () => {
  it('matches the longest prefix', () => {
    expect(priceFor('claude-opus-5-5')).toBe(PRICES['claude-opus-5-5'])
    expect(priceFor('claude-opus-5')).toBe(PRICES['claude-opus-5'])
    expect(priceFor('claude-opus-4-7')).toBe(PRICES['claude-opus-4'])
    expect(priceFor('claude-fable-5-2')).toBe(PRICES['claude-fable-5-2'])
    expect(priceFor('claude-fable-5-1')).toBe(PRICES['claude-fable-5-1'])
  })

  it('defaults cache reads to a tenth of input', () => {
    expect(PRICES['claude-opus-5'].cacheRead).toBeCloseTo(0.5)
    expect(PRICES['claude-opus-5-5'].cacheRead).toBe(0.2)
  })

  it('knows nothing about other models', () => {
    expect(priceFor('gpt-x')).toBeUndefined()
  })
})

describe('costOf', () => {
  it('prices each kind of token, cache writes at 1.25x input', () => {
    const usage = {
      'claude-sonnet-5-5': counts({ input: M, output: M, cacheRead: M, cacheWrite: M })
    }
    expect(costOf(usage)).toBeCloseTo(2 + 10 + 0.1 + 2.5)
  })

  it('adds models together and ignores unknown ones', () => {
    const usage = {
      'claude-haiku-5-5': counts({ input: M }),
      'claude-opus-5-5': counts({ output: M }),
      mystery: counts({ input: 50 * M })
    }
    expect(costOf(usage)).toBeCloseTo(0.1 + 20)
    expect(totalTokens(usage)).toBe(52 * M)
  })

  it('is undefined with no priced model', () => {
    expect(costOf(undefined)).toBeUndefined()
    expect(costOf({})).toBeUndefined()
    expect(costOf({ mystery: counts({ input: 5 }) })).toBeUndefined()
  })
})

describe('totalTokens', () => {
  it('sums every kind across models', () => {
    expect(totalTokens(undefined)).toBe(0)
    expect(
      totalTokens({
        a: counts({ input: 1, output: 2, cacheRead: 3, cacheWrite: 4 }),
        b: counts({ input: 10 })
      })
    ).toBe(20)
  })
})

describe('formatTokens', () => {
  it.each([
    [0, '0'],
    [820, '820'],
    [999, '999'],
    [1000, '1k'],
    [1250, '1.3k'],
    [12_400, '12k'],
    [999_600, '1M'],
    [1_200_000, '1.2M'],
    [45_000_000, '45M']
  ])('%d → %s', (n, out) => expect(formatTokens(n)).toBe(out))
})

describe('formatCost', () => {
  it.each([
    [0, '<$0.01'],
    [0.004, '<$0.01'],
    [0.01, '$0.01'],
    [0.42, '$0.42'],
    [9.99, '$9.99'],
    [12.4, '$12'],
    [999.4, '$999'],
    [999.6, '$1k'],
    [1234, '$1.2k']
  ])('%d → %s', (usd, out) => expect(formatCost(usd)).toBe(out))
})
