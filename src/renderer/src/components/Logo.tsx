/** Pointsman mark: a railway turnout (one track splitting in two) with a signal lamp. */
export function Logo({ size = 30 }: { size?: number }): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Pointsman">
      <rect width="64" height="64" rx="15" fill="#1d1b18" />
      <g stroke="#f3efe6" strokeLinecap="round" fill="none">
        <path d="M14 50h14M14 43h14" strokeWidth="2.5" opacity="0.45" />
        <path d="M21 58V8" strokeWidth="5" />
        <path d="M21 40c0-14 16-16 18-32" strokeWidth="5" />
        <path d="M47 50v8" strokeWidth="3" />
      </g>
      <circle cx="47" cy="42" r="7" fill="#ff5a1f" />
      <circle cx="45" cy="40" r="2.2" fill="#ffd2bf" />
    </svg>
  )
}
