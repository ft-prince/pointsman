// Rough cost of a session from its token counts. Estimates only: list prices, no discounts,
// no long-context or batch tiers.

import type { TokenCounts } from '../../shared/types'

type Usage = Record<string, TokenCounts>

/** USD per million tokens. */
interface Price {
  input: number
  output: number
  cacheRead: number
}

const CACHE_WRITE_FACTOR = 1.25
const CACHE_READ_FACTOR = 0.1
const PER_TOKEN = 1 / 1_000_000

const price = (input: number, output: number, cacheRead = input * CACHE_READ_FACTOR): Price => ({
  input,
  output,
  cacheRead
})

/** By model id prefix; the longest matching prefix wins. List prices as of 2026-11. */
export const PRICES: Record<string, Price> = {
  'claude-fable-5-2': price(8, 40, 0.2),
  'claude-fable-5-1': price(10, 50),
  'claude-fable-5': price(10, 50),
  'claude-opus-5-5': price(4, 20, 0.2),
  'claude-opus-5': price(5, 25),
  'claude-opus-4': price(5, 25),
  'claude-sonnet-5-5': price(2, 10, 0.1),
  'claude-sonnet-5': price(2, 10),
  'claude-sonnet-4-6': price(3, 15),
  'claude-haiku-5-5': price(0.1, 0.5),
  'claude-haiku-4-5': price(1, 5)
}

export function priceFor(model: string): Price | undefined {
  const prefix = Object.keys(PRICES)
    .filter((p) => model.startsWith(p))
    .sort((a, b) => b.length - a.length)[0]
  return prefix ? PRICES[prefix] : undefined
}

const sumCounts = (c: TokenCounts): number => c.input + c.output + c.cacheRead + c.cacheWrite

export function totalTokens(usage?: Usage): number {
  return Object.values(usage ?? {}).reduce((sum, c) => sum + sumCounts(c), 0)
}

/** USD, or undefined when no model in the usage has a known price. */
export function costOf(usage?: Usage): number | undefined {
  let total: number | undefined
  for (const [model, c] of Object.entries(usage ?? {})) {
    const p = priceFor(model)
    if (!p) continue
    const usd =
      (c.input * p.input +
        c.output * p.output +
        c.cacheRead * p.cacheRead +
        c.cacheWrite * p.input * CACHE_WRITE_FACTOR) *
      PER_TOKEN
    total = (total ?? 0) + usd
  }
  return total
}

const THOUSAND = 1_000
const MILLION = 1_000_000

/** One decimal under 10, none above: 1.2 / 12 / 120. */
const short = (n: number): string =>
  n < 10 ? String(Math.round(n * 10) / 10) : String(Math.round(n))

/** 820, 12k, 1.2M */
export function formatTokens(n: number): string {
  if (n < THOUSAND) return String(Math.round(n))
  if (n < MILLION && Math.round(n / THOUSAND) < THOUSAND) return `${short(n / THOUSAND)}k`
  return `${short(n / MILLION)}M`
}

/** <$0.01, $0.42, $12, $1.2k */
export function formatCost(usd: number): string {
  if (usd < 0.01) return '<$0.01'
  if (usd < 10) return `$${usd.toFixed(2)}`
  if (Math.round(usd) < THOUSAND) return `$${Math.round(usd)}`
  return `$${short(usd / THOUSAND)}k`
}
