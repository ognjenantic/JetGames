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

/** Sijalica, kao "intention" ikonica u IDE-u (Alt+Enter). */
export function BulbIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M5.5 10.5c-1.2-.9-2-2.2-2-3.8a4.5 4.5 0 0 1 9 0c0 1.6-.8 2.9-2 3.8v1.5h-5z" />
      <path d="M6 14h4" />
    </svg>
  )
}

/** Nota: muzika uključena; `off` precrtava ikonicu. */
export function MusicIcon({ off = false, ...props }) {
  return (
    <svg {...base} {...props}>
      <path d="M6 12V3.5l6.5-1.5V10.5" />
      <circle cx="4.5" cy="12" r="1.5" />
      <circle cx="11" cy="10.5" r="1.5" />
      {off && <path d="M2.5 2.5l11 11" strokeWidth={1.4} />}
    </svg>
  )
}

/** Zvučnik: efekti uključeni; `off` umesto talasa crta X. */
export function SpeakerIcon({ off = false, ...props }) {
  return (
    <svg {...base} {...props}>
      <path d="M2.5 6h2.5l3.5-3v10l-3.5-3H2.5z" />
      {off ? <path d="M11 6.5l3 3M14 6.5l-3 3" /> : <path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.8a6 6 0 0 1 0 8.4" />}
    </svg>
  )
}

/** X: zatvaranje. */
export function CloseIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M4 4l8 8M12 4l-8 8" strokeWidth={1.4} />
    </svg>
  )
}

/** Kružna strelica: ponovi (spin ponovo). */
export function RetryIcon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9L13.5 5.6" />
      <path d="M13.5 2.4v3.2h-3.2" />
    </svg>
  )
}

/**
 * Pikselizovano srce (health point) 7x6: izgubljen život u oznaci „−1“ i životi u igrama.
 * HEART_PATH je u jedinicama piksela, pa ga canvas crta preko Path2D i scale.
 */
export const HEART_PATH = 'M1 0h2v1H1zM4 0h2v1H4zM0 1h7v2H0zM1 3h5v1H1zM2 4h3v1H2zM3 5h1v1H3z'

export function HeartIcon(props) {
  return (
    <svg viewBox="0 0 7 6" shapeRendering="crispEdges" aria-hidden="true" {...props}>
      <path d={HEART_PATH} fill="currentColor" />
    </svg>
  )
}
