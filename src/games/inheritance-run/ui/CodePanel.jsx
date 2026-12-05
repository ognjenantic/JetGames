import { useLayoutEffect, useRef, useState } from 'react'
import { CODE_COLORS, tokenize } from '../render/syntax.js'

/*
 * Code panel: deklaracija klase trenutnog vozila kao C#, uživo dok igrač bira kapije.
 * Izgleda kao Rider u debuggeru: tabovi fajlova za ceo lanac nasleđivanja (klik otvara
 * roditelja), brojevi redova, ikonice na margini (override / overridden / nasleđuje),
 * istaknute linije metoda koje je poslednji poziv stvarno izvršio, a ispod "Frames"
 * (okviri tog poziva) i "Variables" sa statistikama vozila.
 *
 * `info` dolazi iz vehicles/codegen.js (describeChange), pa je kod isti kao ono što igra
 * radi; `info.deltas` su pomaci statistika u odnosu na prethodno stanje, `info.call`
 * poslednji poziv metode ({ code, frames }). `stamp` se menja na svaki događaj.
 */

const STAT_ROWS = [
  { key: 'speed', label: 'Speed' },
  { key: 'handling', label: 'Handling' },
  { key: 'armor', label: 'Armor' },
  { key: 'mass', label: 'Mass' },
  { key: 'fuel', label: 'Fuel' },
  { key: 'lift', label: 'Lift' },
  { key: 'launchPower', label: 'LaunchPower', derived: true },
  { key: 'durability', label: 'Durability', derived: true },
]

export default function CodePanel({ info, maxStats, stamp }) {
  const deltas = info.deltas ?? {}
  // Metode koje je poslednji poziv izvršio, po fajlu: { RaceCar: ['Turbo'], Vehicle: ['Turbo'] }.
  const executed = {}
  for (const frame of info.call?.frames ?? []) (executed[frame.type] ??= []).push(frame.method)
  // Posle poziva otvara se fajl prvog okvira (implementacija koju je kapija pozvala).
  const focus = info.call?.frames[0]?.type ?? null

  return (
    <aside className="hidden w-[300px] shrink-0 flex-col border-l border-line bg-panel/90 font-mono text-[11.5px] lg:flex xl:w-[340px]">
      <Editor key={stamp} files={info.files} executed={executed} focus={focus} />
      {info.call && <Frames key={`f${stamp}`} call={info.call} />}
      <div className="shrink-0 border-t border-line">
        <div className="flex h-8 items-center px-3 font-sans text-[11px] font-semibold text-fg">Variables</div>
        <div className="flex flex-col gap-0.5 px-3 pb-3">
          <div className="flex items-baseline gap-1.5 pb-1 text-fg-muted">
            <span>▾</span>
            <span className="text-fg">vehicle</span>
            <span>=</span>
            <span key={`${info.id}:${info.sealed}`} className="animate-pop-in">
              {'{'}
              <span style={{ color: CODE_COLORS.type }}>{info.id}</span>
              {'}'}
              {info.sealed && <span style={{ color: CODE_COLORS.keyword }}> sealed</span>}
            </span>
          </div>
          {STAT_ROWS.map((row) => (
            <StatRow key={row.key} row={row} value={info.stats[row.key]} max={maxStats[row.key]} delta={deltas[row.key]} stamp={stamp} />
          ))}
        </div>
      </div>
    </aside>
  )
}

function StatRow({ row, value, max, delta, stamp }) {
  return (
    <div className="grid grid-cols-[88px_1fr_40px_40px] items-center gap-2 pl-3 leading-[17px]">
      <span className={row.derived ? 'text-fg-muted italic' : 'text-fg-muted'}>{row.label}</span>
      <span className="h-1 overflow-hidden rounded-full bg-line">
        <span
          className={`block h-full origin-left rounded-full transition-transform duration-500 ease-out-soft ${row.derived ? 'bg-accent/60' : 'bg-accent-gradient'}`}
          style={{ transform: `scaleX(${Math.min(1, Math.max(0, value / max))})` }}
        />
      </span>
      <span className="text-right tabular-nums" style={{ color: CODE_COLORS.number }}>
        {value}
      </span>
      <span key={stamp} className={`animate-pop-in text-right tabular-nums ${delta > 0 ? 'text-accent' : 'text-danger'}`}>
        {delta ? `${delta > 0 ? '+' : '−'}${Math.abs(delta)}` : ''}
      </span>
    </div>
  )
}

/** Okviri poslednjeg poziva, kao Frames u debuggeru: najdublji okvir je na vrhu. */
function Frames({ call }) {
  const frames = [...call.frames].reverse()
  return (
    <div className="shrink-0 border-t border-line">
      <div className="flex h-8 items-center justify-between gap-2 px-3">
        <span className="font-sans text-[11px] font-semibold text-fg">Frames</span>
        <span className="truncate" style={{ color: CODE_COLORS.method }}>
          {call.code}
        </span>
      </div>
      <div className="flex flex-col pb-2">
        {frames.map((frame, i) => (
          <div
            key={i}
            className={`flex animate-pop-in items-center gap-2 px-3 leading-[19px] ${i === 0 ? 'bg-selection/40' : ''}`}
            style={{ animationDelay: `${i * 70}ms` }}
          >
            <span className="w-2 text-fg-unused">{i === 0 ? '▸' : ''}</span>
            <span style={{ color: CODE_COLORS.method }}>{frame.method}</span>
            <span className="text-fg-unused">:</span>
            <span style={{ color: CODE_COLORS.type }}>{frame.type}</span>
            <span className="ml-auto text-fg-unused">{frame.type}.cs</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Tabovi fajlova lanca i kod izabranog fajla; linije izvršenih metoda su istaknute. */
function Editor({ files, executed, focus }) {
  const [picked, setPicked] = useState(null)
  const scrollRef = useRef(null)
  const fallback = files.find((f) => f.id === focus) ?? files[files.length - 1]
  const file = files.find((f) => f.id === picked) ?? fallback
  const current = files[files.length - 1].id
  const hot = new Set(executed[file.id] ?? [])

  // Prva istaknuta linija se doskroluje u vidno polje (samo unutar panela, ne cela stranica).
  useLayoutEffect(() => {
    const box = scrollRef.current
    if (!box) return
    const line = box.querySelector('[data-hot="true"]')
    box.scrollTop = line ? Math.max(0, line.offsetTop - box.clientHeight / 3) : 0
  }, [file])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-9 shrink-0 items-stretch overflow-x-auto border-b border-line [scrollbar-width:none]">
        {files.map((f) => (
          <button
            key={f.id}
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setPicked(f.id)}
            className={`relative flex shrink-0 cursor-pointer items-center gap-1.5 px-3 transition-colors duration-100 ${f.id === file.id ? 'text-fg' : 'text-fg-muted hover:text-fg'}`}
          >
            <span className="grid size-3.5 place-items-center rounded-sm text-[8px] font-bold text-ink" style={{ background: CODE_COLORS.type }}>
              C
            </span>
            {f.id}.cs
            {executed[f.id] && <span className="size-1.5 rounded-full" style={{ background: CODE_COLORS.method }} />}
            {f.id === file.id && <span className="absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-accent" />}
          </button>
        ))}
      </div>
      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-auto py-2 [scrollbar-width:thin]">
        {file.lines.map((line, i) => {
          const isHot = line.member !== undefined && hot.has(line.member)
          return (
            <div
              key={`${file.id}:${i}`}
              data-hot={isHot}
              className={`flex animate-pop-in items-center leading-[19px] whitespace-pre ${isHot ? 'bg-selection/45' : ''}`}
              style={{ animationDelay: file.id === current && !isHot ? `${Math.min(i, 20) * 15}ms` : '0ms' }}
            >
              <span className="w-8 shrink-0 pr-1 text-right text-fg-unused tabular-nums select-none">{i + 1}</span>
              <span className="grid w-5 shrink-0 place-items-center">{line.gutter && <GutterIcon kind={line.gutter} />}</span>
              <span>
                {tokenize(line.text).map((token, t) => (
                  <span key={t} style={{ color: CODE_COLORS[token.kind] }}>
                    {token.text}
                  </span>
                ))}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Ikonice na margini kao u Rider-u: krug sa strelicom gore (override / nasleđuje) ili dole (overridden). */
function GutterIcon({ kind }) {
  const up = kind !== 'overridden'
  const title = { override: 'Override-uje base', inherits: 'Nasleđuje roditelja', overridden: 'Override-uje se u izvedenoj klasi' }[kind]
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-label={title}>
      <title>{title}</title>
      <circle cx="6" cy="6" r="5.25" fill="none" stroke={CODE_COLORS.keyword} strokeWidth="1.2" />
      <path d={up ? 'M6 8.6V3.6M3.8 5.6 6 3.4l2.2 2.2' : 'M6 3.4v5M3.8 6.4 6 8.6l2.2-2.2'} fill="none" stroke={CODE_COLORS.keyword} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
