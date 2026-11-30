import { describe, expect, it } from 'vitest'
import { activeIndex, rankItems, stepActive, type PaletteItem } from './palette'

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

describe('activeIndex', () => {
  const items = [item('a'), item('b'), item('c')]

  it('follows the item by id when the list reorders', () => {
    // Arrange
    const reordered = [items[2], items[0], items[1]]

    // Act / Assert
    expect(activeIndex(items, 'b')).toBe(1)
    expect(activeIndex(reordered, 'b')).toBe(2)
  })

  it('falls back to the first item when the id is gone or unset', () => {
    expect(activeIndex(items, 'gone')).toBe(0)
    expect(activeIndex(items, null)).toBe(0)
  })
})

describe('stepActive', () => {
  const items = [item('a'), item('b'), item('c')]

  it('moves down and up from the highlighted item, wrapping at both ends', () => {
    expect(stepActive(items, 'a', 1)).toBe('b')
    expect(stepActive(items, 'c', 1)).toBe('a')
    expect(stepActive(items, 'a', -1)).toBe('c')
  })

  it('steps from the first item when the highlighted one disappeared', () => {
    expect(stepActive(items, 'gone', 1)).toBe('b')
  })

  it('returns null for an empty list', () => {
    expect(stepActive([], 'a', 1)).toBeNull()
  })
})
