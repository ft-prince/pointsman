/** Pointsman mark: a railway turnout (one track splitting in two) and a signal lamp on an olive shoulder patch.
 *  Same drawing as assets/logo.svg, which build/render-icon.sh turns into the app icon. */
export function Logo({ size = 30 }: { size?: number }): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Pointsman">
      <rect width="64" height="64" rx="14" fill="#434a2c" />
      {/* an edge drawn only in dark mode (app.css), so the square still reads on a dark ground */}
      <rect
        className="logo-rim"
        x="1"
        y="1"
        width="62"
        height="62"
        rx="13"
        fill="none"
        stroke="none"
        strokeWidth="2"
      />
      <path
        d="M32 6.5 53 12v19.5c0 13.5-9.5 21.5-21 27-11.5-5.5-21-13.5-21-27V12z"
        fill="#2b3019"
        stroke="#cbbb8b"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <g stroke="#ebe3cf" strokeLinecap="round" fill="none">
        <path d="M19 44.5h11M19 39.5h11" strokeWidth="2.2" opacity="0.5" />
        <path d="M24.5 50V16" strokeWidth="4.4" />
        <path d="M24.5 36c0-10 12-12 14-21" strokeWidth="4.4" />
        <path d="M40.5 42v6" strokeWidth="2.6" />
      </g>
      <circle cx="40.5" cy="36" r="5.6" fill="#e4502a" />
      <circle cx="39" cy="34.5" r="1.8" fill="#ffd2bf" />
    </svg>
  )
}
