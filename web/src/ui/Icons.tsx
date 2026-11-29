// One stroke family (24px grid, 1.75 stroke, round joins) for every icon in the app.
const paths = {
  lock: 'M7 11V8a5 5 0 0 1 10 0v3 M5.5 11h13a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1V12a1 1 0 0 1 1-1z M12 15v2.5',
  cloud: 'M7 18.5h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.3 9.6 4.5 4.5 0 0 0 7 18.5z',
  device: 'M4 5.5h16a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1z M8.5 20.5h7 M12 17v3.5',
  chat: 'M4.5 5h15a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H10l-4.5 3.5v-3.5h-1a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  pencil: 'M4 20h4.5L19.3 9.2a2.1 2.1 0 0 0-3-3L5.5 17 4 20z M14.5 8l3 3',
  arrowUp: 'M12 19V5 M6 11l6-6 6 6',
} as const

export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="icon">
      <path d={paths[name]} />
    </svg>
  )
}
