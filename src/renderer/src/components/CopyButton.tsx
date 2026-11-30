// A button that copies a command to the clipboard. Nothing ever runs it.

import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'

/** how long "Copied" stays next to the button, ms */
const COPIED_MS = 2000

export function CopyButton({
  label,
  getText,
  quiet = false
}: {
  label: string
  getText: () => string | Promise<string>
  quiet?: boolean
}): React.JSX.Element {
  const [message, setMessage] = useState('')
  const [isFailed, setIsFailed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )

  const flash = (text: string, isError: boolean): void => {
    if (timer.current) clearTimeout(timer.current)
    setMessage(text)
    setIsFailed(isError)
    timer.current = setTimeout(() => setMessage(''), COPIED_MS)
  }

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(await getText())
      flash('Copied. Paste it in a terminal.', false)
    } catch (err) {
      console.error('pointsman: copy failed', err)
      flash("Couldn't copy the command.", true)
    }
  }

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, justifySelf: 'end' }}>
      {message && <span className={isFailed ? 'error' : 'note'}>{message}</span>}
      <button className={quiet ? 'btn quiet' : 'btn'} type="button" onClick={copy}>
        <Icon name="copy" /> {label}
      </button>
    </span>
  )
}
