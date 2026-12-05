import { useEffect, useMemo, useState } from 'react'
import { useStore } from 'zustand'
import { sfx } from '../../audio/sfx.js'
import { EXECUTE, QUERY_BONUS, accuracy, createEngine, wpm } from './engine.js'
import { SQL_COLORS, highlight } from './queries.js'

const FLOW_LOST = 20 // od ovolikog niza se prekid posebno javlja

const IS_MAC = /mac|iphone|ipad/i.test(navigator.userAgentData?.platform ?? navigator.platform ?? '')
const EXECUTE_LABEL = IS_MAC ? '⌘↵' : 'Ctrl+Enter'
const NEXT_QUERY_DELAY = 800 // ms koliko se vidi rezultat pre sledećeg upita
const LOG_VISIBLE = 2 // poslednja izvršavanja u Output panelu

/** Taster iz događaja: znak, '\n' za Enter, EXECUTE za Ctrl/⌘+Enter, ili null. */
function keyFromEvent(event) {
  if (event.key === 'Enter') return event.ctrlKey || event.metaKey ? EXECUTE : '\n'
  if (event.key.length !== 1) return null
  // Prečice browsera se ne presreću; AltGr (Ctrl+Alt na Windows-u) daje znak i prolazi.
  if (event.metaKey || (event.ctrlKey && !event.altKey)) return null
  return event.key
}

const showKey = (key) => {
  if (key === '\n') return '↵ Enter'
  if (key === ' ') return '␣ Space'
  if (key === EXECUTE) return EXECUTE_LABEL
  return `„${key}“`
}

function errorText(expected, got) {
  if (expected === EXECUTE) return `Upit je gotov, izvrši ga sa ${EXECUTE_LABEL}`
  if (got === EXECUTE) return 'Upit još nije gotov'
  if (expected === '\n') return `Novi red: pritisni ${showKey('\n')}`
  return `Očekivano ${showKey(expected)}, otkucano ${showKey(got)}`
}

/** Upit podeljen na redove; '\n' ostaje kao poslednji znak svog reda. */
function buildLines(sql) {
  const kinds = highlight(sql)
  const lines = [[]]
  for (let i = 0; i < sql.length; i++) {
    lines.at(-1).push({ ch: sql[i], i, kind: kinds[i] })
    if (sql[i] === '\n') lines.push([])
  }
  return lines
}

const clock = () => new Date().toLocaleTimeString('en-GB', { hour12: false })

/*
 * Query Racer (DataGrip): kucanje SQL upita u konzoli, na brzinu i bez grešaka.
 * Svaki tačan znak donosi poene (množilac raste sa nizom tačnih znakova),
 * a izvršen upit (Ctrl+Enter) donosi bonus, veći ako je otkucan bez greške.
 */
export default function QueryRacer({ session }) {
  const [engine] = useState(createEngine)
  const [view, setView] = useState(() => engine.snapshot())
  const [status, setStatus] = useState(null) // { id, tone: 'ok' | 'error' | 'ready', text }
  const [flash, setFlash] = useState(0) // broj grešaka, za ponovno pokretanje trešnje kursora
  const [log, setLog] = useState([]) // izvršeni upiti za Output panel

  // Re-render jednom u sekundi, za živi WPM.
  const secondsLeft = useStore(session, (s) => Math.ceil(s.timeLeft))
  const duration = useStore(session, (s) => s.duration)

  useEffect(() => {
    let statusId = 0
    let nextTimer = null
    const elapsed = () => {
      const state = session.getState()
      return state.duration - state.timeLeft
    }

    /** Sledeći upit; posle poslednjeg partija je gotova. */
    function advance() {
      clearTimeout(nextTimer)
      nextTimer = null
      if (session.getState().status === 'ended') return false
      if (engine.next()) {
        setStatus(null)
        setView(engine.snapshot())
        return true
      }
      session.getState().end('completed', engine.summary(elapsed()))
      return false
    }

    function onKeyDown(event) {
      const key = keyFromEvent(event)
      if (key === null) {
        // Tab ne sme da pomeri fokus, Backspace nema šta da briše (kursor ne ide preko greške).
        if (event.key === 'Tab' || event.key === 'Backspace') event.preventDefault()
        return
      }
      // Bez podrazumevanog ponašanja: Space skroluje, ' i / otvaraju Quick Find u Firefox-u.
      event.preventDefault()
      if (event.repeat || session.getState().status !== 'running') return

      // Ne čeka se pauza posle izvršavanja: ko već kuca dalje, odmah dobija sledeći upit.
      if (nextTimer !== null && key !== EXECUTE && !advance()) return

      const events = engine.input(key)
      if (events.length === 0) return
      const { addScore, setCombo, popup, announce, setSummary } = session.getState()
      // Flow: tačni znaci zaredom; na svakih 40 množilac raste (do x3), greška ga gasi.
      const flow = ({ streak, multiplier, progress }) => setCombo(streak, { multiplier, progress })

      for (const item of events) {
        if (item.type === 'correct') {
          addScore(item.points)
          flow(item)
          // Množilac javlja okvir igre (zvuk "multiplier"); ovde je samo zvuk tastature.
          if (item.up) announce(`Flow x${item.multiplier}`, `${item.streak} znakova bez greške`)
          sfx.play(key === '\n' ? 'enter' : 'type')
          setStatus((current) => (current?.tone === 'error' ? null : current))
        } else if (item.type === 'error') {
          flow(item)
          if (item.lost >= FLOW_LOST) popup(`Flow prekinut · ${item.lost}`, 'danger')
          sfx.play('error')
          setFlash((count) => count + 1)
          setStatus({ id: statusId++, tone: 'error', text: errorText(item.expected, item.got) })
        } else if (item.type === 'ready') {
          sfx.play('ready')
          setStatus({ id: statusId++, tone: 'ready', text: `Upit je otkucan, izvrši ga sa ${EXECUTE_LABEL}` })
        } else if (item.type === 'executed') {
          const { entry, clean, points } = item
          addScore(points, `✓ ${entry.concept} +${points}`, {
            sub: clean ? `bez grešaka +${points - QUERY_BONUS}` : `grešaka: ${entry.errors}`,
          })
          sfx.play('execute')
          setLog((current) => [...current, { ...entry, n: current.length, time: clock() }].slice(-LOG_VISIBLE))
          setStatus({ id: statusId++, tone: 'ok', text: `${entry.result} in ${entry.ms} ms` })
          nextTimer = setTimeout(advance, NEXT_QUERY_DELAY)
        }
      }
      setSummary(engine.summary(elapsed()))
      setView(engine.snapshot())
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      clearTimeout(nextTimer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [engine, session])

  const { query, pos, phase } = view
  const lines = useMemo(() => buildLines(query.sql), [query])
  const currentLine = useMemo(() => {
    let line = 0
    for (let i = 0; i < Math.min(pos, query.sql.length); i++) if (query.sql[i] === '\n') line++
    return line
  }, [pos, query])
  const wrong = status?.tone === 'error'
  const elapsed = duration - secondsLeft

  return (
    <div className="flex h-full flex-col">
      <TabBar query={query} index={view.index} total={view.total} />
      <div className="h-0.5 shrink-0 bg-line/60">
        <div
          className="h-full bg-accent transition-[width] duration-150 ease-out-soft"
          style={{ width: `${(pos / query.sql.length) * 100}%` }}
        />
      </div>

      {/* Font prati prostor: najduži red (~60 znakova) staje po širini, a ceo upit po visini. */}
      <div
        className="grid min-h-0 flex-1 place-items-center overflow-hidden px-3 py-4 md:px-6 md:py-8"
        style={{ containerType: 'size' }}
      >
        <div
          key={view.index}
          className="w-full max-w-4xl animate-pop-in font-mono text-[length:clamp(12px,min(2.3cqi,5cqh),20px)] leading-[1.9]"
        >
          <Line number={1}>
            <span className="italic" style={{ color: SQL_COLORS.comment }}>
              -- {query.title}
            </span>
          </Line>
          {lines.map((line, n) => (
            <Line key={n} number={n + 2} current={n === currentLine && phase === 'typing'}>
              {line.map(({ ch, i, kind }) => {
                const newline = ch === '\n'
                const glyph = newline ? '↵' : ch
                if (i === pos && phase === 'typing') {
                  return (
                    <Cursor key={`cursor-${flash}`} wrong={wrong} shake={flash > 0 && wrong} newline={newline}>
                      <span style={newline ? undefined : { color: SQL_COLORS[kind] }}>{glyph}</span>
                    </Cursor>
                  )
                }
                if (newline) {
                  return (
                    <span key={i} className={i < pos ? 'text-fg-unused/30' : 'text-fg-unused/60'}>
                      {glyph}
                    </span>
                  )
                }
                return (
                  <span key={i} className={i < pos ? '' : 'opacity-30'} style={{ color: SQL_COLORS[kind] }}>
                    {glyph}
                  </span>
                )
              })}
              {n === lines.length - 1 && phase !== 'typing' && <ExecuteChip phase={phase} status={status} />}
            </Line>
          ))}
        </div>
      </div>

      <OutputPanel log={log} />
      <StatusBar
        status={status}
        wpm={wpm(view.typed, elapsed)}
        accuracy={accuracy(view.typed, view.errors)}
        executed={view.executed}
        total={view.total}
      />
    </div>
  )
}

function Line({ number, current = false, children }) {
  return (
    <div className={`flex items-baseline rounded-lg transition-colors duration-150 ${current ? 'bg-raised/60' : ''}`}>
      <span className={`w-[3.2em] shrink-0 pr-[1.2em] text-right text-[0.7em] select-none ${current ? 'text-fg-muted' : 'text-fg-unused'}`}>
        {number}
      </span>
      <code className="min-w-0 whitespace-pre">{children}</code>
    </div>
  )
}

function Cursor({ wrong, shake, newline, children }) {
  return (
    <span
      className={`relative inline-block rounded-sm ${shake ? 'animate-shake' : ''} ${wrong ? 'bg-danger/30' : 'bg-accent/15'} ${newline ? (wrong ? 'text-danger' : 'text-accent') : ''}`}
    >
      <span className={`absolute inset-y-[0.2em] -left-px w-0.5 animate-pulse ${wrong ? 'bg-danger' : 'bg-accent'}`} />
      {children}
    </span>
  )
}

/** Posle poslednjeg znaka: poziv na izvršavanje, pa rezultat. */
function ExecuteChip({ phase, status }) {
  if (phase === 'executed') {
    return (
      <span className="ml-4 inline-flex animate-pop-in items-center gap-1.5 rounded-md border border-accent/60 bg-accent/10 px-2 py-0.5 align-middle font-sans text-xs text-accent">
        ✓ {status?.tone === 'ok' ? status.text : 'izvršeno'}
      </span>
    )
  }
  return (
    <span className="ml-4 inline-flex animate-pulse items-center gap-1.5 rounded-md border border-accent/60 bg-accent/10 px-2 py-0.5 align-middle font-mono text-xs text-accent">
      ▶ {EXECUTE_LABEL}
    </span>
  )
}

function DatabaseIcon({ className = 'h-3.5 w-3.5' }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className={className} aria-hidden="true">
      <ellipse cx="8" cy="3.5" rx="5.5" ry="2" />
      <path d="M2.5 3.5v9c0 1.1 2.46 2 5.5 2s5.5-.9 5.5-2v-9" />
      <path d="M2.5 8c0 1.1 2.46 2 5.5 2s5.5-.9 5.5-2" />
    </svg>
  )
}

function TabBar({ query, index, total }) {
  return (
    <div className="flex h-10 shrink-0 items-center justify-between border-b border-line pr-4 font-mono text-xs">
      <div className="flex h-full items-center gap-2 border-b-2 border-accent px-4 text-fg">
        <DatabaseIcon className="h-3.5 w-3.5 text-accent" />
        console.sql
      </div>
      <div className="flex min-w-0 items-center gap-3 text-fg-muted md:gap-4">
        <span key={query.id} className="animate-pop-in rounded-full border border-line px-2.5 py-0.5 text-fg">
          {query.concept}
        </span>
        <span>
          upit <span className="text-fg">{index + 1}</span>/{total}
        </span>
        <span className="hidden items-center gap-1.5 lg:flex">
          <DatabaseIcon />
          jetbrains@localhost
        </span>
      </div>
    </div>
  )
}

function OutputPanel({ log }) {
  return (
    <div className="h-18 shrink-0 border-t border-line bg-ink/40 px-3 py-2 font-mono text-xs md:h-22 md:px-5 md:py-2.5">
      <p className="mb-1.5 text-fg-unused">Output</p>
      {log.length === 0 ? (
        <p className="text-fg-unused">Otkucaj upit, pa ga izvrši sa {EXECUTE_LABEL}.</p>
      ) : (
        log.map((entry) => (
          <p key={entry.n} className="flex animate-pop-in gap-2 leading-6">
            <span className="hidden shrink-0 text-fg-unused md:inline">[{entry.time}]</span>
            <span className="shrink-0 text-fg-muted">jetbrains&gt;</span>
            <span className="min-w-0 truncate text-fg">{entry.sql.split('\n')[0]}</span>
            <span className="shrink-0 text-accent">
              {entry.result} in {entry.ms} ms
            </span>
          </p>
        ))
      )}
    </div>
  )
}

function StatusBar({ status, wpm, accuracy, executed, total }) {
  return (
    <div className="flex h-10 shrink-0 items-center justify-between gap-4 border-t border-line px-3 md:h-12 md:px-5 font-mono text-xs text-fg-muted">
      <span className="flex min-w-0 items-center gap-2">
        {status ? (
          <span key={status.id} className="flex min-w-0 animate-pop-in items-center gap-2">
            {status.tone === 'error' && <span className="text-danger">✗</span>}
            {status.tone === 'ok' && <span className="text-accent">✓</span>}
            {status.tone === 'ready' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />}
            <span className={`truncate ${status.tone === 'error' ? 'text-danger' : 'text-fg'}`}>{status.text}</span>
          </span>
        ) : (
          <span className="truncate text-fg-unused">DataGrip · Query Racer · novi red je ↵ Enter</span>
        )}
      </span>
      <span className="flex shrink-0 items-center gap-3 md:gap-4">
        <span>
          WPM <span className="text-fg">{wpm}</span>
        </span>
        <span>
          preciznost <span className={accuracy < 90 ? 'text-danger' : 'text-fg'}>{accuracy}%</span>
        </span>
        <span className="hidden md:inline">
          izvršeno <span className="text-fg">{executed}</span>/{total}
        </span>
      </span>
    </div>
  )
}
