import { describe, expect, it } from 'vitest'
import { agentCommand, shellArgs, shellQuote } from './pty'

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

describe('agentCommand', () => {
  it('passes model, effort, name and task as separate quoted arguments', () => {
    const cmd = agentCommand({
      task: "fix it's tests",
      model: 'sonnet',
      effort: 'medium',
      name: 'tests'
    })
    expect(cmd).toBe("claude --model sonnet --effort medium --name 'tests' 'fix it'\\''s tests'")
  })

  it('keeps a task that starts with dashes from being read as an option', () => {
    expect(agentCommand({ task: '--dangerous do it' })).toBe("claude 'dangerous do it'")
  })

  it('resumes an earlier session by id', () => {
    const id = '0045bc02-2737-4def-836c-142381bedcb1'
    expect(agentCommand({ resume: id, model: 'opus' })).toBe(`claude --model opus --resume '${id}'`)
  })

  it('starts a bare agent when nothing is chosen', () => {
    expect(agentCommand({})).toBe('claude')
  })

  it('gives the commander its name and standing instructions', () => {
    const cmd = agentCommand({ assistant: true, model: 'sonnet' })
    expect(cmd).toContain("--name 'Commander'")
    expect(cmd).toContain('--append-system-prompt')
  })
})

describe('shellArgs', () => {
  it('hands an agent to the shell as its command instead of typing it', () => {
    expect(shellArgs({ agent: { model: 'haiku' } })).toEqual([
      '-l',
      '-i',
      '-c',
      'exec claude --model haiku'
    ])
  })

  it('starts a plain interactive login shell for a terminal tab', () => {
    expect(shellArgs({})).toEqual(['-l'])
  })
})
