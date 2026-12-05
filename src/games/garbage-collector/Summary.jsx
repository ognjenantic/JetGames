import { Empty, Section, SplitBar, StatGrid } from '../../features/results/parts.jsx'

const DEATH_TEXT = {
  oom: 'java.lang.OutOfMemoryError: Java heap space',
  lives: 'Kolektor je uništen: nehvaćen izuzetak',
}

/** Rezultat Garbage Collector-a: očišćeni objekti po generacijama i naučeni GC pojmovi. */
export default function Summary({ summary }) {
  const s = summary ?? {}
  const byKind = s.byKind ?? {}
  const learned = s.learned ?? []

  return (
    <>
      <StatGrid
        stats={[
          { label: 'Očišćeno', value: s.collected ?? 0, tone: 'accent' },
          { label: 'Preciznost', value: s.accuracy ?? 0, unit: '%' },
          { label: 'Talas', value: s.wave ?? 1 },
          { label: 'Catch', value: s.caught ?? 0 },
        ]}
      />
      <SplitBar
        parts={[
          { label: 'Young Gen', value: byKind.chip ?? 0, className: 'bg-accent-from' },
          { label: 'Old Gen', value: byKind.cup ?? 0, className: 'bg-accent-via' },
          { label: 'Memory leak', value: byKind.dimm ?? 0, className: 'bg-accent-to' },
          { label: 'System.gc()', value: s.ufos ?? 0, className: 'bg-fg' },
        ]}
      />
      {s.death && (
        <p className="rounded-lg border border-danger/40 bg-danger/10 px-3.5 py-2 font-mono text-xs text-danger">
          {DEATH_TEXT[s.death]}
        </p>
      )}
      <Section title="Šta si naučio" aside={learned.length > 0 && `${learned.length} GC pojmova`}>
        {learned.length === 0 ? (
          <Empty>Heap je ostao netaknut. Obori prvi objekat i saznaćeš kako radi GC.</Empty>
        ) : (
          <dl className="flex flex-col divide-y divide-line overflow-hidden rounded-lg border border-line bg-ink">
            {learned.map((entry) => (
              <div key={entry.term} className="flex flex-col gap-0.5 px-3.5 py-2.5">
                <dt className="font-mono text-sm text-accent">{entry.term}</dt>
                <dd className="text-sm text-fg-muted">{entry.text}</dd>
              </div>
            ))}
          </dl>
        )}
      </Section>
    </>
  )
}
