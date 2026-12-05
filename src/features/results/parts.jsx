/*
 * Zajednički delovi prikaza summary-ja na ekranu sa rezultatom. Svaka igra ima
 * svoj Summary.jsx (games/<igra>/Summary.jsx) i od ovih delova slaže statistiku
 * i karticu „Šta si naučio“.
 */

const COLUMNS = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-4' }

/** Red pločica sa brojkama. `tone`: 'accent' ističe vrednost, 'danger' je za greške. */
export function StatGrid({ stats }) {
  return (
    <div className={`grid grid-cols-2 gap-2 ${COLUMNS[stats.length] ?? 'sm:grid-cols-4'}`}>
      {stats.map((stat, index) => (
        <div
          key={stat.label}
          className="flex animate-pop-in flex-col gap-1 rounded-lg border border-line bg-ink px-3.5 py-3"
          style={{ animationDelay: `${120 + index * 60}ms` }}
        >
          <span className="text-[11px] tracking-wide text-fg-muted uppercase">{stat.label}</span>
          <span
            className={`font-mono text-xl font-bold tabular-nums ${stat.tone === 'danger' ? 'text-danger' : stat.tone === 'accent' ? 'text-accent' : 'text-fg'}`}
          >
            {stat.value}
            {stat.unit && <span className="ml-0.5 text-sm font-semibold text-fg-muted">{stat.unit}</span>}
          </span>
        </div>
      ))}
    </div>
  )
}

/** Odeljak sa naslovom (npr. „Šta si naučio“) i opcionim brojem/oznakom desno. */
export function Section({ title, aside, children }) {
  return (
    <section className="flex min-h-0 flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-accent">{title}</h2>
        {aside && <span className="font-mono text-xs text-fg-unused">{aside}</span>}
      </div>
      {children}
    </section>
  )
}

/** Prazno stanje: partija bez ijednog događaja koji ima šta da se nauči. */
export function Empty({ children }) {
  return <p className="rounded-lg border border-dashed border-line px-4 py-3 text-sm text-fg-unused">{children}</p>
}

/** Prozor editora: tab sa imenom fajla i sadržaj (kod, requirements.txt...). */
export function EditorWindow({ file, icon, children }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-ink">
      <div className="flex h-8 items-center gap-2 border-b border-line px-3 font-mono text-xs text-fg-muted">
        {icon}
        <span className="text-fg">{file}</span>
      </div>
      <div className="max-h-56 overflow-y-auto py-2 font-mono text-[13px] leading-6">{children}</div>
    </div>
  )
}

/** Jedan red editora sa brojem reda. */
export function EditorLine({ n, children }) {
  return (
    <div className="flex px-3">
      <span className="w-7 shrink-0 pr-3 text-right text-fg-unused select-none">{n}</span>
      <span className="min-w-0 truncate">{children}</span>
    </div>
  )
}

/** Horizontalna traka podeljena na delove (npr. Perfect/Great/Good/Promašaj). */
export function SplitBar({ parts }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  if (total === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-2 overflow-hidden rounded-full bg-raised">
        {parts
          .filter((part) => part.value > 0)
          .map((part) => (
            <span
              key={part.label}
              className={`h-full ${part.className}`}
              style={{ width: `${(part.value / total) * 100}%` }}
            />
          ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-muted">
        {parts.map((part) => (
          <span key={part.label} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${part.className}`} />
            {part.label} <span className="font-mono text-fg">{part.value}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
