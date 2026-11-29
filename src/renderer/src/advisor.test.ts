import { describe, expect, it } from 'vitest'
import { EFFORTS, MODEL_ALIASES } from '../../shared/types'
import { advise, EFFORT_INFO, MODEL_INFO } from './advisor'

describe('advise', () => {
  it('recommends Haiku at low effort for a small mechanical change', () => {
    // Arrange
    const task = 'Fix a typo in the README'

    // Act
    const advice = advise(task)

    // Assert
    expect(advice).toMatchObject({ model: 'haiku', effort: 'low' })
    expect(advice.reason).toBe('Small mechanical change: the fastest, cheapest model is enough.')
  })

  it('recommends Sonnet at medium effort for everyday feature work', () => {
    const advice = advise('Add cursor pagination to the orders list endpoint')

    expect(advice).toMatchObject({ model: 'sonnet', effort: 'medium' })
  })

  it('recommends Opus at high effort for a big refactor', () => {
    const advice = advise('Refactor the auth module to use sessions')

    expect(advice).toMatchObject({ model: 'opus', effort: 'high' })
  })

  it('recommends Opus for tricky debugging such as a race condition', () => {
    const advice = advise('Track down the race condition in the job queue')

    expect(advice.model).toBe('opus')
  })

  it('recommends Fable at high effort for building a whole app from scratch', () => {
    const advice = advise('Build a whole app for invoicing from scratch')

    expect(advice).toMatchObject({ model: 'fable', effort: 'high' })
  })

  it('lets the strongest tier win when several match', () => {
    const advice = advise('Rename the helpers and refactor the billing flow')

    expect(advice.model).toBe('opus')
  })

  it('falls back to Sonnet medium with a default reason for an empty task', () => {
    const advice = advise('   ')

    expect(advice).toEqual({
      model: 'sonnet',
      effort: 'medium',
      reason: 'Everyday coding: a good default.'
    })
  })

  it('falls back to the default for a task with no known keywords', () => {
    const advice = advise('Make the onboarding nicer')

    expect(advice).toMatchObject({ model: 'sonnet', effort: 'medium' })
  })

  it('matches keywords case-insensitively', () => {
    const advice = advise('FIX TYPO')

    expect(advice.model).toBe('haiku')
  })

  it('raises effort one level when the task asks for care', () => {
    const advice = advise('Carefully add retries to the payments endpoint')

    expect(advice).toMatchObject({ model: 'sonnet', effort: 'high' })
    expect(advice.reason).toContain('one level more effort')
  })

  it('raises effort only once even when several care words appear', () => {
    const advice = advise('Thorough, production-critical lint pass')

    expect(advice).toMatchObject({ model: 'haiku', effort: 'medium' })
  })

  it('caps the raised effort at xhigh', () => {
    const advice = advise('Build a complete system from scratch for production, carefully')

    expect(advice).toMatchObject({ model: 'fable', effort: 'xhigh' })
  })
})

describe('model and effort info', () => {
  it('describes every model alias and every effort level', () => {
    for (const m of MODEL_ALIASES) expect(MODEL_INFO[m].label).not.toBe('')
    for (const e of EFFORTS) expect(EFFORT_INFO[e]).not.toBe('')
  })
})
