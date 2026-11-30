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
  external: 'M9 3h4v4M13 3 7.5 8.5M11 9.5V13H3V5h3.5',
  chat: 'M3 3.5h10v7H7.5L4.5 13v-2.5H3z',
  close: 'M4.5 4.5l7 7M11.5 4.5l-7 7',
  terminal: 'M2.5 3.5h11v9h-11zM5 6.5 7 8.3 5 10M8.5 10.2h2.5',
  grip: 'M6 4v.01M10 4v.01M6 8v.01M10 8v.01M6 12v.01M10 12v.01',
  dockRight: 'M2.5 3.5h11v9h-11zM9.5 3.5v9',
  dockLeft: 'M2.5 3.5h11v9h-11zM6.5 3.5v9',
  dockBottom: 'M2.5 3.5h11v9h-11zM2.5 9h11',
  sparkle:
    'M8 2.5v3M8 10.5v3M2.5 8h3M10.5 8h3M4.6 4.6l1.6 1.6M9.8 9.8l1.6 1.6M11.4 4.6 9.8 6.2M6.2 9.8l-1.6 1.6',
  check: 'M3.5 8.5l3 3 6-7',
  list: 'M3 4.5h10M3 8h10M3 11.5h10',
  map: 'M2 5h12M2 11h12M5 3.5h3v3H5zM9 9.5h3v3H9z',
  wall: 'M2.5 2.5h4.5v4.5h-4.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5h-4.5zM9 9h4.5v4.5H9z',
  stop: 'M4.5 4.5h7v7h-7z',
  resume: 'M3.2 8a4.8 4.8 0 1 0 1.4-3.4M3.5 2.5v2.6h2.6M7 6v4l3-2z',
  // ranks and colours of a team: commander's star, lieutenant's bar, soldier's two chevrons, battalion flag
  star: 'M8 2.6 9.3 6.5h4.1l-3.3 2.4 1.3 3.9L8 10.4l-3.4 2.4 1.3-3.9-3.3-2.4h4.1z',
  bar: 'M3 6.6h10v2.8H3z',
  chevron: 'M3.5 7.6 8 4.4l4.5 3.2M3.5 11.6 8 8.4l4.5 3.2',
  flag: 'M4 13.8V2.4M4 3h8.5l-2 2.75 2 2.75H4'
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
