// Drawn icons, one 1.6px stroke on a 16px grid. Never use text glyphs as icons.

const PATHS = {
  go: 'M5 11 11 5M6 5h5v5',
  plus: 'M8 3.5v9M3.5 8h9',
  tools:
    'M10.2 2.6a3 3 0 0 0-3.6 4l-3.9 3.9a1.2 1.2 0 0 0 1.7 1.7l3.9-3.9a3 3 0 0 0 4-3.6l-1.8 1.8-1.7-.4-.4-1.7z',
  warning: 'M8 2.8 14 13H2zM8 7v2.6M8 11.3v.01',
  folder: 'M2.5 4.5h4l1.2 1.4h5.8v6.6h-11z',
  back: 'M10 3.5 5.5 8l4.5 4.5',
  copy: 'M5.5 5.5h7v7h-7zM3.5 10.5v-7h7',
  search: 'M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM10.3 10.3 13.5 13.5',
  refresh: 'M12.8 7A5 5 0 1 0 12 10.5M13 3v4H9',
  external: 'M9 3h4v4M13 3 7.5 8.5M11 9.5V13H3V5h3.5'
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, size = 16 }: { name: IconName; size?: number }): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
