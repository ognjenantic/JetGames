import { Section, StatGrid } from '../../features/results/parts.jsx'
import { CODE_COLORS } from './render/syntax.js'

/*
 * Rezultat Inheritance Run-a: obračun skora po kategorijama (scoring/score.js),
 * izgrađena klasa, put kroz hijerarhiju, završna faza i pozvane metode.
 */
export default function Summary({ summary }) {
  const s = summary ?? {}
  const choices = s.choices ?? []
  const path = ['Vehicle', ...choices.filter((c) => c.kind === 'inheritance').map((c) => c.to)]
  const calls = choices.filter((c) => c.kind === 'method')
  return (
    <div className="flex flex-col gap-5">
      <StatGrid
        stats={[
          { label: 'Nivo klase', value: s.tier ?? 0, unit: '/3', tone: 'accent' },
          { label: 'Metode', value: calls.length },
          { label: 'Kapije', value: choices.length },
          { label: 'Pređeno', value: s.distance ?? 0, unit: ' m' },
        ]}
      />
      <Breakdown score={s.score} />
      <Section title="Hijerarhija" aside={s.sealed ? 'sealed' : null}>
        <p className="font-mono text-sm leading-7">
          {path.map((id, i) => (
            <span key={id}>
              {i > 0 && <span className="text-fg-unused"> → </span>}
              <span style={{ color: CODE_COLORS.type }}>{id}</span>
            </span>
          ))}
        </p>
      </Section>
      <FinalPhase final={s.final} />
      <Section title="Pozvane metode" aside={calls.length ? `${calls.length}` : null}>
        {calls.length === 0 ? (
          <p className="font-mono text-sm text-fg-unused">{'// nijedna'}</p>
        ) : (
          <ol className="flex flex-col gap-1 font-mono text-sm">
            {calls.map((c, i) => (
              <li key={i} className="flex gap-3">
                <span className="text-fg-unused">vehicle.</span>
                <span style={{ color: c.mode === 'base' ? CODE_COLORS.keyword : CODE_COLORS.method }}>{c.code}</span>
                <span className="ml-auto text-fg-unused">{c.from}</span>
              </li>
            ))}
          </ol>
        )}
      </Section>
    </div>
  )
}

/** Ishod završne faze: let sa rampe ili staza sa preprekama. */
function FinalPhase({ final }) {
  if (!final) {
    return (
      <Section title="Završna faza">
        <p className="font-mono text-sm text-fg-unused">{'// vreme je isteklo pre račvanja'}</p>
      </Section>
    )
  }
  if (final.phase === 'launch') {
    return (
      <Section title="Launch()" aside={final.landed ? 'sletelo' : 'u letu'}>
        <StatGrid
          stats={[
            { label: 'Daljina', value: final.meters, unit: ' m', tone: 'accent' },
            { label: 'Visina', value: final.height, unit: ' m' },
            { label: 'Ugao', value: final.takeoff?.angle ?? 0, unit: '°' },
            { label: 'Boost', value: final.boosts },
          ]}
        />
      </Section>
    )
  }
  const damage = Object.entries(final.damageBy ?? {})
  return (
    <Section title="Obstacles()" aside={final.cleared ? 'cilj' : final.wrecked ? 'uništeno' : `${final.progress}%`}>
      <StatGrid
        stats={[
          { label: 'Probijeno', value: final.smashed ?? 0, tone: 'accent' },
          { label: 'HP', value: final.hp, unit: `/${final.maxHp}` },
          { label: 'Staza', value: final.progress, unit: '%' },
          { label: 'Dužina', value: final.length ?? 0, unit: ' m' },
        ]}
      />
      {damage.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 font-mono text-sm">
          {damage.map(([id, count]) => (
            <li key={id} className="flex gap-3">
              <span className="text-danger">throw</span>
              <span style={{ color: CODE_COLORS.type }}>{id}</span>
              <span className="ml-auto text-fg-unused">×{count}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

/** Obračun skora: zbir po kategoriji iz knjige poena, pa ukupno (isto kao skor partije). */
function Breakdown({ score }) {
  if (!score) return null
  return (
    <Section title="Obračun" aside={`build x${score.multiplier}`}>
      <div className="flex flex-col font-mono text-sm">
        {score.rows.map((row) => (
          <div key={row.id} className={`flex items-baseline gap-3 leading-7 ${row.count ? '' : 'text-fg-unused'}`}>
            <span className={row.count ? 'text-fg-muted' : ''}>{row.label}</span>
            {row.count > 0 && <span className="text-fg-unused">×{row.count}</span>}
            {row.id === 'final' && row.count > 0 && <span className="text-fg-unused">(x{score.multiplier})</span>}
            <span className="ml-auto tabular-nums" style={row.count ? { color: CODE_COLORS.number } : undefined}>
              {row.points}
            </span>
          </div>
        ))}
        <div className="mt-1 flex items-baseline justify-between border-t border-line pt-2 leading-7">
          <span className="text-fg">Ukupno</span>
          <span className="font-semibold text-accent tabular-nums">{score.total}</span>
        </div>
      </div>
    </Section>
  )
}
