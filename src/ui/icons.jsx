/* Linijske ikonice 16x16, u stilu IDE ikonica (tanka linija, zaobljeni krajevi). */

const base = {
  width: 18,
  height: 18,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
}

export function TrophyIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M5 2.5h6v3.5a3 3 0 0 1-6 0z" />
      <path d="M5 3.5H3a2 2 0 0 0 2 3M11 3.5h2a2 2 0 0 1-2 3" />
      <path d="M8 9v2.5M5.5 13.5h5M6.5 11.5h3v2h-3z" />
    </svg>
  )
}

export function PauseIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M5.5 3.5v9M10.5 3.5v9" strokeWidth={1.6} />
    </svg>
  )
}
