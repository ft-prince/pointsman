import { describe, expect, it } from 'vitest'
import { rankItems, type PaletteItem } from './palette'

const item = (label: string, hint?: string): PaletteItem => ({
  id: label,
  group: 'g',
  label,
  hint,
  run: () => {}
})

describe('rankItems', () => {
  const items = [
    item('Go to orders pagination', 'shop-api'),
    item('Open :5173', 'landing'),
    item('New agent')
  ]

  it('returns everything for an empty query', () => {
    expect(rankItems(items, '  ')).toHaveLength(3)
  })

  it('puts a label that starts with the query first', () => {
    expect(rankItems(items, 'new')[0].label).toBe('New agent')
  })

  it('matches words inside labels and hints, all words required', () => {
    expect(rankItems(items, 'orders').map((i) => i.label)).toEqual(['Go to orders pagination'])
    expect(rankItems(items, 'landing').map((i) => i.label)).toEqual(['Open :5173'])
    expect(rankItems(items, 'open shop')).toEqual([])
  })
})
