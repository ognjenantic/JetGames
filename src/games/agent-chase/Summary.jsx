import { StatGrid } from '../../features/results/parts.jsx'

/** Rezultat Agent Chase-a: zadaci, pređeni nivoi, uhvaćeni agenti (rate limit) i koliko puta su te agenti stigli. */
export default function Summary({ summary }) {
  const s = summary ?? {}
  return (
    <StatGrid
      stats={[
        { label: 'Zadaci', value: s.tasks ?? 0, tone: 'accent' },
        { label: 'Nivoi', value: s.levels ?? 0 },
        { label: 'Rate limit', value: s.powerups ?? 0 },
        { label: 'Uhvaćeni agenti', value: s.caught ?? 0, tone: s.caught ? 'accent' : undefined },
        { label: 'Uhvaćen', value: s.hits ?? 0, unit: '/3', tone: s.hits ? 'danger' : undefined },
      ]}
    />
  )
}
