import { Empty, Section, StatGrid } from '../../features/results/parts.jsx'
import { STACK, SYNTAX } from './stack.js'

const stackLogos = import.meta.glob('../../assets/stack/*.svg', { eager: true, query: '?url', import: 'default' })
const byName = new Map(STACK.map((tech) => [tech.name, tech]))

function TechBadge({ tech }) {
  const logo = stackLogos[`../../assets/stack/${tech.id}.svg`]
  if (!logo) {
    return (
      <span
        className="grid h-7 w-7 shrink-0 place-items-center rounded-md font-mono text-[10px] font-bold"
        style={{ background: tech.color, color: tech.ink }}
      >
        {tech.abbr}
      </span>
    )
  }
  return (
    <span
      role="img"
      aria-label={tech.name}
      className="block h-7 w-7 shrink-0 rounded-md bg-ink/70 bg-contain bg-center bg-no-repeat p-1"
      style={{ backgroundImage: `url("${logo}")`, backgroundOrigin: 'content-box', boxShadow: `inset 0 0 0 1px ${tech.color}66` }}
    />
  )
}

/** Rezultat Web Stack Memory-ja: spojeni parovi tehnologija i njihovog koda. */
export default function Summary({ summary }) {
  const s = summary ?? {}
  const learned = (s.learned ?? []).map((entry) => byName.get(entry.name)).filter(Boolean)

  return (
    <>
      <StatGrid
        stats={[
          { label: 'Parovi', value: s.pairs ?? 0, tone: 'accent' },
          { label: 'Preciznost', value: s.accuracy ?? 0, unit: '%' },
          { label: 'Table', value: s.rounds ?? 0 },
          { label: 'Find Usages', value: s.findUsages ?? 0, unit: '/3' },
        ]}
      />
      <Section title="Šta si naučio" aside={learned.length > 0 && `${learned.length} tehnologija`}>
        {learned.length === 0 ? (
          <Empty>Nijedan par nije spojen. Zapamti kartice dok traje „Indexing…“.</Empty>
        ) : (
          <ul className="grid max-h-72 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {learned.map((tech) => (
              <li key={tech.id} className="flex flex-col gap-2 rounded-lg border border-line bg-ink p-3">
                <div className="flex items-center gap-2.5">
                  <TechBadge tech={tech} />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-semibold">{tech.name}</span>
                    <span className="truncate font-mono text-[11px] text-fg-muted">{tech.file}</span>
                  </div>
                </div>
                <code className="font-mono text-xs leading-5 break-words whitespace-pre-wrap">
                  {tech.tokens.map((token, index) => (
                    <span key={index} style={{ color: SYNTAX[token.kind] }}>
                      {token.text}
                    </span>
                  ))}
                </code>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  )
}
