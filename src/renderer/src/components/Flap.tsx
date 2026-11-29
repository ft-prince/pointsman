import { useEffect, useRef, useState } from 'react'

interface Props {
  text: string
  /** fixed number of tiles; text is cut or padded to fit */
  width: number
  tone?: 'amber' | 'red' | 'green' | 'dim'
  small?: boolean
}

/** Split-flap text: one tile per character; tiles whose character changed flip in. */
export function Flap({ text, width, tone, small }: Props): React.JSX.Element {
  const chars = text.toUpperCase().slice(0, width).padEnd(width, ' ').split('')
  const prev = useRef<string[]>(chars)
  const [changed, setChanged] = useState<boolean[]>(() => chars.map(() => false))
  const key = chars.join('')

  useEffect(() => {
    const next = key.split('')
    setChanged(next.map((c, i) => c !== prev.current[i]))
    prev.current = next
  }, [key])

  return (
    <span className={`flap ${tone ?? ''} ${small ? 'sm' : ''}`} aria-label={text} role="text">
      {chars.map((c, i) => (
        <span
          key={`${i}-${changed[i] ? c : ''}`}
          className={`flap-ch ${c === ' ' ? 'blank' : ''} ${changed[i] ? 'flip' : ''}`}
          style={changed[i] ? { animationDelay: `${i * 18}ms` } : undefined}
          aria-hidden
        >
          {c === ' ' ? '·' : c}
        </span>
      ))}
    </span>
  )
}
