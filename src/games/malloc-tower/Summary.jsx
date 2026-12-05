import { EditorLine, EditorWindow, Empty, Section, SplitBar, StatGrid } from '../../features/results/parts.jsx'
import { TERMS } from './terms.js'

const GROUP_LABEL = { alloc: 'alokacija', segment: 'segmenti', page: 'straničenje', error: 'greška' }

/** Rezultat Malloc Tower-a: heap, greške alokacije i pojmovi iz rada sa memorijom. */
export default function Summary({ summary }) {
  const s = summary ?? {}
  const errors = s.errors ?? {}
  const learned = (s.learned ?? []).filter((id) => TERMS[id])

  return (
    <>
      <StatGrid
        stats={[
          { label: 'Blokovi', value: s.blocks ?? 0, tone: 'accent' },
          { label: 'Poravnato', value: s.accuracy ?? 0, unit: '%' },
          { label: 'Max combo', value: s.maxCombo ?? 0 },
          { label: 'Fragmentacija', value: s.fragmentation ?? 0, unit: '%', tone: s.fragmentation ? 'danger' : undefined },
        ]}
      />
      <SplitBar
        parts={[
          { label: 'Aligned', value: s.perfect ?? 0, className: 'bg-accent-from' },
          { label: 'Misaligned', value: errors.misaligned ?? 0, className: 'bg-accent-via' },
          { label: 'Overflow', value: (errors.overflow ?? 0) + (errors.underflow ?? 0), className: 'bg-accent-to' },
          { label: 'Fragmentacija', value: errors.fragmentation ?? 0, className: 'bg-fg-muted' },
          { label: 'SIGSEGV', value: errors.segfault ?? 0, className: 'bg-danger' },
        ]}
      />
      <p className="font-mono text-xs text-fg-muted">
        heap <span className="text-fg">{s.bytes ?? 0} B</span> · izgubljeno{' '}
        <span className={s.leaked ? 'text-danger' : 'text-fg'}>{s.leaked ?? 0} B</span> · stranica{' '}
        <span className="text-fg">{(s.pages ?? 0) + 1}</span> · swap <span className="text-fg">{s.swaps ?? 0}</span> ·
        realloc <span className="text-fg">{s.reallocs ?? 0}</span>
      </p>
      {s.death === 'segfault' && (
        <EditorWindow file="gdb" icon={<span className="text-danger">●</span>}>
          <EditorLine n={1}>
            <span className="text-danger">Program received signal SIGSEGV, Segmentation fault.</span>
          </EditorLine>
          <EditorLine n={2}>
            <span className="text-fg-muted">blok je promašio toranj: upis van mapiranog heap-a</span>
          </EditorLine>
        </EditorWindow>
      )}
      <Section title="Šta si naučio" aside={learned.length > 0 && `${learned.length} pojmova`}>
        {learned.length === 0 ? (
          <Empty>Nijedan blok nije alociran. Spusti blok sa Space ili klikom.</Empty>
        ) : (
          <ul className="flex max-h-72 flex-col divide-y divide-line overflow-y-auto rounded-lg border border-line bg-ink">
            {learned.map((id) => {
              const term = TERMS[id]
              return (
                <li key={id} className="flex flex-col gap-1 px-3.5 py-2.5">
                  <span className="flex items-center justify-between gap-3">
                    <span className={`font-mono text-sm ${term.group === 'error' ? 'text-danger' : 'text-fg'}`}>
                      {term.term}
                    </span>
                    <span className="shrink-0 rounded-md border border-line px-1.5 py-0.5 text-[10px] tracking-wide text-fg-muted uppercase">
                      {GROUP_LABEL[term.group]}
                    </span>
                  </span>
                  <span className="text-xs leading-relaxed text-fg-muted">{term.text}</span>
                </li>
              )
            })}
          </ul>
        )}
      </Section>
    </>
  )
}
