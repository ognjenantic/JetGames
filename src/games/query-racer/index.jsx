import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { sfx } from '../../audio/sfx.js'
import { EXECUTE, QUERY_BONUS, accuracy, createEngine, wpm } from './engine.js'
import { SQL_COLORS, highlight } from './queries.js'
import { TOUCH_QUERY, useMediaQuery } from '../../ui/useMediaQuery.js'

const FLOW_LOST = 20 // od ovolikog niza se prekid posebno javlja

const IS_MAC = /mac|iphone|ipad/i.test(navigator.userAgentData?.platform ?? navigator.platform ?? '')
// Telefon nema Ctrl+Enter: upit se izvršava dugmetom ▶ (toolbar ili oznaka na kraju upita).
const IS_TOUCH = window.matchMedia?.('(pointer: coarse)').matches ?? false
// iOS (i iPadOS, koji se predstavlja kao Mac): programski fokus ne otvara tastaturu, samo dodir.
const IS_IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const EXECUTE_LABEL = IS_TOUCH ? '▶ Run' : IS_MAC ? '⌘↵' : 'Ctrl+Enter'
const NEXT_QUERY_DELAY = 800 // ms koliko se vidi rezultat pre sledećeg upita
const QUERY_TIME = 5 // s: izvršen upit produžava partiju
const CLEAN_QUERY_TIME = 8 // s: upit bez greške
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

  // Telefon: sistemska tastatura preko skrivenog polja (pressRef prima znakove iz njega i iz dugmeta „Run“).
  const touch = useMediaQuery(TOUCH_QUERY)
  const pressRef = useRef(() => {})
  const inputRef = useRef(null)
  const [keyboard, setKeyboard] = useState(false)
  const gameStatus = useStore(session, (s) => s.status)

  // Telefon: čim partija krene, fokus ide u polje za unos i Android sam otvori tastaturu.
  // Na iOS-u bi polje dobilo fokus bez tastature (pa bi dugme nestalo), zato tamo čeka dodir
  // na dugme „Otvori tastaturu“ ili na editor.
  useEffect(() => {
    if (touch && !IS_IOS && gameStatus === 'running') inputRef.current?.focus({ preventScroll: true })
  }, [touch, gameStatus])

  // Re-render jednom u sekundi, za živi WPM.
  // Odigrano vreme, a ne 60 − preostalo, jer izvršen upit dodaje vreme.
  const elapsed = useStore(session, (s) => Math.floor(s.elapsed))

  useEffect(() => {
    let statusId = 0
    let nextTimer = null
    const elapsed = () => session.getState().elapsed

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
      // Na telefonu to sprečava i da isti znak stigne još jednom kroz skriveno polje.
      event.preventDefault()
      if (event.repeat) return
      press(key)
    }

    /** Jedan taster: znak, '\n' ili EXECUTE (sa tastature, sistemske tastature ili dugmeta „Run“). */
    function press(key) {
      if (session.getState().status !== 'running') return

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
          const gained = session.getState().addTime(clean ? CLEAN_QUERY_TIME : QUERY_TIME)
          const time = gained ? ` · +${gained} s` : ''
          addScore(points, `✓ ${entry.concept} +${points}`, {
            sub: clean ? `bez grešaka +${points - QUERY_BONUS}${time}` : `grešaka: ${entry.errors}${time}`,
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

    pressRef.current = press
    window.addEventListener('keydown', onKeyDown)
    return () => {
      clearTimeout(nextTimer)
      pressRef.current = () => {}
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

  return (
    <div className="flex h-full flex-col">
      <TabBar
        query={query}
        index={view.index}
        total={view.total}
        canRun={phase === 'ready'}
        onRun={() => pressRef.current(EXECUTE)}
      />
      <div className="h-0.5 shrink-0 bg-line/60">
        <div
          className="h-full bg-accent transition-[width] duration-150 ease-out-soft"
          style={{ width: `${(pos / query.sql.length) * 100}%` }}
        />
      </div>

      {/* Font prati prostor: najduži red (~60 znakova) staje po širini, a ceo upit po visini. */}
      <div
        className="relative grid min-h-0 flex-1 place-items-center overflow-hidden px-2 py-3 sm:px-3 sm:py-4 md:px-6 md:py-8"
        style={{ containerType: 'size' }}
        // Fokus na klik (ne na pointerdown), jer mousedown posle dodira inače vraća fokus na body.
        onClick={() => touch && inputRef.current?.focus()}
      >
        {touch && (
          <SoftKeyboardInput
            inputRef={inputRef}
            onKey={(key) => pressRef.current(key)}
            onFocusChange={setKeyboard}
          />
        )}
        {touch && !keyboard && gameStatus === 'running' && (
          <button
            type="button"
            // Fokus mora da se desi u samom dodiru, inače iOS ne otvara tastaturu.
            onClick={(event) => {
              event.stopPropagation()
              inputRef.current?.focus()
            }}
            className="glow-button absolute top-1/2 left-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-2.5 rounded-xl bg-accent px-5 py-3.5 font-sans text-base font-semibold whitespace-nowrap text-ink shadow-2xl shadow-black/60"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <rect x="2.5" y="5.5" width="19" height="13" rx="2" />
              <path d="M6 9.5h1M9.5 9.5h1M13 9.5h1M16.5 9.5h1M6 12.5h1M9.5 12.5h1M13 12.5h1M16.5 12.5h1M8 15.5h8" strokeLinecap="round" />
            </svg>
            Otvori tastaturu
          </button>
        )}
        <div
          key={view.index}
          className="w-full max-w-4xl animate-pop-in font-mono text-[length:clamp(11px,min(2.3cqi,5cqh),20px)] leading-[1.9]"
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
              {n === lines.length - 1 && phase !== 'typing' && (
                <ExecuteChip phase={phase} status={status} onRun={() => pressRef.current(EXECUTE)} />
              )}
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
      {/* Uzak ekran (telefon): dugačak red se prelama umesto da izađe iz editora. */}
      <code className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{children}</code>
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
function ExecuteChip({ phase, status, onRun }) {
  if (phase === 'executed') {
    return (
      <span className="ml-4 inline-flex animate-pop-in items-center gap-1.5 rounded-md border border-accent/60 bg-accent/10 px-2 py-0.5 align-middle font-sans text-xs text-accent">
        ✓ {status?.tone === 'ok' ? status.text : 'izvršeno'}
      </span>
    )
  }
  return (
    <button
      type="button"
      onMouseDown={(event) => event.preventDefault()}
      onClick={onRun}
      className="ml-4 inline-flex animate-pulse cursor-pointer items-center gap-1.5 rounded-md border border-accent/60 bg-accent/10 px-2 py-0.5 align-middle font-mono text-xs text-accent"
    >
      {IS_TOUCH ? EXECUTE_LABEL : `▶ ${EXECUTE_LABEL}`}
    </button>
  )
}

/*
 * Skriveno polje za sistemsku tastaturu na telefonu. Android uglavnom ne šalje prave keydown
 * događaje (key je "Unidentified"), pa se znakovi čitaju iz razlike vrednosti polja posle
 * svakog `input`-a. Znakove koje je keydown već obradio (iOS, Enter) blokira preventDefault
 * u rukovaocu tastature, pa ne stižu dvaput. Brisanje se ignoriše (kursor ne ide unazad).
 */
function SoftKeyboardInput({ inputRef, onKey, onFocusChange }) {
  const seen = useRef('')
  const composing = useRef(false)

  const reset = (el) => {
    el.value = ''
    seen.current = ''
  }

  return (
    <textarea
      ref={inputRef}
      aria-label="Unos SQL upita"
      autoCapitalize="off"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="enter"
      rows={1}
      // Polje je providno preko vrha editora (ne van ekrana), da iOS ne skroluje stranu do njega.
      className="absolute top-0 left-0 h-8 w-full resize-none border-0 bg-transparent p-0 text-[16px] text-transparent caret-transparent opacity-0 outline-none"
      onFocus={() => onFocusChange(true)}
      onBlur={() => onFocusChange(false)}
      onCompositionStart={() => {
        composing.current = true
      }}
      onCompositionEnd={(event) => {
        composing.current = false
        if (event.currentTarget.value.length > 48) reset(event.currentTarget)
      }}
      onInput={(event) => {
        const el = event.currentTarget
        const value = el.value
        // Novi znakovi su ono što je dopisano iza već viđenog; ako se tekst promenio drugačije
        // (autokorekcija, brisanje), samo se pamti novo stanje.
        if (value.startsWith(seen.current)) {
          for (const ch of value.slice(seen.current.length)) onKey(ch === '\r' ? '\n' : ch)
        }
        seen.current = value
        if (!composing.current && value.length > 48) reset(el)
      }}
    />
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

function TabBar({ query, index, total, canRun, onRun }) {
  return (
    <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-line pr-2 font-mono text-xs sm:pr-4 short:h-8">
      <div className="flex h-full shrink-0 items-center gap-2 border-b-2 border-accent px-3 text-fg sm:px-4">
        <DatabaseIcon className="h-3.5 w-3.5 text-accent" />
        <span className="hidden min-[400px]:inline">console.sql</span>
      </div>
      <div className="flex min-w-0 items-center gap-2 text-fg-muted sm:gap-3 md:gap-4">
        <span key={query.id} className="min-w-0 animate-pop-in truncate rounded-full border border-line px-2.5 py-0.5 text-fg">
          {query.concept}
        </span>
        <span className="shrink-0 whitespace-nowrap">
          <span className="hidden sm:inline">upit </span>
          <span className="text-fg">{index + 1}</span>/{total}
        </span>
        {/* Execute iz toolbar-a konzole; na telefonu jedini način (nema Ctrl+Enter). */}
        <button
          type="button"
          title={`Execute (${EXECUTE_LABEL})`}
          aria-label="Execute"
          disabled={!canRun}
          onMouseDown={(event) => event.preventDefault()}
          onClick={onRun}
          className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-md text-accent transition-colors duration-150 enabled:hover:bg-raised disabled:cursor-default disabled:text-fg-unused"
        >
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
            <path d="M4 2.5v11l9-5.5z" />
          </svg>
        </button>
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
    <div className="h-18 shrink-0 border-t border-line bg-ink/40 px-3 py-2 font-mono short:hidden text-xs md:h-22 md:px-5 md:py-2.5">
      <p className="mb-1.5 text-fg-unused">Output</p>
      {log.length === 0 ? (
        <p className="truncate text-fg-unused">
          Otkucaj upit, pa ga izvrši sa {EXECUTE_LABEL}.
        </p>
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
    <div className="flex h-10 shrink-0 items-center justify-between gap-4 border-t border-line px-3 md:h-12 short:h-8 md:px-5 font-mono text-xs text-fg-muted">
      <span className="flex min-w-0 items-center gap-2">
        {status ? (
          <span key={status.id} className="flex min-w-0 animate-pop-in items-center gap-2">
            {status.tone === 'error' && <span className="text-danger">✗</span>}
            {status.tone === 'ok' && <span className="text-accent">✓</span>}
            {status.tone === 'ready' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />}
            <span className={`truncate ${status.tone === 'error' ? 'text-danger' : 'text-fg'}`}>{status.text}</span>
          </span>
        ) : (
          <span className="truncate text-fg-unused">
            <span className="hidden sm:inline">DataGrip · </span>novi red je ↵ Enter
          </span>
        )}
      </span>
      <span className="flex shrink-0 items-center gap-3 md:gap-4">
        <span>
          WPM <span className="text-fg">{wpm}</span>
        </span>
        <span>
          <span className="hidden sm:inline">preciznost </span>
          <span className={accuracy < 90 ? 'text-danger' : 'text-fg'}>{accuracy}%</span>
        </span>
        <span className="hidden md:inline">
          izvršeno <span className="text-fg">{executed}</span>/{total}
        </span>
      </span>
    </div>
  )
}
