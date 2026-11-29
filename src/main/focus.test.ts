import { describe, expect, it } from 'vitest'
import { appBundleOf, isForeground, ttyOf } from './focus'

describe('appBundleOf', () => {
  it('finds the terminal app above a shell', () => {
    const lines = [
      '816 claude',
      '814 -zsh',
      '670 login',
      '1 /System/Applications/Utilities/Terminal.app/Contents/MacOS/Terminal'
    ]
    expect(appBundleOf(lines)).toBe('/System/Applications/Utilities/Terminal.app')
  })

  it('takes the topmost app, not the agent nested .app', () => {
    const lines = [
      '89513 /Users/x/Library/Application Support/Claude/claude-code/2.1/claude.app/Contents/MacOS/claude',
      '672 /Applications/Claude.app/Contents/Helpers/disclaimer',
      '1 /Applications/Claude.app/Contents/MacOS/Claude'
    ]
    expect(appBundleOf(lines)).toBe('/Applications/Claude.app')
  })

  it('returns undefined when no ancestor is an app', () => {
    expect(appBundleOf(['10 claude', '9 -zsh', '1 /sbin/launchd'])).toBeUndefined()
  })
})

describe('ttyOf', () => {
  it('maps ps output to a device path', () => {
    expect(ttyOf('ttys003 \n')).toBe('/dev/ttys003')
  })
  it('rejects no-terminal and junk', () => {
    expect(ttyOf('??')).toBeUndefined()
    expect(ttyOf('ttys1; rm')).toBeUndefined()
  })
})

describe('isForeground', () => {
  it('trusts only processes in the terminal foreground group', () => {
    expect(isForeground('S+')).toBe(true)
    expect(isForeground('Ss')).toBe(false)
    expect(isForeground('T')).toBe(false)
    expect(isForeground('')).toBe(false)
  })
})
