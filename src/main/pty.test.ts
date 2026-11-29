import { describe, expect, it } from 'vitest'
import { shellQuote } from './pty'

describe('shellQuote', () => {
  it('wraps plain text in single quotes', () => {
    expect(shellQuote('fix the tests')).toBe("'fix the tests'")
  })

  it('escapes single quotes so the task stays one argument', () => {
    // Arrange
    const task = "don't run `rm -rf` or $(whoami)"

    // Act
    const quoted = shellQuote(task)

    // Assert
    expect(quoted).toBe("'don'\\''t run `rm -rf` or $(whoami)'")
  })
})
