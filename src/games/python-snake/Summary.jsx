import { EditorLine, EditorWindow, Empty, Section, StatGrid } from '../../features/results/parts.jsx'

const DEATH_TEXT = { wall: 'Traceback: udario si u zid', tail: 'Traceback: ugrizao si svoj rep' }

/** Rezultat Python Snake-a: requirements.txt sa pojedenim paketima i konfliktima. */
export default function Summary({ summary }) {
  const s = summary ?? {}
  const requirements = s.requirements ?? []
  const conflicts = s.conflictLog ?? []

  return (
    <>
      <StatGrid
        stats={[
          { label: 'Paketi', value: s.packages ?? 0, tone: 'accent' },
          { label: 'len(snake)', value: s.maxLength ?? 4 },
          { label: 'Max combo', value: s.maxCombo ?? 0 },
          { label: 'Konflikti', value: s.conflicts ?? 0, tone: s.conflicts ? 'danger' : undefined },
        ]}
      />
      {s.death && (
        <p className="rounded-lg border border-danger/40 bg-danger/10 px-3.5 py-2 font-mono text-xs text-danger">
          {DEATH_TEXT[s.death]}
        </p>
      )}
      <Section title="Šta si naučio" aside={requirements.length > 0 && `${requirements.length} paketa`}>
        {requirements.length === 0 ? (
          <Empty>requirements.txt je prazan: zmija nije stigla do prvog paketa.</Empty>
        ) : (
          <EditorWindow
            file="requirements.txt"
            icon={<span className="rounded-sm bg-raised px-1 text-[9px] text-fg-muted">txt</span>}
          >
            {requirements.map((entry, index) => (
              <EditorLine key={entry.name} n={index + 1}>
                <span className="text-fg">{entry.name}</span>
                <span className="text-fg-muted">==</span>
                <span className="text-accent">{entry.version}</span>
                {entry.count > 1 && <span className="text-fg-unused">{`  # x${entry.count}`}</span>}
              </EditorLine>
            ))}
            {conflicts.map((conflict, index) => (
              <EditorLine key={`c${index}`} n={requirements.length + index + 1}>
                <span className="text-danger/80"># ResolutionImpossible: {conflict}</span>
              </EditorLine>
            ))}
          </EditorWindow>
        )}
      </Section>
    </>
  )
}
