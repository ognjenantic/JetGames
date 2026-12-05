import { useState } from 'react'
import { Empty, Section, StatGrid } from '../../features/results/parts.jsx'
import { QUERIES, SQL_COLORS, highlight } from './queries.js'

/** Upit kao niz obojenih delova (susedni znaci iste vrste su jedan span). */
function Sql({ sql }) {
  const kinds = highlight(sql)
  const parts = []
  for (let i = 0; i < sql.length; i++) {
    const last = parts.at(-1)
    if (last && last.kind === kinds[i]) last.text += sql[i]
    else parts.push({ kind: kinds[i], text: sql[i] })
  }
  return (
    <pre className="overflow-x-auto font-mono text-xs leading-5">
      {parts.map((part, index) => (
        <span key={index} style={{ color: SQL_COLORS[part.kind] }}>
          {part.text}
        </span>
      ))}
    </pre>
  )
}

/** Rezultat Query Racer-a: brzina, preciznost i izvršeni upiti sa konceptima. */
export default function Summary({ summary }) {
  const s = summary ?? {}
  const learned = s.learned ?? []
  const [open, setOpen] = useState(0)

  return (
    <>
      <StatGrid
        stats={[
          { label: 'WPM', value: s.wpm ?? 0, tone: 'accent' },
          { label: 'Preciznost', value: s.accuracy ?? 100, unit: '%' },
          { label: 'Upiti', value: s.queries ?? 0, unit: `/${QUERIES.length}` },
          { label: 'Najduži niz', value: s.maxStreak ?? 0 },
        ]}
      />
      <Section title="Šta si naučio" aside={learned.length > 0 && `${learned.length} SQL koncepata`}>
        {learned.length === 0 ? (
          <Empty>Nijedan upit nije izvršen. Kad otkucaš upit, izvrši ga sa Ctrl+Enter (⌘↵).</Empty>
        ) : (
          <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto pr-1">
            {learned.map((entry, index) => {
              const expanded = open === index
              return (
                <li key={entry.title} className="overflow-hidden rounded-lg border border-line bg-ink">
                  <button
                    type="button"
                    onClick={() => setOpen(expanded ? -1 : index)}
                    aria-expanded={expanded}
                    className="flex w-full cursor-pointer items-center gap-3 px-3.5 py-2 text-left transition-colors duration-100 hover:bg-raised/60"
                  >
                    <span className="shrink-0 rounded-full border border-accent/50 px-2 py-0.5 font-mono text-[11px] text-accent">
                      {entry.concept}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm text-fg-muted">{entry.title}</span>
                    <span className={`text-fg-unused transition-transform duration-150 ${expanded ? 'rotate-90' : ''}`}>›</span>
                  </button>
                  {expanded && (
                    <div className="animate-pop-in border-t border-line px-3.5 py-2.5">
                      <Sql sql={entry.sql} />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Section>
    </>
  )
}
