import { Empty, Section, SplitBar, StatGrid } from '../../features/results/parts.jsx'
import Kbd from '../../ui/Kbd.jsx'

const VISIBLE = 8

/** Rezultat Shortcut Hero-a: ocene pogodaka i prečice koje je igrač pogodio. */
export default function Summary({ summary }) {
  const s = summary ?? {}
  const learned = s.learned ?? []

  return (
    <>
      <StatGrid
        stats={[
          { label: 'Pogoci', value: s.hits ?? 0, tone: 'accent' },
          { label: 'Preciznost', value: s.accuracy ?? 0, unit: '%' },
          { label: 'Max combo', value: s.maxCombo ?? 0 },
          { label: 'Pogrešne', value: s.wrong ?? 0, tone: s.wrong ? 'danger' : undefined },
        ]}
      />
      <SplitBar
        parts={[
          { label: 'Perfect', value: s.perfect ?? 0, className: 'bg-accent-from' },
          { label: 'Great', value: s.great ?? 0, className: 'bg-accent-via' },
          { label: 'Good', value: s.good ?? 0, className: 'bg-fg-muted' },
          { label: 'Promašaj', value: s.missed ?? 0, className: 'bg-danger' },
        ]}
      />
      <Section title="Šta si naučio" aside={learned.length > 0 && `${learned.length} prečica`}>
        {learned.length === 0 ? (
          <Empty>Nijedna prečica nije pogođena. Probaj ponovo, prve stižu sporo.</Empty>
        ) : (
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-lg border border-line bg-ink">
            {learned.slice(0, VISIBLE).map((entry) => (
              <li key={entry.action} className="flex items-center justify-between gap-4 px-3.5 py-2">
                <span className="min-w-0 truncate text-sm text-fg">{entry.action}</span>
                <span className="flex shrink-0 items-center gap-3">
                  <span className="flex gap-1">
                    {entry.keys.map((key, index) => (
                      <Kbd key={index}>{key}</Kbd>
                    ))}
                  </span>
                  <span className="w-7 text-right font-mono text-xs text-fg-unused">×{entry.hits}</span>
                </span>
              </li>
            ))}
            {learned.length > VISIBLE && (
              <li className="px-3.5 py-2 text-xs text-fg-unused">i još {learned.length - VISIBLE}…</li>
            )}
          </ul>
        )}
      </Section>
    </>
  )
}
